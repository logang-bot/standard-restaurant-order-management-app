//! employees: the rules, straight on the database.

use backend::db::{self, MIGRATIONS};
use backend::employees::{
    self, AccessData, Employee, EmployeeChanges, EmployeeError, NewEmployee, Role, write,
};
use backend::settings;
use rusqlite::Connection;

use Role::{Manager, Receptionist};

fn open() -> (tempfile::TempDir, Connection) {
    let tmp = tempfile::tempdir().unwrap();
    let conn = db::open_and_migrate(tmp.path(), MIGRATIONS).unwrap();
    (tmp, conn)
}

fn create(conn: &mut Connection, name: &str, role: Role, pin: Option<&str>) -> Result<i64, EmployeeError> {
    let new = NewEmployee { name: name.into(), role, pin_hash: pin.map(Into::into) };
    write(conn, |tx| employees::create(tx, new)).map(|(id, _)| id)
}

fn update(conn: &mut Connection, id: i64, changes: EmployeeChanges) -> Result<AccessData, EmployeeError> {
    write(conn, |tx| employees::update(tx, id, changes)).map(|(_, data)| data)
}

fn renamed(name: &str) -> EmployeeChanges {
    EmployeeChanges { name: Some(name.into()), ..Default::default() }
}
fn role(role: Role) -> EmployeeChanges {
    EmployeeChanges { role: Some(role), ..Default::default() }
}
fn active(active: bool) -> EmployeeChanges {
    EmployeeChanges { active: Some(active), ..Default::default() }
}
fn pin(hash: Option<&str>) -> EmployeeChanges {
    EmployeeChanges { pin_hash: Some(hash.map(Into::into)), ..Default::default() }
}

/// Every column of every row.
fn raw(conn: &Connection) -> Vec<(i64, String, String, String, Option<String>, bool)> {
    conn.prepare("SELECT id, name, name_key, role, pin_hash, active FROM employees ORDER BY id")
        .unwrap()
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)))
        .unwrap()
        .map(Result::unwrap)
        .collect()
}

/// *Marcelo* (1), a manager, and *Ana* (2), a receptionist without a PIN.
fn staffed() -> (tempfile::TempDir, Connection) {
    let (tmp, mut conn) = open();
    assert_eq!(create(&mut conn, "Marcelo", Manager, Some("m")).unwrap(), 1);
    assert_eq!(create(&mut conn, "Ana", Receptionist, None).unwrap(), 2);
    (tmp, conn)
}

/// Asserts that a change is refused and leaves every row as it was.
macro_rules! refused {
    ($conn:expr, $change:expr, $error:pat) => {{
        let before = raw(&$conn);
        let err = $change.unwrap_err();
        assert!(matches!(err, $error), "{err:?}");
        assert_eq!(raw(&$conn), before);
    }};
}

#[test]
fn a_new_employee_is_active_and_shows_only_whether_there_is_a_pin() {
    let (_tmp, conn) = staffed();
    let data = employees::load(&conn).unwrap();
    assert_eq!(
        data.employees,
        [
            Employee { id: 2, name: "Ana".into(), role: Receptionist, active: true, has_pin: false },
            Employee { id: 1, name: "Marcelo".into(), role: Manager, active: true, has_pin: true },
        ]
    );
    assert!(data.has_manager && !data.require_pin);
}

#[test]
fn names_have_1_to_40_characters_without_the_spaces_around_them() {
    let (_tmp, mut conn) = staffed();
    let longest = "ñ".repeat(40);
    let id = create(&mut conn, &format!("  {longest} "), Receptionist, None).unwrap();
    assert_eq!(employees::find(&conn, id).unwrap().name, longest);
    for name in ["", "   ", &"a".repeat(41)] {
        refused!(conn, create(&mut conn, name, Receptionist, None), EmployeeError::Invalid(_));
        refused!(conn, update(&mut conn, 2, renamed(name)), EmployeeError::Invalid(_));
    }
}

#[test]
fn active_employees_have_different_names() {
    let (_tmp, mut conn) = staffed();
    let jose = create(&mut conn, "José Pérez", Receptionist, None).unwrap();
    refused!(conn, create(&mut conn, " jose  perez", Receptionist, None), EmployeeError::NameTaken);
    refused!(conn, update(&mut conn, 2, renamed("JOSE PEREZ")), EmployeeError::NameTaken);
    // Their own name in another form is fine.
    update(&mut conn, jose, renamed("Jose Perez")).unwrap();

    update(&mut conn, jose, active(false)).unwrap();
    let other = create(&mut conn, "José Pérez", Receptionist, None).unwrap();
    refused!(conn, update(&mut conn, jose, active(true)), EmployeeError::NameTaken);
    update(&mut conn, other, renamed("José P.")).unwrap();
    update(&mut conn, jose, active(true)).unwrap();
}

#[test]
fn active_ones_come_first_each_group_by_name() {
    let (_tmp, mut conn) = staffed();
    for name in ["Zoe", "Álvaro", "Bruno", "Abel"] {
        create(&mut conn, name, Receptionist, None).unwrap();
    }
    for id in [5, 6] {
        update(&mut conn, id, active(false)).unwrap();
    }
    let names: Vec<_> = employees::load(&conn).unwrap().employees.into_iter().map(|e| e.name).collect();
    assert_eq!(names, ["Álvaro", "Ana", "Marcelo", "Zoe", "Abel", "Bruno"]);
}

#[test]
fn a_pin_stays_changes_or_goes_away() {
    let (_tmp, mut conn) = staffed();
    update(&mut conn, 2, pin(Some("a"))).unwrap();
    update(&mut conn, 2, renamed("Ana Quispe")).unwrap();
    assert_eq!(employees::pin_hash(&conn, 2).unwrap().as_deref(), Some("a"));
    update(&mut conn, 2, active(false)).unwrap();
    update(&mut conn, 2, active(true)).unwrap();
    assert_eq!(employees::pin_hash(&conn, 2).unwrap().as_deref(), Some("a"));
    update(&mut conn, 2, pin(None)).unwrap();
    assert_eq!(employees::pin_hash(&conn, 2).unwrap(), None);
}

#[test]
fn a_manager_always_has_a_pin() {
    let (_tmp, mut conn) = staffed();
    refused!(conn, create(&mut conn, "Rosa", Manager, None), EmployeeError::ManagerNeedsPin);
    refused!(conn, update(&mut conn, 1, pin(None)), EmployeeError::ManagerNeedsPin);
    refused!(conn, update(&mut conn, 2, role(Manager)), EmployeeError::ManagerNeedsPin);
    let promoted = EmployeeChanges { role: Some(Manager), ..pin(Some("a")) };
    update(&mut conn, 2, promoted).unwrap();
    // As a receptionist again, the PIN can go in the same save.
    update(&mut conn, 2, EmployeeChanges { role: Some(Receptionist), ..pin(None) }).unwrap();
}

#[test]
fn the_last_active_manager_stays() {
    let (_tmp, mut conn) = staffed();
    refused!(conn, update(&mut conn, 1, active(false)), EmployeeError::LastManager);
    refused!(conn, update(&mut conn, 1, role(Receptionist)), EmployeeError::LastManager);

    let rosa = create(&mut conn, "Rosa", Manager, Some("r")).unwrap();
    update(&mut conn, 1, active(false)).unwrap();
    // An inactive manager doesn't count.
    refused!(conn, update(&mut conn, rosa, role(Receptionist)), EmployeeError::LastManager);
    update(&mut conn, 1, active(true)).unwrap();
    update(&mut conn, rosa, role(Receptionist)).unwrap();
}

#[test]
fn the_first_employee_is_a_manager() {
    let (_tmp, mut conn) = open();
    refused!(conn, create(&mut conn, "Ana", Receptionist, None), EmployeeError::FirstManagerNeeded);
    assert!(!employees::load(&conn).unwrap().has_manager);
    create(&mut conn, "Marcelo", Manager, Some("m")).unwrap();
    create(&mut conn, "Ana", Receptionist, None).unwrap();
}

#[test]
fn an_unknown_employee_is_not_found() {
    let (_tmp, mut conn) = staffed();
    refused!(conn, update(&mut conn, 999, renamed("Nadie")), EmployeeError::NotFound);
}

// --- pin-free-mode 1.1 ---

#[test]
fn the_pin_free_mode_has_no_effect_without_an_active_manager() {
    let (_tmp, mut conn) = open();
    settings::set_pin_free(&conn, true).unwrap();
    settings::set_hide_after_minutes(&conn, 10).unwrap();
    let data = employees::load(&conn).unwrap();
    assert_eq!((data.pin_free, data.hide_after_minutes), (false, 10));
    assert!(!employees::pin_free(&conn).unwrap());

    // A saved mode works again once there is one.
    create(&mut conn, "Marcelo", Manager, Some("m")).unwrap();
    assert!(employees::load(&conn).unwrap().pin_free);
    assert!(employees::pin_free(&conn).unwrap());

    settings::set_pin_free(&conn, false).unwrap();
    assert!(!employees::load(&conn).unwrap().pin_free);
    assert!(!employees::pin_free(&conn).unwrap());
}
