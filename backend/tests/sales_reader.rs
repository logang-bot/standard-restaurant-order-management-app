//! access-control and pin-free-mode specs: which manager reads the sales. Who
//! can read them over HTTP is in `sales_access.rs`.

use std::time::Duration;

use backend::access::{Access, AccessError, Changes};
use backend::db::{self, Db, MIGRATIONS};
use backend::employees::Role;
use backend::secrets::Pin;

fn pin(text: &str) -> Option<Pin> {
    Pin::parse(text)
}

fn empty() -> (tempfile::TempDir, Access) {
    let folder = tempfile::tempdir().unwrap();
    let db = Db::new(db::open_and_migrate(folder.path(), MIGRATIONS).unwrap());
    (folder, Access::new(db, Duration::from_secs(60)))
}

/// The managers *Marcelo* (1111) and *Rosa* (2222).
async fn with_two_managers() -> (tempfile::TempDir, Access) {
    let (folder, access) = empty();
    for (name, digits) in [("Marcelo", "1111"), ("Rosa", "2222")] {
        access.create_employee(name.into(), Role::Manager, pin(digits), None).await.unwrap();
    }
    (folder, access)
}

/// The ID and the name of who reads them with the access of that PIN.
async fn reader(access: &Access, digits: Option<&str>) -> Option<(i64, String)> {
    let token = access.open_manage(digits.and_then(pin)).await.unwrap();
    let reader = access.require_sales_reader(Some(&token)).await.unwrap();
    reader.map(|manager| (manager.id, manager.name))
}

#[tokio::test]
async fn it_is_the_manager_whose_pin_opened_administrar() {
    let (_folder, access) = with_two_managers().await;
    assert_eq!(reader(&access, Some("1111")).await, Some((1, "Marcelo".into())));
    assert_eq!(reader(&access, Some("2222")).await, Some((2, "Rosa".into())));
}

#[tokio::test]
async fn it_has_the_name_that_they_have_now() {
    let (_folder, access) = with_two_managers().await;
    let token = access.open_manage(pin("2222")).await.unwrap();
    let new_name = Changes { name: Some("Rosa Paz".into()), ..Default::default() };
    access.update_employee(2, new_name, None).await.unwrap();
    assert_eq!(access.require_sales_reader(Some(&token)).await.unwrap().unwrap().name, "Rosa Paz");
}

#[tokio::test]
async fn in_the_pin_free_mode_it_is_the_one_who_entered_the_pin_for_the_sales() {
    let (_folder, access) = with_two_managers().await;
    access.save_pin_free(true, 5, pin("1111")).await.unwrap();
    assert_eq!(reader(&access, Some("2222")).await, Some((2, "Rosa".into())));
    let without_pin = access.open_manage(None).await.unwrap();
    let refused = access.require_sales_reader(Some(&without_pin)).await;
    assert!(matches!(refused, Err(AccessError::PinRequired)), "{refused:?}");
}

#[tokio::test]
async fn before_there_is_a_manager_it_is_nobody() {
    let (_folder, access) = empty();
    assert_eq!(reader(&access, None).await, None);
}
