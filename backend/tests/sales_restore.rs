//! After a restore, the sales are those of the backup's orders.

mod common;

use backend::db::{self, MIGRATIONS};
use common::World;
use common::sales::*;
use rusqlite::Connection;
use serde_json::{Value, json};

/// Leaves the orders of a shop in the data folder of `world`, before it opens.
fn move_in(world: &World, shop: &Shop) {
    std::fs::create_dir_all(world.data_dir()).unwrap();
    let to = db::db_path(&world.data_dir());
    shop.conn.execute("VACUUM INTO ?1", [to.to_str().unwrap()]).unwrap();
    db::open_and_migrate(&world.data_dir(), MIGRATIONS).unwrap();
}

fn sales(conn: &Connection) -> Value {
    let day = |text: &str| text.parse().unwrap();
    let period = backend::sales::period::Period { from: day("2026-12-19"), to: day("2026-12-21") };
    json!(backend::sales::report(conn, day("2026-12-21"), period).unwrap())
}

fn change_the_past(conn: &mut Connection) {
    conn.execute_batch(
        "UPDATE orders SET status = 'cancelled', cancel_reason = 'El cliente se fue' WHERE id = 1;
         UPDATE menu_items SET name = 'Silpancho cochabambino' WHERE id = 1;",
    )
    .unwrap();
}

fn world_with_two_sales() -> World {
    let (world, mut shop) = (World::new(), Shop::open());
    shop.sell("2026-12-19T12:00:00", &[(SILPANCHO, 2)]);
    shop.take_away("2026-12-20T19:00:00", &[(SILPANCHO, 1), (JUGO, 3)]);
    move_in(&world, &shop);
    world
}

#[tokio::test]
async fn the_sales_come_back_with_the_backup() {
    let world = world_with_two_sales();
    let running = world.start_configured().await;
    let before = running.db.call(|conn| Ok(sales(conn))).await.unwrap();
    assert_eq!((&before["orders"], &before["totalCentavos"]), (&json!(2), &json!(13_500)));
    let backup = running.backups.take_backup().await.unwrap();
    let changed = running.db.call(|conn| { change_the_past(conn); Ok(sales(conn)) }).await.unwrap();
    assert_eq!((&changed["orders"], &changed["cancelled"]["orders"]), (&json!(1), &json!(1)));

    running.backups.restore(&backup.name).await.unwrap();
    world.wait_for_restart(1).await;
    assert_eq!(world.start().await.db.call(|conn| Ok(sales(conn))).await.unwrap(), before);
}
