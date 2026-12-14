#!/bin/sh
set -eu
umask 077

backup_dir=${BACKUP_DIR:-/backups}

log_result() {
    printf '%s postgres_backup %s %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$1" "$2"
}

backup() (
    if ! mkdir -p "$backup_dir"; then
        log_result failed directory_unavailable
        exit 1
    fi
    stamp=$(date -u '+%Y%m%dT%H%M%SZ')
    if ! partial=$(mktemp "$backup_dir/.crambridge-$stamp.XXXXXX"); then
        log_result failed temporary_file_unavailable
        exit 1
    fi
    trap 'rm -f -- "$partial"' EXIT
    trap 'exit 143' INT TERM
    name=${partial##*/}
    archive="$backup_dir/${name#.}.dump"
    if ! pg_dump --no-password --format=custom --file="$partial"; then
        log_result failed pg_dump
        exit 1
    fi
    if ! pg_restore --list "$partial" >/dev/null; then
        log_result failed pg_restore
        exit 1
    fi
    if ! mv -- "$partial" "$archive"; then
        log_result failed publishing_archive
        exit 1
    fi
    log_result completed "$archive"
)

case "${1:-daily}" in
    once)
        backup
        ;;
    daily)
        trap 'exit 143' INT TERM
        while true; do
            now=$(date -u '+%s')
            # Run every day at 02:00 UTC.
            delay=$((86400 - (now - 7200) % 86400))
            sleep "$delay" &
            wait "$!"
            backup || true
        done
        ;;
    *)
        printf 'Usage: %s [daily|once]\n' "$0" >&2
        exit 2
        ;;
esac
