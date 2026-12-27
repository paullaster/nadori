#!/usr/bin/env bash
# Back up one campaign installation: logical PostgreSQL dump with integrity check.
# Run from cron/systemd as the deploy user:
#   scripts/backup-instance.sh /opt/mathare-north
# Env:
#   BACKUP_DIR        local backup folder (default: $DEPLOY_PATH/backups)
#   BACKUP_KEEP_DAYS  retention in days   (default: 14)
#   BACKUP_REMOTE     optional rsync target (e.g. user@backup-host:/srv/backups/mathare-north/)
set -Eeuo pipefail
umask 077

DEPLOY_PATH="${1:?Usage: $0 <deploy-path>}"
cd "$DEPLOY_PATH"
test -s .env.deploy || { echo "No .env.deploy in $DEPLOY_PATH" >&2; exit 1; }

env_deploy() { sed -n "s/^$1=//p" .env.deploy | tail -n 1; }

BACKUP_DIR="${BACKUP_DIR:-$DEPLOY_PATH/backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
project=$(env_deploy COMPOSE_PROJECT_NAME)
pg_db=$(env_deploy POSTGRES_DB)
pg_user=$(env_deploy POSTGRES_USER)
pg_db="${pg_db:-mathare_north}"
pg_user="${pg_user:-mathare_north}"

compose() { docker compose --env-file .env.deploy -f compose.production.yaml "$@"; }

install -d -m 700 "$BACKUP_DIR"
db_file="$BACKUP_DIR/${project}-db-${stamp}.sql.gz"
compose exec -T db pg_dump -U "$pg_user" -d "$pg_db" --no-owner | gzip > "$db_file.partial"
gzip -t "$db_file.partial"
mv "$db_file.partial" "$db_file"

find "$BACKUP_DIR" -maxdepth 1 -type f -name "${project}-db-*.sql.gz" -mtime "+${KEEP_DAYS}" -delete

if [[ -n "${BACKUP_REMOTE:-}" ]]; then
  rsync -a --chmod=F600 "$db_file" "$BACKUP_REMOTE"
else
  echo "WARNING: BACKUP_REMOTE not set; backups exist only on this host." >&2
fi

echo "Backup complete: $db_file"
