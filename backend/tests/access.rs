//! access-control: signing in, manager access, wrong tries and recovery.

use std::time::Duration;

use backend::access::{Access, AccessError, Changes};
use backend::db::{self, Db, MIGRATIONS};
use backend::employees::{EmployeeError, Role};
use backend::secrets::{Pin, RecoveryCode};
use backend::settings;

use Role::{Manager, Receptionist};

const WAIT: Duration = Duration::from_millis(400);

struct Staff {
    _tmp: tempfile::TempDir,
    access: Access,
    code: RecoveryCode,
}

fn pin(text: &str) -> Option<Pin> {
    Some(Pin::parse(text).unwrap())
}

fn empty(wait: Duration) -> (tempfile::TempDir, Access) {
    let tmp = tempfile::tempdir().unwrap();
    let db = Db::new(db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap());
    (tmp, Access::new(db, wait))
}

const MARCELO: i64 = 1;
const ROSA: i64 = 2;
const ANA: i64 = 3;
const LUIS: i64 = 4;

/// Managers *Marcelo* (1111) and *Rosa* (2222); receptionists *Ana* (3333)
/// and *Luis*, without a PIN.
async fn staff() -> Staff {
    let (tmp, access) = empty(WAIT);
    let first = access.create_employee("Marcelo".into(), Manager, pin("1111"), None).await.unwrap();
    for (name, role, pin) in [
        ("Rosa", Manager, pin("2222")),
        ("Ana", Receptionist, pin("3333")),
        ("Luis", Receptionist, None),
    ] {
        let created = access.create_employee(name.into(), role, pin, None).await.unwrap();
        assert!(created.recovery_code.is_none(), "only the first manager gets a code");
    }
    Staff { _tmp: tmp, access, code: first.recovery_code.unwrap() }
}

macro_rules! refused {
    ($result:expr, $error:pat) => {
        match $result {
            Ok(_) => panic!("accepted"),
            Err(err) => assert!(matches!(err, $error), "{err:?}"),
        }
    };
}

/// Saves the PIN-free mode straight in the database.
fn save_pin_free(tmp: &tempfile::TempDir, on: bool) {
    let conn = rusqlite::Connection::open(db::db_path(tmp.path())).unwrap();
    settings::set_pin_free(&conn, on).unwrap();
}

fn named(name: &str) -> Changes {
    Changes { name: Some(name.into()), ..Default::default() }
}
fn role(role: Role) -> Changes {
    Changes { role: Some(role), ..Default::default() }
}
fn off() -> Changes {
    Changes { active: Some(false), ..Default::default() }
}
fn on() -> Changes {
    Changes { active: Some(true), ..Default::default() }
}
fn new_pin(pin: Option<Pin>) -> Changes {
    Changes { pin: Some(pin), ..Default::default() }
}

async fn deactivate(access: &Access, id: i64) {
    access.update_employee(id, off(), None).await.unwrap();
}

// --- 3.1 signing in ---

#[tokio::test]
async fn without_pin_login_a_name_is_enough() {
    let Staff { access, _tmp, .. } = staff().await;
    let token = access.sign_in(ANA, None, None).await.unwrap().token;
    assert_eq!(access.current_user(&token).await.unwrap().unwrap().name, "Ana");
    // A second one replaces the first.
    let luis = access.sign_in(LUIS, None, None).await.unwrap().token;
    assert!(access.current_user(&token).await.unwrap().is_none());
    access.sign_out(&token);
    assert!(access.current_user(&luis).await.unwrap().is_some(), "another token ends nothing");
    access.sign_out(&luis);
    assert!(access.current_user(&luis).await.unwrap().is_none());

    refused!(access.sign_in(LUIS, None, pin("4444")).await, AccessError::Employee(EmployeeError::Invalid(_)));
    refused!(access.sign_in(999, None, None).await, AccessError::Employee(EmployeeError::NotFound));
}

#[tokio::test]
async fn pin_login_needs_the_employees_own_pin() {
    let Staff { access, _tmp, .. } = staff().await;
    let before = access.sign_in(ANA, None, None).await.unwrap().token;
    access.save_settings(true, None).await.unwrap();
    assert!(access.current_user(&before).await.unwrap().is_some(), "turning it on changes nobody");

    refused!(access.sign_in(ANA, None, None).await, AccessError::PinRequired);
    refused!(access.sign_in(ANA, pin("1111"), None).await, AccessError::PinWrong);
    assert!(access.current_user(&before).await.unwrap().is_some());
    assert!(!access.sign_in(ANA, pin("3333"), None).await.unwrap().pin_created);
}

#[tokio::test]
async fn a_first_pin_is_created_once() {
    let Staff { access, _tmp, .. } = staff().await;
    access.save_settings(true, None).await.unwrap();
    refused!(access.sign_in(LUIS, pin("4444"), None).await, AccessError::PinRequired);
    assert!(access.sign_in(LUIS, None, pin("4444")).await.unwrap().pin_created);
    refused!(access.sign_in(LUIS, None, pin("5555")).await, AccessError::Employee(EmployeeError::Invalid(_)));
    access.sign_in(LUIS, pin("4444"), None).await.unwrap();

    // Off and on again: the same PIN.
    access.save_settings(false, None).await.unwrap();
    access.save_settings(true, None).await.unwrap();
    access.sign_in(LUIS, pin("4444"), None).await.unwrap();
}

#[tokio::test]
async fn a_new_pin_replaces_the_old_one() {
    let Staff { access, _tmp, .. } = staff().await;
    access.save_settings(true, None).await.unwrap();
    access.update_employee(ANA, new_pin(pin("0042")), None).await.unwrap();
    refused!(access.sign_in(ANA, pin("3333"), None).await, AccessError::PinWrong);
    access.sign_in(ANA, pin("0042"), None).await.unwrap();
}

#[tokio::test]
async fn an_inactive_employee_is_nobody() {
    let Staff { access, _tmp, .. } = staff().await;
    let token = access.sign_in(ANA, None, None).await.unwrap().token;
    deactivate(&access, ANA).await;
    assert!(access.current_user(&token).await.unwrap().is_none());
    refused!(access.sign_in(ANA, None, None).await, AccessError::Employee(EmployeeError::NotFound));
}

#[tokio::test]
async fn idle_minutes_are_from_1_to_60() {
    let Staff { access, _tmp, .. } = staff().await;
    for minutes in [0, 61] {
        refused!(
            access.save_settings(true, Some(minutes)).await,
            AccessError::Employee(EmployeeError::Invalid(_))
        );
    }
    assert!(!access.data().await.unwrap().require_pin, "nothing saved");
    for minutes in [1, 60] {
        assert_eq!(access.save_settings(true, Some(minutes)).await.unwrap().idle_lock_minutes, Some(minutes));
    }
}

// --- 3.1 manager access ---

#[tokio::test]
async fn any_active_managers_pin_opens_administrar() {
    let Staff { access, _tmp, .. } = staff().await;
    refused!(access.open_manage(None).await, AccessError::PinRequired);
    refused!(access.open_manage(pin("3333")).await, AccessError::PinWrong);

    let first = access.open_manage(pin("1111")).await.unwrap();
    assert_eq!(access.require_manager(Some(&first)).await.unwrap(), Some(MARCELO));
    let second = access.open_manage(pin("2222")).await.unwrap();
    assert_eq!(access.require_manager(Some(&second)).await.unwrap(), Some(ROSA));
    refused!(access.require_manager(Some(&first)).await, AccessError::ManageLocked);
    refused!(access.require_manager(None).await, AccessError::ManageLocked);

    access.close_manage(&second);
    refused!(access.require_manager(Some(&second)).await, AccessError::ManageLocked);

    deactivate(&access, ROSA).await;
    refused!(access.open_manage(pin("2222")).await, AccessError::PinWrong);
}

#[tokio::test]
async fn a_manager_who_stops_being_one_loses_access() {
    let Staff { access, _tmp, .. } = staff().await;
    let token = access.open_manage(pin("2222")).await.unwrap();
    access.update_employee(ROSA, role(Receptionist), None).await.unwrap();
    refused!(access.require_manager(Some(&token)).await, AccessError::ManageLocked);
}

#[tokio::test]
async fn without_a_manager_no_pin_is_needed_and_the_access_outlives_that() {
    let (_tmp, access) = empty(WAIT);
    refused!(access.require_manager(None).await, AccessError::ManageLocked);
    let token = access.open_manage(None).await.unwrap();
    assert_eq!(access.require_manager(Some(&token)).await.unwrap(), None);
    access.create_employee("Marcelo".into(), Manager, pin("1111"), None).await.unwrap();
    access.require_manager(Some(&token)).await.unwrap();
    refused!(access.open_manage(None).await, AccessError::PinRequired);
}

// --- 3.2 wrong tries ---

/// Four wrong PINs for Ana, which lock nothing yet.
async fn four_wrong(access: &Access) {
    for _ in 0..4 {
        refused!(access.sign_in(ANA, pin("0000"), None).await, AccessError::PinWrong);
    }
}

#[tokio::test]
async fn the_fifth_wrong_pin_in_a_row_locks_for_a_while() {
    let Staff { access, _tmp, .. } = staff().await;
    access.save_settings(true, None).await.unwrap();
    four_wrong(&access).await;
    refused!(access.sign_in(ANA, pin("0000"), None).await, AccessError::PinLocked);
    refused!(access.sign_in(ANA, pin("3333"), None).await, AccessError::PinLocked);
    // Nobody else is locked, and neither is Administrar.
    access.sign_in(MARCELO, pin("1111"), None).await.unwrap();
    access.open_manage(pin("1111")).await.unwrap();

    tokio::time::sleep(WAIT).await;
    // The count starts again after the wait.
    refused!(access.sign_in(ANA, pin("0000"), None).await, AccessError::PinWrong);
    access.sign_in(ANA, pin("3333"), None).await.unwrap();
}

#[tokio::test]
async fn a_right_pin_resets_the_count() {
    let Staff { access, _tmp, .. } = staff().await;
    access.save_settings(true, None).await.unwrap();
    four_wrong(&access).await;
    access.sign_in(ANA, pin("3333"), None).await.unwrap();
    four_wrong(&access).await;
    access.sign_in(ANA, pin("3333"), None).await.unwrap();
}

#[tokio::test]
async fn administrar_and_the_code_have_their_own_counts() {
    let Staff { access, code, _tmp } = staff().await;
    access.save_settings(true, None).await.unwrap();
    for _ in 0..4 {
        refused!(access.open_manage(pin("0000")).await, AccessError::PinWrong);
    }
    refused!(access.open_manage(pin("0000")).await, AccessError::PinLocked);
    refused!(access.open_manage(pin("1111")).await, AccessError::PinLocked);
    access.sign_in(MARCELO, pin("1111"), None).await.unwrap();

    let wrong = || access.recover(RecoveryCode::typed("AAAA"), MARCELO, Pin::parse("9999").unwrap());
    for _ in 0..4 {
        refused!(wrong().await, AccessError::RecoveryCodeWrong);
    }
    refused!(wrong().await, AccessError::PinLocked);
    refused!(access.recover(code, MARCELO, Pin::parse("9999").unwrap()).await, AccessError::PinLocked);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn parallel_tries_are_counted_one_by_one() {
    let (_tmp, access) = empty(Duration::from_secs(60));
    access.create_employee("Marcelo".into(), Manager, pin("1111"), None).await.unwrap();
    let tries: Vec<_> = (0..10)
        .map(|_| {
            let access = access.clone();
            tokio::spawn(async move { access.open_manage(pin("0000")).await.unwrap_err() })
        })
        .collect();
    let mut wrong = 0;
    for tried in tries {
        match tried.await.unwrap() {
            AccessError::PinWrong => wrong += 1,
            err => assert!(matches!(err, AccessError::PinLocked), "{err:?}"),
        }
    }
    assert_eq!(wrong, 4, "the fifth answers that it is locked");
}

// --- 3.3 recovery ---

#[tokio::test]
async fn the_code_gives_a_manager_a_new_pin_once() {
    let Staff { access, code, _tmp } = staff().await;
    let nines = Pin::parse("9999").unwrap();
    // A receptionist or an inactive manager is refused, and the code still works.
    deactivate(&access, ROSA).await;
    for id in [ANA, ROSA, 999] {
        refused!(
            access.recover(code.clone(), id, nines.clone()).await,
            AccessError::Employee(EmployeeError::NotFound)
        );
    }
    let recovered = access.recover(code.clone(), MARCELO, nines.clone()).await.unwrap();
    assert_eq!(access.require_manager(Some(&recovered.token)).await.unwrap(), Some(MARCELO));
    assert_ne!(recovered.recovery_code, code);
    refused!(access.open_manage(pin("1111")).await, AccessError::PinWrong);
    access.open_manage(pin("9999")).await.unwrap();

    refused!(access.recover(code, MARCELO, nines.clone()).await, AccessError::RecoveryCodeWrong);
    access.recover(recovered.recovery_code, MARCELO, nines).await.unwrap();
}

#[tokio::test]
async fn a_generated_code_replaces_the_old_one() {
    let Staff { access, code, _tmp } = staff().await;
    let new = access.new_recovery_code().await.unwrap();
    let nines = Pin::parse("9999").unwrap();
    refused!(access.recover(code, MARCELO, nines.clone()).await, AccessError::RecoveryCodeWrong);
    access.recover(new, MARCELO, nines).await.unwrap();
}

#[tokio::test]
async fn there_is_no_code_before_the_first_manager() {
    let (_tmp, access) = empty(WAIT);
    refused!(
        access.recover(RecoveryCode::typed("AAAA"), 1, Pin::parse("9999").unwrap()).await,
        AccessError::RecoveryCodeWrong
    );
    refused!(
        access.new_recovery_code().await,
        AccessError::Employee(EmployeeError::FirstManagerNeeded)
    );
}

// --- pin-free-mode 1.2: the PIN of an action ---

#[tokio::test]
async fn an_action_needs_no_pin_unless_the_pin_free_mode_is_in_effect() {
    let Staff { access, _tmp, .. } = staff().await;
    access.approve(None).await.unwrap();
    access.approve(pin("0000")).await.unwrap();

    // Saved as on, but without a manager.
    let (tmp, access) = empty(WAIT);
    save_pin_free(&tmp, true);
    access.approve(None).await.unwrap();
}

#[tokio::test]
async fn an_action_needs_an_active_managers_pin_in_the_pin_free_mode() {
    let Staff { access, _tmp, .. } = staff().await;
    save_pin_free(&_tmp, true);
    refused!(access.approve(None).await, AccessError::PinRequired);
    refused!(access.approve(pin("3333")).await, AccessError::PinWrong);
    access.approve(pin("1111")).await.unwrap();
    access.approve(pin("2222")).await.unwrap();
    // It was for that action only.
    refused!(access.approve(None).await, AccessError::PinRequired);

    let conn = rusqlite::Connection::open(db::db_path(_tmp.path())).unwrap();
    conn.execute("UPDATE employees SET active = 0 WHERE id = ?1", [ROSA]).unwrap();
    refused!(access.approve(pin("2222")).await, AccessError::PinWrong);
}

#[tokio::test]
async fn wrong_pins_for_actions_and_for_administrar_count_together() {
    let Staff { access, _tmp, .. } = staff().await;
    save_pin_free(&_tmp, true);
    for _ in 0..2 {
        refused!(access.approve(pin("0000")).await, AccessError::PinWrong);
        refused!(access.open_manage(pin("0000")).await, AccessError::PinWrong);
    }
    refused!(access.approve(pin("0000")).await, AccessError::PinLocked);
    refused!(access.approve(pin("1111")).await, AccessError::PinLocked);
    refused!(access.open_manage(pin("1111")).await, AccessError::PinLocked);
    tokio::time::sleep(WAIT).await;
    access.approve(pin("1111")).await.unwrap();
}

// --- pin-free-mode 1.4: anyone can manage ---

#[tokio::test]
async fn administrar_opens_without_a_pin_in_the_pin_free_mode() {
    let Staff { access, _tmp, .. } = staff().await;
    save_pin_free(&_tmp, true);
    access.require_manager(None).await.unwrap();
    refused!(access.open_manage(pin("3333")).await, AccessError::PinWrong);
    let with_pin = access.open_manage(pin("1111")).await.unwrap();
    assert_eq!(access.require_manager(Some(&with_pin)).await.unwrap(), Some(MARCELO));
    let without = access.open_manage(None).await.unwrap();
    assert_eq!(access.require_manager(Some(&without)).await.unwrap(), None);

    let saved = access.save_pin_free(false, 5, pin("2222")).await.unwrap();
    refused!(access.require_manager(Some(&without)).await, AccessError::ManageLocked);
    refused!(access.require_manager(None).await, AccessError::ManageLocked);
    assert_eq!(access.require_manager(saved.token.as_deref()).await.unwrap(), Some(ROSA));
    refused!(access.open_manage(None).await, AccessError::PinRequired);
}

#[tokio::test]
async fn an_access_given_without_a_pin_ends_with_the_mode() {
    let Staff { access, _tmp, .. } = staff().await;
    save_pin_free(&_tmp, true);
    // As when it is given while another window turns the mode off.
    let token = access.open_manage(None).await.unwrap();
    save_pin_free(&_tmp, false);
    refused!(access.require_manager(Some(&token)).await, AccessError::ManageLocked);
}

#[tokio::test]
async fn a_saved_mode_opens_nothing_without_a_manager() {
    let (tmp, access) = empty(WAIT);
    save_pin_free(&tmp, true);
    refused!(access.require_manager(None).await, AccessError::ManageLocked);
    // The setup's access still outlives the creation of the first manager,
    // which makes the mode work again.
    let token = access.open_manage(None).await.unwrap();
    access.create_employee("Marcelo".into(), Manager, pin("1111"), None).await.unwrap();
    access.require_manager(None).await.unwrap();
    save_pin_free(&tmp, false);
    access.require_manager(Some(&token)).await.unwrap();
}

// --- pin-free-mode 2.2: PINs and managers stay protected ---

#[tokio::test]
async fn changes_to_pins_and_managers_need_a_managers_pin_in_the_pin_free_mode() {
    let Staff { access, _tmp, .. } = staff().await;
    save_pin_free(&_tmp, true);
    // Each one is refused without the PIN and with a receptionist's, and then
    // saved, so the next one starts from it.
    for (what, id, changes) in [
        ("giving oneself a PIN", LUIS, new_pin(pin("4444"))),
        ("changing a PIN", ANA, new_pin(pin("5555"))),
        ("making someone a manager", ANA, role(Manager)),
        ("demoting", ANA, role(Receptionist)),
        ("removing a PIN", ANA, new_pin(None)),
        ("deactivating a manager", ROSA, off()),
        ("reactivating a manager", ROSA, on()),
        ("with a name", ROSA, Changes { name: Some("Rosa Paz".into()), ..off() }),
        ("demoting an inactive manager", ROSA, role(Receptionist)),
        ("making an inactive one a manager", ROSA, role(Manager)),
    ] {
        let before = access.data().await.unwrap();
        refused!(access.update_employee(id, changes.clone(), None).await, AccessError::PinRequired);
        refused!(access.update_employee(id, changes.clone(), pin("0000")).await, AccessError::PinWrong);
        assert_eq!(access.data().await.unwrap(), before, "{what}: nothing saved");
        access.update_employee(id, changes, pin("1111")).await.unwrap_or_else(|err| panic!("{what}: {err}"));
    }
    access.open_manage(pin("1111")).await.unwrap();
    save_pin_free(&_tmp, false);
    access.save_settings(true, None).await.unwrap();
    access.sign_in(LUIS, pin("4444"), None).await.unwrap();
}

#[tokio::test]
async fn an_inactive_managers_own_pin_does_not_bring_them_back() {
    let Staff { access, _tmp, .. } = staff().await;
    deactivate(&access, ROSA).await;
    save_pin_free(&_tmp, true);
    refused!(access.update_employee(ROSA, on(), pin("2222")).await, AccessError::PinWrong);
}

#[tokio::test]
async fn other_changes_to_employees_are_free_in_the_pin_free_mode() {
    let Staff { access, _tmp, .. } = staff().await;
    save_pin_free(&_tmp, true);
    for (id, changes) in [
        (ROSA, named("Rosa Paz")),
        (ROSA, Changes { name: Some("Rosa".into()), role: Some(Manager), active: Some(true), pin: None }),
        (ANA, off()),
        (ANA, on()),
        (ANA, role(Receptionist)),
    ] {
        access.update_employee(id, changes, None).await.unwrap();
    }
    access.create_employee("Bruno".into(), Receptionist, None, None).await.unwrap();
}

#[tokio::test]
async fn creating_a_manager_or_a_pin_needs_a_managers_pin_in_the_pin_free_mode() {
    let Staff { access, _tmp, .. } = staff().await;
    save_pin_free(&_tmp, true);
    for (name, role) in [("Bruno", Receptionist), ("Carla", Manager)] {
        let create = |by: Option<Pin>| access.create_employee(name.into(), role, pin("4444"), by);
        refused!(create(None).await, AccessError::PinRequired);
        refused!(create(pin("3333")).await, AccessError::PinWrong);
        assert_eq!(access.data().await.unwrap().employees.iter().filter(|e| e.name == name).count(), 0);
        create(pin("2222")).await.unwrap();
    }
}

#[tokio::test]
async fn what_can_not_be_saved_is_said_before_asking_for_a_pin() {
    let Staff { access, _tmp, .. } = staff().await;
    save_pin_free(&_tmp, true);
    refused!(
        access.create_employee("ROSA".into(), Manager, pin("4444"), None).await,
        AccessError::Employee(EmployeeError::NameTaken)
    );
    refused!(
        access.update_employee(LUIS, role(Manager), None).await,
        AccessError::Employee(EmployeeError::ManagerNeedsPin)
    );
    refused!(access.update_employee(999, off(), None).await, AccessError::Employee(EmployeeError::NotFound));
    access.update_employee(ROSA, off(), pin("1111")).await.unwrap();
    refused!(
        access.update_employee(MARCELO, off(), None).await,
        AccessError::Employee(EmployeeError::LastManager)
    );
}

#[tokio::test]
async fn the_first_manager_needs_no_pin_when_the_mode_was_left_on() {
    let (tmp, access) = empty(WAIT);
    save_pin_free(&tmp, true);
    let created = access.create_employee("Marcelo".into(), Manager, pin("1111"), None).await.unwrap();
    assert!(created.recovery_code.is_some());
    assert!(created.data.pin_free);
}
