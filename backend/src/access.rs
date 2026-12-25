//! Who is using the app now, and who may manage it.
//!
//! Kept in memory only: a restart asks again who is working and closes
//! Administrar. There is one current user and one manager access at a time; a
//! new one replaces the last. Roles are read from the database on every use,
//! so deactivating someone takes effect at once.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use rusqlite::Connection;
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

struct Manager {
    token: String,
    /// Whose PIN opened it. `None` when there was no manager yet.
    employee: Option<i64>,
}

#[derive(Default)]
struct Sessions {
    user: Option<CurrentUser>,
    manager: Option<Manager>,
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

/// The result of creating an employee.
pub struct Created {
    pub id: i64,
    pub data: AccessData,
    /// Only for the first manager.
    pub recovery_code: Option<RecoveryCode>,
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
    /// there is no manager. Returns the token to manage with.
    pub async fn open_manage(&self, pin: Option<Pin>) -> Result<String> {
        let managers = self.inner.db.call(|conn| employees::manager_hashes(conn)).await?;
        if managers.is_empty() {
            return Ok(self.start_managing(None));
        }
        let pin = pin.ok_or(AccessError::PinRequired)?;
        let manager = self
            .attempt(Door::Manage, async {
                on_blocking_thread(move || {
                    managers.into_iter().find(|(_, hash)| secrets::matches(pin.as_str(), hash))
                })
                .await
            })
            .await?;
        match manager {
            Some((id, _)) => Ok(self.start_managing(Some(id))),
            None => Err(AccessError::PinWrong),
        }
    }

    /// Ends manager access, if `token` is the current one.
    pub fn close_manage(&self, token: &str) {
        let mut sessions = self.sessions();
        if sessions.manager.as_ref().is_some_and(|manager| same(token, &manager.token)) {
            sessions.manager = None;
        }
    }

    /// Fails with [`AccessError::ManageLocked`] unless `token` is the current
    /// manager access. Returns whose PIN opened it.
    pub async fn require_manager(&self, token: Option<&str>) -> Result<Option<i64>> {
        let opened_by = {
            let sessions = self.sessions();
            match (token, &sessions.manager) {
                (Some(token), Some(manager)) if same(token, &manager.token) => manager.employee,
                _ => return Err(AccessError::ManageLocked),
            }
        };
        if let Some(id) = opened_by
            && !self.active(id).await?.is_some_and(|employee| employee.role == Role::Manager)
        {
            return Err(AccessError::ManageLocked);
        }
        Ok(opened_by)
    }

    /// Who may dismiss the restored-data notice: a manager who is the current
    /// user, whoever has manager access, or anyone while there is no manager.
    pub async fn require_notice_reader(
        &self,
        session: Option<&str>,
        manage: Option<&str>,
    ) -> Result<Option<i64>> {
        if let Some(token) = session
            && let Some(user) = self.current_user(token).await?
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

    /// Creates an employee. The first manager comes with a recovery code.
    pub async fn create_employee(&self, name: String, role: Role, pin: Option<Pin>) -> Result<Created> {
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
                let id = employees::create(tx, NewEmployee { name, role, pin_hash })?;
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

    /// `pin`: `None` leaves it, `Some(None)` removes it.
    pub async fn update_employee(
        &self,
        id: i64,
        name: Option<String>,
        role: Option<Role>,
        active: Option<bool>,
        pin: Option<Option<Pin>>,
    ) -> Result<AccessData> {
        let pin_hash = match pin {
            Some(Some(pin)) => Some(Some(hashed(pin.as_str().to_owned()).await?)),
            Some(None) => Some(None),
            None => None,
        };
        let changes = EmployeeChanges { name, role, active, pin_hash };
        let (_, data) = self.write(move |tx| Ok(employees::update(tx, id, changes)?)).await?;
        Ok(data)
    }

    pub async fn save_settings(&self, require_pin: bool, idle_lock_minutes: Option<u32>) -> Result<AccessData> {
        let range = MIN_IDLE_LOCK_MINUTES..=MAX_IDLE_LOCK_MINUTES;
        if idle_lock_minutes.is_some_and(|minutes| !range.contains(&minutes)) {
            return Err(invalid(&format!(
                "idleLockMinutes must be from {MIN_IDLE_LOCK_MINUTES} to {MAX_IDLE_LOCK_MINUTES}"
            )));
        }
        let ((), data) = self
            .write(move |tx| {
                settings::set_require_pin(tx, require_pin)?;
                Ok(settings::set_idle_lock_minutes(tx, idle_lock_minutes)?)
            })
            .await?;
        Ok(data)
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
        Ok(Recovered { token: self.start_managing(Some(id)), recovery_code })
    }

    fn start_managing(&self, employee: Option<i64>) -> String {
        let token = generate_token();
        self.sessions().manager = Some(Manager { token: token.clone(), employee });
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
