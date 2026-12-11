# SARINA one-time backup

This workflow is intentionally manual-only. It does not run hourly, daily, weekly, or on every push. It is started once by an authorized person from GitHub Actions to create the requested backup. It runs on the repository default branch and does not deploy SARINA or modify Supabase.

## What it backs up

- A ZIP snapshot of `main`.
- A ZIP snapshot of `feature/farmer-portal-foundation`.
- A Git bundle containing the full reachable history for both branches.
- A PostgreSQL custom-format dump made with PostgreSQL 17 tools, followed by `pg_restore --list` validation.
- A manifest and SHA-256 checksums for the generated files.

Dropbox destinations are the existing folders under `/SARINA_BACKUPS`:
- `02_GITHUB_SOURCE`
- `03_SUPABASE_DATABASE`
- `05_RELEASE_CHECKPOINTS`

## Required GitHub Actions secrets

Add these under **GitHub → SARINA → Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Purpose |
|---|---|
| `SUPABASE_DB_URL` | PostgreSQL connection URI for the SARINA production database. Use **Supavisor Session pooler** (port `5432`) from the Supabase Dashboard → **Connect** → **Session pooler**. GitHub-hosted runners are IPv4-only, while Supabase direct connections are IPv6 by default; do not use the Direct connection URI here unless IPv4 access is explicitly enabled. URL-encode special characters in the database password. |
| `DROPBOX_APP_KEY` | Dropbox API app key. |
| `DROPBOX_APP_SECRET` | Dropbox API app secret. |
| `DROPBOX_REFRESH_TOKEN` | OAuth refresh token with offline access for the Dropbox app. |

Do not put secret values in source files, issues, Paper documents, or ChatGPT messages.

## Dropbox app setup

Create a Dropbox API app with **Full Dropbox** access (the existing backup folders are at the Dropbox root). Enable the `files.content.write` scope and generate an OAuth refresh token using offline access. The workflow refreshes short-lived access tokens at runtime. Grant only the required scope.

## One-time backup procedure

1. Add the required repository secrets only after the backup route and Dropbox authorization are ready.
2. Open **Actions → SARINA Automated Backup → Run workflow** and start exactly one run.
3. Confirm the job completes and the timestamped files appear in the three Dropbox destinations.
4. Check the manifest, sizes, and SHA-256 values; verify that the database dump catalog can be read by `pg_restore --list`.
5. Do not configure a recurring schedule. After the one-time backup is verified, keep the workflow dormant or remove it if no longer needed.
6. A restore rehearsal into a separate, non-production database is the final integrity check before treating the backup as recoverable.

## Important scope limitation

The PostgreSQL dump includes database objects and rows accessible to the backup database role. It does **not** copy the binary contents of files stored in Supabase Storage buckets. Those objects need a separate Storage export job. Do not treat this workflow as a complete Supabase disaster-recovery package until Storage objects and any required Auth/platform configuration have also been independently exported and restore-tested.

The workflow does not delete old backups. Retention/cleanup should be added only after the restore process and storage usage are reviewed.
