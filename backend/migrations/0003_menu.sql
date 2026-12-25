-- The menu. The rules are checked in backend/src/menu.rs, which gives each
-- refusal its error code; the constraints here are the safety net.
-- Inserts nothing: a database with only settings has to count as empty
-- (see holds_no_restaurant_data in backend/src/backup/copy.rs).
CREATE TABLE categories (
    id         INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    -- The name without case, accents or extra spaces (backend/src/text.rs).
    name_key   TEXT NOT NULL,
    -- One of the names in backend/src/menu.rs, not a colour value.
    color      TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    active     INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX categories_active_name ON categories (name_key) WHERE active = 1;

CREATE TABLE menu_items (
    id             INTEGER PRIMARY KEY,
    category_id    INTEGER NOT NULL REFERENCES categories (id),
    name           TEXT NOT NULL,
    name_key       TEXT NOT NULL,
    price_centavos INTEGER NOT NULL CHECK (price_centavos > 0),
    description    TEXT NOT NULL DEFAULT '',
    short_name     TEXT NOT NULL DEFAULT '',
    -- Position within its category.
    sort_order     INTEGER NOT NULL,
    popular        INTEGER NOT NULL DEFAULT 0,
    -- The business day (YYYY-MM-DD) it was marked sold out. Only counts while
    -- that day is today, so old marks are left as they are.
    sold_out_on    TEXT,
    active         INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX menu_items_active_name ON menu_items (category_id, name_key) WHERE active = 1;
