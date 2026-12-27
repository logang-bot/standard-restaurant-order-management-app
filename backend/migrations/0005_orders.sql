-- The orders. The rules are checked in backend/src/orders.rs, which gives each
-- refusal its error code; the constraints here are the safety net. Inserts
-- nothing: a database with only settings has to count as empty
-- (backend/src/backup/copy.rs).
CREATE TABLE orders (
    id              INTEGER PRIMARY KEY,
    -- Made by the window with the order, so sending it twice saves it once.
    idempotency_key TEXT NOT NULL UNIQUE,
    -- The day it was registered (YYYY-MM-DD) and its number within it.
    business_day    TEXT NOT NULL,
    daily_number    INTEGER NOT NULL CHECK (daily_number > 0),
    customer_name   TEXT NOT NULL,
    -- The name without case, accents or extra spaces (backend/src/text.rs).
    customer_key    TEXT NOT NULL,
    service         TEXT NOT NULL CHECK (service IN ('dine_in', 'takeaway')),
    status          TEXT NOT NULL DEFAULT 'new'
        CHECK (status IN ('new', 'preparing', 'ready', 'delivered', 'cancelled')),
    total_centavos  INTEGER NOT NULL CHECK (total_centavos > 0),
    -- Goes up with each edit. Its lines are the ones with this version.
    version         INTEGER NOT NULL DEFAULT 1,
    created_by      INTEGER NOT NULL REFERENCES employees (id),
    created_at      TEXT NOT NULL,
    -- Cancelled by undoing the registration, not with a reason.
    undone          INTEGER NOT NULL DEFAULT 0,
    cancel_reason   TEXT,
    UNIQUE (business_day, daily_number),
    CHECK (undone = 0 OR status = 'cancelled'),
    CHECK (status <> 'cancelled' OR undone = 1 OR cancel_reason IS NOT NULL)
);

CREATE INDEX orders_created_at ON orders (created_at);

-- Every version of every order: an edit adds lines and deletes none.
CREATE TABLE order_lines (
    order_id            INTEGER NOT NULL REFERENCES orders (id),
    version             INTEGER NOT NULL,
    position            INTEGER NOT NULL,
    item_id             INTEGER NOT NULL REFERENCES menu_items (id),
    -- Copied from the menu when the dish was added to the order.
    item_name           TEXT NOT NULL,
    unit_price_centavos INTEGER NOT NULL,
    quantity            INTEGER NOT NULL CHECK (quantity > 0),
    note                TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (order_id, version, position)
);

-- Who did what to an order, and when. With the lines of the same version it
-- says what the order was after each change.
CREATE TABLE order_events (
    id            INTEGER PRIMARY KEY,
    order_id      INTEGER NOT NULL REFERENCES orders (id),
    -- 'registered', 'edited' or 'undone'; later changes add kinds.
    kind          TEXT NOT NULL,
    from_status   TEXT,
    to_status     TEXT NOT NULL,
    version       INTEGER NOT NULL,
    customer_name TEXT NOT NULL,
    service       TEXT NOT NULL,
    employee_id   INTEGER NOT NULL REFERENCES employees (id),
    at            TEXT NOT NULL
);

CREATE INDEX order_events_order ON order_events (order_id);
