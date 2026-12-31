//! Who is using the app now, and who may manage it.
//!
//! Kept in memory only: a restart asks again who is working and closes
//! Administrar. There is one current user and one manager access at a time; a
//! new one replaces the last. Roles are read from the database on every use,
//! so deactivating someone takes effect at once.
//!
//! In the PIN-free mode anyone may manage, and what would let them take
//! control needs a manager's PIN in the same request. The sales need an access
//! that was opened with one.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use rusqlite::Connection;
use serde::{Deserialize, Deserializer};
use subtle::ConstantTimeEq;

use crate::api::auth::generate_token;
use crate::db::{Db, DbError};
use crate::employees::{self, AccessData, Employee, EmployeeChanges, EmployeeError, NewEmployee, Role};
use crate::secrets::{self, Pin, RecoveryCode};
use crate::settings::{self, MAX_IDLE_LOCK_MINUTES, MIN_IDLE_LOCK_MINUTES};

/// Wrong tries in a row before a wait.
const MAX_WRONG: u32 = 5;

#[derive(Debug, thiserror::Error)]
pub enum AccessError {
    #[error("this needs manager access")]
    ManageLocked,
    #[error("a PIN is needed")]
    PinRequired,
    #[error("wrong PIN")]
    PinWrong,
    #[error("too many wrong tries; wait before the next one")]
    PinLocked,
    #[error("wrong recovery code")]
    RecoveryCodeWrong,
    #[error(transparent)]
    Employee(#[from] EmployeeError),
    #[error("access query failed: {0}")]
    Db(#[from] DbError),
}

impl From<rusqlite::Error> for AccessError {
    fn from(err: rusqlite::Error) -> Self {
        Self::Employee(err.into())
    }
}

type Result<T> = std::result::Result<T, AccessError>;

/// What a PIN or code is tried on. Each has its own count of wrong tries.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
enum Door {
    Employee(i64),
    Manage,
    Recovery,
}

#[derive(Default)]
struct Tries {
    wrong: u32,
    locked_until: Option<Instant>,
}

struct CurrentUser {
    token: String,
    employee: i64,
}

#[derive(Clone, Copy)]
enum OpenedBy {
    /// A manager's PIN. Lasts while they are an active manager.
    Manager(i64),
    /// Nobody: there was no manager yet.
    Setup,
    /// Nobody, in the PIN-free mode. Worth nothing once it is off, so one
    /// given while another window turns it off opens nothing.
    PinFree,
}

struct ManageAccess {
    token: String,
    opened_by: OpenedBy,
}

#[derive(Default)]
struct Sessions {
    user: Option<CurrentUser>,
    manage: Option<ManageAccess>,
}

struct Inner {
    db: Db,
    lockout: Duration,
    sessions: Mutex<Sessions>,
    /// Held during a whole check, so parallel requests can't try more PINs
    /// than the limit before the first one is counted.
    tries: tokio::sync::Mutex<HashMap<Door, Tries>>,
}

/// Cheap to clone.
#[derive(Clone)]
pub struct Access {
    inner: Arc<Inner>,
}

/// The result of signing in.
pub struct SignedIn {
    pub token: String,
    /// The employee's first PIN was saved.
    pub pin_created: bool,
}

/// What to change in an employee; what is left out stays as it is.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Changes {
    pub name: Option<String>,
    pub role: Option<Role>,
    pub active: Option<bool>,
    /// `null` removes it.
    #[serde(default, deserialize_with = "present")]
    pub pin: Option<Option<Pin>>,
}

fn present<'de, D: Deserializer<'de>>(input: D) -> std::result::Result<Option<Option<Pin>>, D::Error> {
    Option::deserialize(input).map(Some)
}

/// The result of creating an employee.
pub struct Created {
    pub id: i64,
    pub data: AccessData,
    /// Only for the first manager.
    pub recovery_code: Option<RecoveryCode>,
}

/// The result of saving the PIN-free mode.
pub struct PinFreeSaved {
    pub data: AccessData,
    /// The new manager access, when the mode was turned off.
    pub token: Option<String>,
}

/// The result of using the recovery code.
pub struct Recovered {
    pub token: String,
    pub recovery_code: RecoveryCode,
}

impl Access {
    pub fn new(db: Db, lockout: Duration) -> Self {
        Self {
            inner: Arc::new(Inner {
                db,
                lockout,
                sessions: Mutex::default(),
                tries: tokio::sync::Mutex::default(),
            }),
        }
    }

    pub async fn data(&self) -> Result<AccessData> {
        Ok(self.inner.db.call(|conn| employees::load(conn)).await?)
    }

    /// Makes an employee the current user. `new_pin` creates their first PIN.
    pub async fn sign_in(&self, id: i64, pin: Option<Pin>, new_pin: Option<Pin>) -> Result<SignedIn> {
        let (employee, required, hash) = self
            .run(move |conn| {
                let employee = employees::find(conn, id)?;
                Ok((employee, settings::require_pin(conn)?, employees::pin_hash(conn, id)?))
            })
            .await?;
        if !employee.active {
            return Err(EmployeeError::NotFound.into());
        }
        let mut pin_created = false;
        match (required, hash, new_pin) {
            (false, _, None) => {}
            (false, _, Some(_)) => return Err(invalid("a PIN is only created here while PIN login is on")),
            (true, Some(_), Some(_)) => return Err(invalid("the employee already has a PIN")),
            (true, Some(hash), None) => {
                let pin = pin.ok_or(AccessError::PinRequired)?;
                self.attempt(Door::Employee(id), async {
                    Ok(on_blocking_thread(move || secrets::matches(pin.as_str(), &hash)).await?.then_some(()))
                })
                .await?
                .ok_or(AccessError::PinWrong)?;
            }
            (true, None, None) => return Err(AccessError::PinRequired),
            (true, None, Some(new_pin)) => {
                let hash = hashed(new_pin.as_str().to_owned()).await?;
                self.write(move |tx| {
                    // Someone may have created or reset it meanwhile.
                    if employees::pin_hash(tx, id)?.is_some() {
                        return Err(invalid("the employee already has a PIN"));
                    }
                    let pin_hash = Some(Some(hash));
                    Ok(employees::update(tx, id, EmployeeChanges { pin_hash, ..Default::default() })?)
                })
                .await?;
                pin_created = true;
            }
        }
        let token = generate_token();
        self.sessions().user = Some(CurrentUser { token: token.clone(), employee: id });
        Ok(SignedIn { token, pin_created })
    }

    /// Ends the current user's session, if `token` is theirs.
    pub fn sign_out(&self, token: &str) {
        let mut sessions = self.sessions();
        if sessions.user.as_ref().is_some_and(|user| same(token, &user.token)) {
            sessions.user = None;
        }
    }

    /// The current user, if `token` is theirs and they are still active.
    pub async fn current_user(&self, token: &str) -> Result<Option<Employee>> {
        let id = self.sessions().user.as_ref().filter(|user| same(token, &user.token)).map(|user| user.employee);
        match id {
            Some(id) => self.active(id).await,
            None => Ok(None),
        }
    }

    /// Opens Administrar with any active manager's PIN, or without one while
    /// there is no manager or in the PIN-free mode. Returns the token to
    /// manage with.
    pub async fn open_manage(&self, pin: Option<Pin>) -> Result<String> {
        let (pin_free, managers) = self.managers().await?;
        let opened_by = match pin {
            _ if managers.is_empty() => OpenedBy::Setup,
            Some(pin) => OpenedBy::Manager(self.check_manager(managers, pin).await?),
            None if pin_free => OpenedBy::PinFree,
            None => return Err(AccessError::PinRequired),
        };
        Ok(self.start_managing(opened_by))
    }

    /// Allows one action that needs a manager's PIN in the PIN-free mode. The
    /// PIN is entered for each one, and nothing remembers it. While the mode
    /// isn't in effect every action is allowed: having manager access is
    /// checked elsewhere.
    pub async fn approve(&self, pin: Option<Pin>) -> Result<()> {
        let (pin_free, managers) = self.managers().await?;
        if pin_free {
            self.check_manager(managers, pin.ok_or(AccessError::PinRequired)?).await?;
        }
        Ok(())
    }

    /// Checks the PIN sent with a change, before knowing whether the change
    /// needs one: hashing must not hold the database lock. Only looked at
    /// while the PIN-free mode is in effect.
    async fn approved(&self, pin: Option<Pin>) -> Result<bool> {
        let (pin_free, managers) = self.managers().await?;
        match pin {
            Some(pin) if pin_free => self.check_manager(managers, pin).await.map(|_| true),
            _ => Ok(false),
        }
    }

    /// Whether the PIN-free mode is in effect, and every active manager's ID
    /// and PIN hash.
    async fn managers(&self) -> Result<(bool, Vec<(i64, String)>)> {
        let query = |conn: &mut Connection| Ok((employees::pin_free(conn)?, employees::manager_hashes(conn)?));
        Ok(self.inner.db.call(query).await?)
    }

    /// Whose PIN it is, of `managers`. Wrong ones count for all its callers
    /// together.
    async fn check_manager(&self, managers: Vec<(i64, String)>, pin: Pin) -> Result<i64> {
        let manager = self
            .attempt(Door::Manage, async {
                on_blocking_thread(move || {
                    managers.into_iter().find(|(_, hash)| secrets::matches(pin.as_str(), hash))
                })
                .await
            })
            .await?;
        manager.map(|(id, _)| id).ok_or(AccessError::PinWrong)
    }

    /// Ends manager access, if `token` is the current one.
    pub fn close_manage(&self, token: &str) {
        let mut sessions = self.sessions();
        if sessions.manage.as_ref().is_some_and(|access| same(token, &access.token)) {
            sessions.manage = None;
        }
    }

    /// Fails with [`AccessError::ManageLocked`] unless `token` is the current
    /// manager access, or the PIN-free mode is in effect. Returns whose PIN
    /// opened it.
    pub async fn require_manager(&self, token: Option<&str>) -> Result<Option<i64>> {
        Ok(self.manager_with(token).await?.map(|manager| manager.id))
    }

    /// The same for the sales, which nobody reads without a PIN: in the
    /// PIN-free mode it fails with [`AccessError::PinRequired`] unless a
    /// manager's opened the access. Returns that manager, or nobody for an
    /// access from before there was one.
    pub async fn require_sales_reader(&self, token: Option<&str>) -> Result<Option<Employee>> {
        let manager = self.manager_with(token).await?;
        if manager.is_none() && self.inner.db.call(|conn| employees::pin_free(conn)).await? {
            return Err(AccessError::PinRequired);
        }
        Ok(manager)
    }

    /// Who may dismiss the restored-data notice: a manager who is the current
    /// user, whoever has manager access, or anyone while there is no manager
    /// or in the PIN-free mode. Returns who it is, if known.
    pub async fn require_notice_reader(
        &self,
        session: Option<&str>,
        manage: Option<&str>,
    ) -> Result<Option<i64>> {
        let user = match session {
            Some(token) => self.current_user(token).await?,
            None => None,
        };
        if self.inner.db.call(|conn| employees::pin_free(conn)).await? {
            return Ok(user.map(|user| user.id));
        }
        if let Some(user) = user
            && user.role == Role::Manager
        {
            return Ok(Some(user.id));
        }
        match self.require_manager(manage).await {
            Err(AccessError::ManageLocked)
                if !self.inner.db.call(|conn| employees::has_manager(conn)).await? =>
            {
                Ok(None)
            }
            result => result,
        }
    }

    /// Creates an employee. The first manager comes with a recovery code. In
    /// the PIN-free mode, a manager or a PIN needs `manager_pin`.
    pub async fn create_employee(
        &self,
        name: String,
        role: Role,
        pin: Option<Pin>,
        manager_pin: Option<Pin>,
    ) -> Result<Created> {
        let approved = self.approved(manager_pin).await?;
        let needs_pin = role == Role::Manager || pin.is_some();
        let pin_hash = match pin {
            Some(pin) => Some(hashed(pin.as_str().to_owned()).await?),
            None => None,
        };
        let first_manager =
            role == Role::Manager && !self.inner.db.call(|conn| employees::has_manager(conn)).await?;
        let code = first_manager.then(RecoveryCode::generate);
        let code_hash = match &code {
            Some(code) => Some(hashed(code.as_str().to_owned()).await?),
            None => None,
        };
        let ((id, code_saved), data) = self
            .write(move |tx| {
                let had_manager = employees::has_manager(tx)?;
                let pin_free = employees::pin_free(tx)?;
                let id = employees::create(tx, NewEmployee { name, role, pin_hash })?;
                // Last, so nobody enters a PIN for what can't be saved.
                if pin_free && needs_pin && !approved {
                    return Err(AccessError::PinRequired);
                }
                match code_hash {
                    Some(hash) if !had_manager => {
                        settings::set_recovery_code_hash(tx, &hash)?;
                        Ok((id, true))
                    }
                    _ => Ok((id, false)),
                }
            })
            .await?;
        Ok(Created { id, data, recovery_code: code.filter(|_| code_saved) })
    }

    /// Changes an employee. In the PIN-free mode, touching their PIN needs
    /// `manager_pin`, and so does changing the role or the active state of
    /// someone who is a manager before or after it.
    pub async fn update_employee(
        &self,
        id: i64,
        Changes { name, role, active, pin }: Changes,
        manager_pin: Option<Pin>,
    ) -> Result<AccessData> {
        let approved = self.approved(manager_pin).await?;
        let touches_pin = pin.is_some();
        let pin_hash = match pin {
            Some(Some(pin)) => Some(Some(hashed(pin.as_str().to_owned()).await?)),
            Some(None) => Some(None),
            None => None,
        };
        let changes = EmployeeChanges { name, role, active, pin_hash };
        let ((), data) = self
            .write(move |tx| {
                let pin_free = employees::pin_free(tx)?;
                let before = employees::find(tx, id)?;
                employees::update(tx, id, changes)?;
                let after = employees::find(tx, id)?;
                let manager = before.role == Role::Manager || after.role == Role::Manager;
                let needs_pin =
                    touches_pin || manager && (before.role, before.active) != (after.role, after.active);
                // Last, so nobody enters a PIN for what can't be saved.
                if pin_free && needs_pin && !approved {
                    return Err(AccessError::PinRequired);
                }
                Ok(())
            })
            .await?;
        Ok(data)
    }

    pub async fn save_settings(&self, require_pin: bool, idle_lock_minutes: Option<u32>) -> Result<AccessData> {
        if let Some(minutes) = idle_lock_minutes {
            check_minutes("idleLockMinutes", minutes)?;
        }
        let ((), data) = self
            .write(move |tx| {
                if require_pin && settings::pin_free(tx)? {
                    return Err(invalid("PIN login can't be on in the PIN-free mode"));
                }
                settings::set_require_pin(tx, require_pin)?;
                Ok(settings::set_idle_lock_minutes(tx, idle_lock_minutes)?)
            })
            .await?;
        Ok(data)
    }

    /// Turns the PIN-free mode on or off, which needs a manager's PIN, or
    /// only changes its minutes, which doesn't. PIN login goes off with it, and
    /// so does the access from before: from then on the sales need a new PIN.
    pub async fn save_pin_free(&self, on: bool, hide_after_minutes: u32, pin: Option<Pin>) -> Result<PinFreeSaved> {
        check_minutes("hideAfterMinutes", hide_after_minutes)?;
        let (_, managers) = self.managers().await?;
        let approved_by = match pin {
            Some(pin) if !managers.is_empty() => Some(self.check_manager(managers, pin).await?),
            _ => None,
        };
        let (changed, data) = self
            .write(move |tx| {
                let has_manager = employees::has_manager(tx)?;
                if on && !has_manager {
                    return Err(EmployeeError::FirstManagerNeeded.into());
                }
                let changed = on != settings::pin_free(tx)?;
                if changed && has_manager && approved_by.is_none() {
                    return Err(AccessError::PinRequired);
                }
                settings::set_pin_free(tx, on)?;
                settings::set_hide_after_minutes(tx, hide_after_minutes)?;
                if on {
                    settings::set_require_pin(tx, false)?;
                }
                Ok(changed)
            })
            .await?;
        if changed && on {
            self.sessions().manage = None;
        }
        // Ends every access from while the mode was on.
        let token = approved_by
            .filter(|_| changed && !on)
            .map(|id| self.start_managing(OpenedBy::Manager(id)));
        Ok(PinFreeSaved { data, token })
    }

    /// Replaces the recovery code.
    pub async fn new_recovery_code(&self) -> Result<RecoveryCode> {
        let code = RecoveryCode::generate();
        let hash = hashed(code.as_str().to_owned()).await?;
        self.write(move |tx| {
            if !employees::has_manager(tx)? {
                return Err(EmployeeError::FirstManagerNeeded.into());
            }
            Ok(settings::set_recovery_code_hash(tx, &hash)?)
        })
        .await?;
        Ok(code)
    }

    /// Gives a manager a new PIN with the recovery code, which is replaced.
    pub async fn recover(&self, code: RecoveryCode, id: i64, new_pin: Pin) -> Result<Recovered> {
        let used = self
            .inner
            .db
            .call(|conn| settings::recovery_code_hash(conn))
            .await?
            .ok_or(AccessError::RecoveryCodeWrong)?;
        let hash = used.clone();
        self.attempt(Door::Recovery, async {
            Ok(on_blocking_thread(move || secrets::matches(code.as_str(), &hash)).await?.then_some(()))
        })
        .await?
        .ok_or(AccessError::RecoveryCodeWrong)?;

        let recovery_code = RecoveryCode::generate();
        let pin_hash = hashed(new_pin.as_str().to_owned()).await?;
        let code_hash = hashed(recovery_code.as_str().to_owned()).await?;
        self.write(move |tx| {
            // Used by another request since it was checked.
            if settings::recovery_code_hash(tx)?.as_ref() != Some(&used) {
                return Err(AccessError::RecoveryCodeWrong);
            }
            let employee = employees::find(tx, id)?;
            if !employee.active || employee.role != Role::Manager {
                return Err(EmployeeError::NotFound.into());
            }
            employees::update(tx, id, EmployeeChanges { pin_hash: Some(Some(pin_hash)), ..Default::default() })?;
            Ok(settings::set_recovery_code_hash(tx, &code_hash)?)
        })
        .await?;
        Ok(Recovered { token: self.start_managing(OpenedBy::Manager(id)), recovery_code })
    }

    /// The manager whose PIN opened the access, or `None` if it needed none.
    async fn manager_with(&self, token: Option<&str>) -> Result<Option<Employee>> {
        let opened_by = self.opened_by(token);
        if let Some(OpenedBy::Setup) = opened_by {
            return Ok(None);
        }
        if let Some(OpenedBy::Manager(id)) = opened_by && let Some(manager) = self.active_manager(id).await? {
            return Ok(Some(manager));
        }
        let pin_free = self.inner.db.call(|conn| employees::pin_free(conn)).await?;
        pin_free.then_some(None).ok_or(AccessError::ManageLocked)
    }

    /// How the access that `token` carries was opened, if it is the current one.
    fn opened_by(&self, token: Option<&str>) -> Option<OpenedBy> {
        let sessions = self.sessions();
        let access = sessions.manage.as_ref().zip(token).filter(|(access, token)| same(token, &access.token));
        access.map(|(access, _)| access.opened_by)
    }

    async fn active_manager(&self, id: i64) -> Result<Option<Employee>> {
        Ok(self.active(id).await?.filter(|employee| employee.role == Role::Manager))
    }

    fn start_managing(&self, opened_by: OpenedBy) -> String {
        let token = generate_token();
        self.sessions().manage = Some(ManageAccess { token: token.clone(), opened_by });
        token
    }

    async fn active(&self, id: i64) -> Result<Option<Employee>> {
        match self.run(move |conn| Ok(employees::find(conn, id)?)).await {
            Ok(employee) => Ok(Some(employee).filter(|employee| employee.active)),
            Err(AccessError::Employee(EmployeeError::NotFound)) => Ok(None),
            Err(err) => Err(err),
        }
    }

    /// Runs one check of a PIN or code. `None` counts as a wrong try. The
    /// fifth in a row, and every try during the wait, is
    /// [`AccessError::PinLocked`].
    async fn attempt<T>(
        &self,
        door: Door,
        check: impl Future<Output = Result<Option<T>>>,
    ) -> Result<Option<T>> {
        let mut all = self.inner.tries.lock().await;
        let tries = all.entry(door).or_default();
        if let Some(until) = tries.locked_until {
            if Instant::now() < until {
                return Err(AccessError::PinLocked);
            }
            *tries = Tries::default();
        }
        let result = check.await?;
        if result.is_some() {
            *tries = Tries::default();
            return Ok(result);
        }
        tries.wrong += 1;
        if tries.wrong >= MAX_WRONG {
            tries.locked_until = Some(Instant::now() + self.inner.lockout);
            tracing::warn!(?door, "too many wrong tries");
            return Err(AccessError::PinLocked);
        }
        Ok(None)
    }

    async fn run<T: Send + 'static>(
        &self,
        f: impl FnOnce(&mut Connection) -> Result<T> + Send + 'static,
    ) -> Result<T> {
        self.inner.db.call(move |conn| Ok(f(conn))).await?
    }

    async fn write<T: Send + 'static>(
        &self,
        change: impl FnOnce(&Connection) -> Result<T> + Send + 'static,
    ) -> Result<(T, AccessData)> {
        self.run(move |conn| employees::write(conn, change)).await
    }

    fn sessions(&self) -> MutexGuard<'_, Sessions> {
        self.inner.sessions.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn check_minutes(field: &str, minutes: u32) -> Result<()> {
    if (MIN_IDLE_LOCK_MINUTES..=MAX_IDLE_LOCK_MINUTES).contains(&minutes) {
        return Ok(());
    }
    Err(invalid(&format!("{field} must be from {MIN_IDLE_LOCK_MINUTES} to {MAX_IDLE_LOCK_MINUTES}")))
}

fn invalid(message: &str) -> AccessError {
    EmployeeError::Invalid(message.to_owned()).into()
}

fn same(given: &str, expected: &str) -> bool {
    given.as_bytes().ct_eq(expected.as_bytes()).into()
}

async fn hashed(secret: String) -> Result<String> {
    on_blocking_thread(move || secrets::hash(&secret)).await
}

async fn on_blocking_thread<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> Result<T> {
    tokio::task::spawn_blocking(f)
        .await
        .map_err(|err| AccessError::Db(DbError::Task(err.to_string())))
}
