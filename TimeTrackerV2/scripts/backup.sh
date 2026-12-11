#!/usr/bin/env bash
# Run locally as the Docker Desktop user, or with sudo on Ubuntu.
# Usage: backup.sh /absolute/backup/directory
set -Eeuo pipefail
umask 077

app_dir=$(cd "$(dirname "$0")/.." && pwd -P)
compose_file=${COMPOSE_FILE:-$app_dir/compose.production.yml}
backup_root=${1:-/srv/timetracker/backups/test}
case "$backup_root" in /*) ;; *) echo 'Backup directory must be absolute.' >&2; exit 1 ;; esac
command -v docker >/dev/null
command -v tar >/dev/null
if command -v sha256sum >/dev/null; then
    checksum=(sha256sum)
else
    command -v shasum >/dev/null
    checksum=(shasum -a 256)
fi
compose=(docker compose -f "$compose_file")
container=$("${compose[@]}" ps --all -q node)
if [[ -z "$container" || "$container" == *$'\n'* ]]; then
    echo 'Expected exactly one existing node service container.' >&2
    exit 1
fi
data_dir=$(docker inspect --format '{{range .Mounts}}{{if and (eq .Destination "/data") (eq .Type "bind")}}{{.Source}}{{end}}{{end}}' "$container")
if [[ -z "$data_dir" ]]; then
    echo 'Node must have the dedicated /data bind mount.' >&2
    exit 1
fi
data_dir=$(cd "$data_dir" && pwd -P)
mkdir -p "$backup_root"
backup_root=$(cd "$backup_root" && pwd -P)
case "$backup_root/" in "$data_dir/"*) echo 'Backups must be outside the data directory.' >&2; exit 1 ;; esac
for database in main.db Audit_Log.db; do
    [[ -f "$data_dir/$database" ]] || { echo "Missing database: $database" >&2; exit 1; }
done

lock_dir=$backup_root/.backup.lock
if ! mkdir "$lock_dir" 2>/dev/null; then
    echo 'Backup lock exists; verify another backup is not running before removing a stale lock.' >&2
    exit 1
fi
restart_needed=0
finish() {
    result=$?
    trap - EXIT
    if [[ "$restart_needed" == 1 ]]; then
        if ! "${compose[@]}" start node; then
            echo 'Backup finished/failed, but Node could not be restarted. Operator action required.' >&2
            result=1
        fi
    fi
    rmdir "$lock_dir" || result=1
    exit "$result"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [[ $(docker inspect --format '{{.State.Running}}' "$container") == true ]]; then
    restart_needed=1
    "${compose[@]}" stop -t 30 node
fi
if [[ $(docker inspect --format '{{.State.Running}}' "$container") == true ]]; then
    echo 'Node is still running; refusing an inconsistent live-file copy.' >&2
    exit 1
fi

# All application writers live in Node. Never run external DB writers during backup.
# Copy the entire dedicated directory so SQLite sidecar files are retained too.
work_dir=$(mktemp -d "$backup_root/.partial-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX")
tar -C "$data_dir" -cf "$work_dir/data.tar" .
image_id=$(docker inspect --format '{{.Image}}' "$container")
source_base=$(git -C "$app_dir" rev-parse HEAD 2>/dev/null || printf 'unknown')
{
    printf 'captured_utc=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    printf 'source_base=%s\n' "$source_base"
    printf 'image_id=%s\n' "$image_id"
    printf 'method=stopped-node-directory-copy\n'
} > "$work_dir/manifest.txt"
(cd "$work_dir" && "${checksum[@]}" data.tar > SHA256SUMS)
if [[ "$restart_needed" == 1 ]]; then
    "${compose[@]}" start node
    restart_needed=0
fi
final_dir=$backup_root/backup-${work_dir##*/.partial-}
[[ ! -e "$final_dir" ]] || { echo 'Backup destination already exists.' >&2; exit 1; }
mv "$work_dir" "$final_dir"
printf 'Backup complete: %s\n' "$final_dir"
# On failure, .partial-* remains for diagnosis; no data or backup purge is performed.
