-- Key-value settings. Later changes add keys without a migration each; the
-- known keys and their defaults live in backend/src/settings.rs.
CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
