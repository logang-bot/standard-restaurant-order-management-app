-- Who works at the restaurant. The rules are checked in
-- backend/src/employees.rs, which gives each refusal its error code; the
-- constraints here are the safety net. Inserts nothing: a database with only
-- settings has to count as empty (backend/src/backup/copy.rs).
CREATE TABLE employees (
    id       INTEGER PRIMARY KEY,
    name     TEXT NOT NULL,
    -- The name without case, accents or extra spaces (backend/src/text.rs).
    name_key TEXT NOT NULL,
    role     TEXT NOT NULL CHECK (role IN ('receptionist', 'manager')),
    -- An Argon2 hash (backend/src/secrets.rs), never the PIN.
    pin_hash TEXT,
    active   INTEGER NOT NULL DEFAULT 1,
    CHECK (role <> 'manager' OR pin_hash IS NOT NULL)
);

CREATE UNIQUE INDEX employees_active_name ON employees (name_key) WHERE active = 1;
