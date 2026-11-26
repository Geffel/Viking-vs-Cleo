# Fighter playtime: schema 4 to 5

This is a forward-compatible data upgrade for existing SQLite installations.
The snapshot format remains version 4; the SQLite schema version becomes 5.
Startup adds `fighter_play_ms_json` and atomically copies Cleo, Viking and Kaida
playtime into it. Existing columns remain and continue receiving those three
fighters' values for compatibility. Accounts, profile IDs, sessions, kills,
achievements, total playtime and other statistics are not reset.

New fighters are stored as JSON entries and need no database schema changes.
Older read-only backups can still be inspected, backed up and restored using
the existing tools. Migration runs once; reopening must not overwrite JSON
history with the legacy columns.

## Production procedure

1. Keep the current release available for rollback. With the current production
   tools, run `npm run profiles:backup` and keep the backup and manifest safe.
   See [SQLite operations](../../Design-documents/profile-sqlite-operations.md)
   for custom data paths and restore instructions.
2. Schedule a short maintenance window. Stop the server gracefully so queued
   profile updates flush. Take a final verified backup before updating.
3. Deploy the release and start one server instance. Startup automatically
   upgrades the existing database; do not run the legacy JSON import.
4. Run `npm run profiles:verify`. Check login, existing profile totals,
   Diora's favorite/playtime after a match and restart, and Team Battle results.

## Rollback and historical limits

For a full rollback, stop the new server, preserve its database and sidecars,
restore the pre-upgrade verified backup, then start the old release. Restoring
that backup loses changes made after it; retain the newer database for recovery.
Do not alternate old and new writers against the upgraded database: old code
cannot maintain JSON fighter history, so its updates may diverge from it.
Keeping legacy columns is not a guarantee of lossless downgrade.

Previously discarded Diora playtime and previously misattributed wins/losses
cannot be reconstructed from aggregate counters. Total recorded playtime and
other existing totals are preserved; result attribution is corrected for
future rounds. This change does not add healing/absorption statistic counters.
