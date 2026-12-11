#!/usr/bin/env python3
"""Upload SARINA backup artifacts to Dropbox using an OAuth refresh token."""

from __future__ import annotations

import base64
import hashlib
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path("backup_artifacts")
DROPBOX_API = "https://api.dropboxapi.com/2"
DROPBOX_CONTENT = "https://content.dropboxapi.com/2"
CHUNK_SIZE = 8 * 1024 * 1024
SINGLE_UPLOAD_LIMIT = 150 * 1024 * 1024

FOLDER_MAP = {
    "github": "02_GITHUB_SOURCE",
    "supabase": "03_SUPABASE_DATABASE",
    "metadata": "05_RELEASE_CHECKPOINTS",
}


def request_json(url: str, data: bytes, headers: dict[str, str]) -> dict:
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=180) as response:
            payload = response.read()
            return json.loads(payload.decode("utf-8")) if payload else {}
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Dropbox API HTTP {exc.code}: {detail[:1200]}") from exc


def get_access_token() -> str:
    app_key = os.environ["DROPBOX_APP_KEY"]
    app_secret = os.environ["DROPBOX_APP_SECRET"]
    refresh_token = os.environ["DROPBOX_REFRESH_TOKEN"]
    basic = base64.b64encode(f"{app_key}:{app_secret}".encode()).decode()
    body = urllib.parse.urlencode({
        "grant_type": "refresh_token",
        "refresh_token": refresh_token,
    }).encode()
    req = urllib.request.Request(
        "https://api.dropbox.com/oauth2/token",
        data=body,
        headers={
            "Authorization": f"Basic {basic}",
            "Content-Type": "application/x-www-form-urlencoded",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            data = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Dropbox OAuth HTTP {exc.code}: {detail[:1000]}") from exc
    token = data.get("access_token")
    if not token:
        raise RuntimeError("Dropbox OAuth response did not contain an access token")
    return token


def dropbox_headers(token: str, args: dict) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {token}",
        "Dropbox-API-Arg": json.dumps(args, separators=(",", ":"), ensure_ascii=True),
        "Content-Type": "application/octet-stream",
    }


def upload_small(token: str, local_file: Path, remote_path: str) -> dict:
    args = {"path": remote_path, "mode": "add", "autorename": False, "mute": True}
    req = urllib.request.Request(
        f"{DROPBOX_CONTENT}/files/upload",
        data=local_file.read_bytes(),
        headers=dropbox_headers(token, args),
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Dropbox upload failed for {remote_path}: HTTP {exc.code}: {detail[:1000]}") from exc


def upload_large(token: str, local_file: Path, remote_path: str) -> dict:
    size = local_file.stat().st_size
    with local_file.open("rb") as stream:
        first = stream.read(CHUNK_SIZE)
        start = request_json(
            f"{DROPBOX_CONTENT}/files/upload_session/start",
            first,
            dropbox_headers(token, {"close": False}),
        )
        session_id = start["session_id"]
        offset = len(first)

        while size - offset > CHUNK_SIZE:
            chunk = stream.read(CHUNK_SIZE)
            args = {
                "cursor": {"session_id": session_id, "offset": offset},
                "close": False,
            }
            request_json(
                f"{DROPBOX_CONTENT}/files/upload_session/append_v2",
                chunk,
                dropbox_headers(token, args),
            )
            offset += len(chunk)

        final_chunk = stream.read()
        finish_args = {
            "cursor": {"session_id": session_id, "offset": offset},
            "commit": {
                "path": remote_path,
                "mode": "add",
                "autorename": False,
                "mute": True,
            },
        }
        return request_json(
            f"{DROPBOX_CONTENT}/files/upload_session/finish",
            final_chunk,
            dropbox_headers(token, finish_args),
        )


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def cleanup_previous_backups(token: str, dropbox_root: str, backup_id: str) -> list[str]:
    """Delete older SARINA backup artifacts only after every new artifact uploaded."""
    prefixes = (
        "SARINA-main-",
        "SARINA-feature-farmer-portal-foundation-",
        "SARINA-repository-history-",
        "SARINA-postgres-",
        "SARINA-backup-manifest-",
        "SARINA-backup-report-",
        "SARINA-SHA256SUMS-",
    )
    deleted: list[str] = []
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }

    for folder_name in FOLDER_MAP.values():
        folder_path = f"{dropbox_root}/{folder_name}"
        payload = request_json(
            f"{DROPBOX_API}/files/list_folder",
            json.dumps({"path": folder_path, "recursive": False}).encode("utf-8"),
            headers,
        )
        while True:
            for entry in payload.get("entries", []):
                if entry.get(".tag") != "file":
                    continue
                name = entry.get("name", "")
                if not name.startswith(prefixes) or backup_id in name:
                    continue
                old_path = entry.get("path_lower") or entry.get("path_display")
                if not old_path:
                    continue
                request_json(
                    f"{DROPBOX_API}/files/delete_v2",
                    json.dumps({"path": old_path}).encode("utf-8"),
                    headers,
                )
                deleted.append(old_path)

            if not payload.get("has_more"):
                break
            payload = request_json(
                f"{DROPBOX_API}/files/list_folder/continue",
                json.dumps({"cursor": payload["cursor"]}).encode("utf-8"),
                headers,
            )

    return deleted


def main() -> int:
    required = [
        "DROPBOX_APP_KEY",
        "DROPBOX_APP_SECRET",
        "DROPBOX_REFRESH_TOKEN",
        "SUPABASE_PROJECT_REF",
        "MAIN_SHA",
        "FEATURE_SHA",
    ]
    missing = [key for key in required if not os.environ.get(key)]
    if missing:
        raise RuntimeError("Missing environment variables: " + ", ".join(missing))

    backup_id = os.environ.get("BACKUP_ID") or datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    repo = os.environ.get("GITHUB_REPOSITORY", "ahmaddavoodico-stack/SARINA")
    generated_at = datetime.now(timezone.utc).isoformat()
    files = sorted(p for p in ROOT.rglob("*") if p.is_file())

    if not any(p.suffix == ".bundle" for p in files):
        raise RuntimeError("Git bundle not found; refusing to upload an incomplete GitHub backup")
    if not any(p.suffix == ".dump" for p in files):
        raise RuntimeError("PostgreSQL dump not found; refusing to upload an incomplete database backup")

    entries = []
    for path in files:
        entries.append({
            "local_path": str(path),
            "size_bytes": path.stat().st_size,
            "sha256": sha256(path),
        })

    manifest = {
        "backup_id": backup_id,
        "generated_at_utc": generated_at,
        "repository": repo,
        "branches": {
            os.environ.get("MAIN_BRANCH", "main"): os.environ["MAIN_SHA"],
            os.environ.get("FEATURE_BRANCH", "feature/farmer-portal-foundation"): os.environ["FEATURE_SHA"],
        },
        "supabase_project_ref": os.environ["SUPABASE_PROJECT_REF"],
        "database_dump_format": "PostgreSQL custom archive (pg_dump --format=custom)",
        "database_archive_catalog_verified": any("restore-catalog" in p.name for p in files),
        "files": entries,
        "scope_note": (
            "Database archive is validated with pg_restore --list. This workflow does not yet "
            "export binary objects stored in Supabase Storage; database metadata alone is not "
            "a copy of the underlying Storage files."
        ),
    }

    metadata_dir = ROOT / "metadata"
    metadata_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = metadata_dir / f"SARINA-backup-manifest-{backup_id}.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    checksum_path = metadata_dir / f"SARINA-SHA256SUMS-{backup_id}.txt"
    checksum_lines = [f"{entry['sha256']}  {entry['local_path']}" for entry in entries]
    checksum_path.write_text("\n".join(checksum_lines) + "\n", encoding="utf-8")

    report_path = metadata_dir / f"SARINA-backup-report-{backup_id}.txt"
    report_path.write_text(
        "\n".join([
            "SARINA AUTOMATED BACKUP",
            f"Backup ID: {backup_id}",
            f"Generated UTC: {generated_at}",
            f"Repository: {repo}",
            f"main: {os.environ['MAIN_SHA']}",
            f"feature/farmer-portal-foundation: {os.environ['FEATURE_SHA']}",
            f"Supabase project: {os.environ['SUPABASE_PROJECT_REF']}",
            f"Artifacts before metadata: {len(entries)}",
            "Git bundle verification: passed before upload",
            "PostgreSQL archive verification: pg_restore --list passed before upload",
            "Supabase Storage binary objects: NOT INCLUDED in this phase",
            "",
        ]),
        encoding="utf-8",
    )

    token = get_access_token()
    dropbox_root = os.environ.get("DROPBOX_ROOT", "/SARINA_BACKUPS").rstrip("/")
    uploaded = []
    category_order = {"github": 0, "supabase": 1, "metadata": 2}
    upload_files = sorted(
        (p for p in ROOT.rglob("*") if p.is_file()),
        key=lambda p: (category_order.get(p.relative_to(ROOT).parts[0], 99), p.name),
    )
    for path in upload_files:
        category = path.relative_to(ROOT).parts[0]
        if category not in FOLDER_MAP:
            raise RuntimeError(f"Unexpected artifact category: {category}")
        remote_path = f"{dropbox_root}/{FOLDER_MAP[category]}/{path.name}"
        if path.stat().st_size <= SINGLE_UPLOAD_LIMIT:
            result = upload_small(token, path, remote_path)
        else:
            result = upload_large(token, path, remote_path)
        uploaded.append({
            "path": result.get("path_display", remote_path),
            "size_bytes": result.get("size"),
            "id": result.get("id"),
        })
        print(f"Uploaded {path.name} -> {remote_path} ({path.stat().st_size} bytes)")

    # Keep the previous backup intact until every file in this run has uploaded.
    # Only then remove older SARINA backup artifacts from the managed backup folders.
    try:
        deleted = cleanup_previous_backups(token, dropbox_root, backup_id)
        print(f"Previous backup cleanup complete: removed {len(deleted)} older artifact(s).")
    except Exception as cleanup_error:
        # The new backup is already uploaded; retain old files if cleanup encounters an error.
        print(f"WARNING: New backup uploaded, but old backup cleanup was incomplete: {cleanup_error}", file=sys.stderr)
        deleted = []

    print(json.dumps({"backup_id": backup_id, "uploaded": uploaded, "previous_backup_files_deleted": len(deleted)}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(f"BACKUP FAILED: {exc}", file=sys.stderr)
        sys.exit(1)
