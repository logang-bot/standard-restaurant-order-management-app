-- The tables of the restaurant and the reservations made by phone. The rules
-- are checked in backend/src/dining_tables.rs and backend/src/reservations/,
-- which give each refusal its error code; the constraints here are the safety
-- net. Inserts nothing: a database with only settings has to count as empty
-- (backend/src/backup/copy.rs).
CREATE TABLE dining_tables (
    id         INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    -- The name without case, accents or extra spaces (backend/src/text.rs).
    name_key   TEXT NOT NULL,
    seats      INTEGER NOT NULL CHECK (seats BETWEEN 1 AND 50),
    sort_order INTEGER NOT NULL,
    active     INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX dining_tables_active_name ON dining_tables (name_key) WHERE active = 1;

CREATE TABLE reservations (
    id              INTEGER PRIMARY KEY,
    -- Made by the window with the form, so sending it twice saves it once.
    idempotency_key TEXT NOT NULL UNIQUE,
    business_day    TEXT NOT NULL,
    -- Stored and not worked out from the time: when the hours change, a table
    -- stays promised for the same one.
    shift           TEXT NOT NULL CHECK (shift IN ('lunch', 'dinner')),
    -- Local time without a zone (YYYY-MM-DDTHH:MM): "at eight" stays at eight
    -- if the laptop's time zone is corrected. After midnight it has the next
    -- date, so it sorts by itself.
    starts_at       TEXT NOT NULL,
    customer_name   TEXT NOT NULL,
    customer_key    TEXT NOT NULL,
    -- As it was typed, and only its digits to search it.
    phone           TEXT NOT NULL,
    phone_digits    TEXT NOT NULL,
    -- NULL when the customer didn't say how many.
    people          INTEGER CHECK (people BETWEEN 1 AND 200),
    note            TEXT NOT NULL DEFAULT '',
    status          TEXT NOT NULL DEFAULT 'booked'
        CHECK (status IN ('booked', 'arrived', 'no_show', 'cancelled')),
    -- Goes up with each change. Its tables are the ones with this version.
    version         INTEGER NOT NULL DEFAULT 1,
    created_by      INTEGER NOT NULL REFERENCES employees (id),
    created_at      TEXT NOT NULL
);

CREATE INDEX reservations_day ON reservations (business_day, starts_at);

-- The tables of every version of every reservation: a change adds rows and
-- deletes none. The day and the shift are repeated here because an index can't
-- look at another table.
CREATE TABLE reservation_tables (
    reservation_id INTEGER NOT NULL REFERENCES reservations (id),
    version        INTEGER NOT NULL,
    table_id       INTEGER NOT NULL REFERENCES dining_tables (id),
    business_day   TEXT NOT NULL,
    shift          TEXT NOT NULL CHECK (shift IN ('lunch', 'dinner')),
    -- Nobody else can have it for that day and shift.
    holds          INTEGER NOT NULL CHECK (holds IN (0, 1)),
    PRIMARY KEY (reservation_id, version, table_id)
);

-- A table is never promised twice, even if a rule in Rust had a mistake.
CREATE UNIQUE INDEX reservation_tables_held ON reservation_tables (table_id, business_day, shift) WHERE holds = 1;

-- Who did what to a reservation, and when, with what it said after that. Its
-- tables are the ones of the same version.
CREATE TABLE reservation_events (
    id             INTEGER PRIMARY KEY,
    reservation_id INTEGER NOT NULL REFERENCES reservations (id),
    -- 'taken', 'changed', 'moved' or 'move_undone'; later changes add kinds.
    kind           TEXT NOT NULL,
    from_status    TEXT,
    to_status      TEXT NOT NULL,
    version        INTEGER NOT NULL,
    business_day   TEXT NOT NULL,
    shift          TEXT NOT NULL,
    starts_at      TEXT NOT NULL,
    customer_name  TEXT NOT NULL,
    phone          TEXT NOT NULL,
    people         INTEGER,
    note           TEXT NOT NULL,
    employee_id    INTEGER NOT NULL REFERENCES employees (id),
    at             TEXT NOT NULL
);

CREATE INDEX reservation_events_reservation ON reservation_events (reservation_id);

-- The days with hours of their own. Rows are only added: the last one of a day
-- counts, and the others say who changed what.
CREATE TABLE reservation_hours (
    id           INTEGER PRIMARY KEY,
    business_day TEXT NOT NULL,
    -- JSON (backend/src/reservations/hours.rs), or NULL to go back to the usual
    -- ones.
    hours        TEXT,
    employee_id  INTEGER NOT NULL REFERENCES employees (id),
    at           TEXT NOT NULL
);

CREATE INDEX reservation_hours_day ON reservation_hours (business_day);
