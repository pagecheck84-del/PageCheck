# Phase 1 infrastructure and future tables

## Legacy infrastructure

The legacy SQLite infrastructure tables are not application-domain migration tables:

- `cache`, `cache_locks`: replaced by HTTP caching or an optional Redis-compatible cache. No row import.
- `jobs`, `job_batches`, `failed_jobs`: Laravel queue data is runtime state. Replaced in Next.js/Vercel with provider jobs, webhooks, or PostgreSQL-backed events selected in a later phase. No row import.
- `sessions`: use Laravel session migration only if preserving active cutover sessions is required. The baseline PostgreSQL schema preserves the table shape, but sessions should be re-created or invalidated during cutover.
- `password_reset_tokens`: preserved for migration by direct SQLite-to-PostgreSQL transfer, never ordinary JSON export.
- `migrations`: migration bookkeeping only; not imported.

## Future operational tables

The exact legacy migration excludes future tables. `abuse_events`, `rate_limit_windows`, `review_submission_events`, and `proof_assets` are new operational structures and must not be conflated with legacy row counts or inserted during exact legacy data migration.

They may be introduced in anti-fraud/storage implementation phases after the legacy import has passed validation.
