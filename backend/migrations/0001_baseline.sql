-- Baseline: establishes schema version 1. No domain tables yet; later
-- changes add them in new numbered migrations. Migrations run inside a
-- transaction, so only statements valid in a transaction belong here.
SELECT 1;
