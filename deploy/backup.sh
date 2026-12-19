#!/bin/sh
# Daily database backup. Add to the server's crontab:
#   15 3 * * * /opt/academy/deploy/backup.sh >> /var/log/academy-backup.log 2>&1
# Optional off-site copy: install rclone, configure a remote named "offsite" (e.g. Cloudflare R2 or Backblaze B2 free tier).
set -e
cd "$(dirname "$0")/.."
docker compose exec -T app node --disable-warning=ExperimentalWarning src/cli/backup.js
if command -v rclone >/dev/null 2>&1 && rclone listremotes | grep -q '^offsite:'; then
  docker compose cp app:/data/backups ./backups-tmp
  rclone copy ./backups-tmp offsite:academy-backups --max-age 48h
  rm -rf ./backups-tmp
fi
