# SARINA automated backup

This workflow runs every Saturday at 02:00 UTC and can also be started manually from GitHub Actions. It runs on the repository default branch and does not deploy SARINA or modify Supabase.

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
| `SUPABASE_DB_URL` | PostgreSQL connection URI for the SARINA production database. Use the direct database connection URI from Supabase Project Settings → Database. URL-encode special characters in the password. |
| `DROPBOX_APP_KEY` | Dropbox API app key. |
| `DROPBOX_APP_SECRET` | Dropbox API app secret. |
| `DROPBOX_REFRESH_TOKEN` | OAuth refresh token with offline access for the Dropbox app. |

Do not put secret values in source files, issues, Paper documents, or ChatGPT messages.

## Dropbox app setup

Create a Dropbox API app with **Full Dropbox** access (the existing backup folders are at the Dropbox root). Enable the `files.content.write` scope and generate an OAuth refresh token using offline access. The workflow refreshes short-lived access tokens at runtime. Grant only the required scope.

## First-run verification

1. Add all four repository secrets.
2. Open **Actions → SARINA Automated Backup → Run workflow**.
3. Confirm the job completes and the timestamped files appear in the three Dropbox destinations.
4. Check the manifest, sizes, and SHA-256 values.
5. Perform a restore rehearsal into a separate, non-production database before relying on the backup for disaster recovery.

## Important scope limitation

The PostgreSQL dump includes database objects and rows accessible to the backup database role. It does **not** copy the binary contents of files stored in Supabase Storage buckets. Those objects need a separate Storage export job. Do not treat this workflow as a complete Supabase disaster-recovery package until Storage objects and any required Auth/platform configuration have also been independently exported and restore-tested.

The workflow does not delete old backups. Retention/cleanup should be added only after the restore process and storage usage are reviewed.
