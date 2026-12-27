#!/usr/bin/env bash
# Nightly encrypted backup of attendance (database and photos), run on the VPS beside the icon-services backup.
# Uses the same certificate, so the same offline private key opens it. See README, "Host on the VPS".
set -euo pipefail
umask 077
BACKUP_DIR="${BACKUP_DIR:-/root/apps/backups}"
BACKUP_CERT="${BACKUP_CERT:-/root/apps/secrets/backup-recipient.pem}"
PG_CONTAINER="${PG_CONTAINER:-icon-postgres-1}"
PHOTO_VOLUME="${PHOTO_VOLUME:-attendance_photos}"
RETENTION_DAYS="${RETENTION_DAYS:-35}"

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
docker volume inspect "$PHOTO_VOLUME" >/dev/null # docker run would silently create a missing one
encrypt() { # stdin -> encrypted file; the plain data never touches the disk
  openssl cms -encrypt -binary -stream -aes-256-gcm -outform DER -out "$1.partial" "$BACKUP_CERT"
  mv "$1.partial" "$1"
  echo "backup: wrote $(basename "$1")"
}
docker exec "$PG_CONTAINER" pg_dump -U icon --format=custom --no-owner icon_attendance | encrypt "$BACKUP_DIR/attendance-$stamp.dump.cms"
docker run --rm -v "$PHOTO_VOLUME:/data:ro" alpine:3.22 tar -C /data -cf - . | encrypt "$BACKUP_DIR/attendance-photos-$stamp.tar.cms"
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'attendance-*.cms' -mtime "+$RETENTION_DAYS" -delete
