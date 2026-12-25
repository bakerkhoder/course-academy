#!/bin/sh
# Deploys one commit on the server. Called by GitHub Actions (see docs/CI-CD.md), or by hand:
#   sh /opt/academy/deploy/deploy.sh            → latest main
#   sh /opt/academy/deploy/deploy.sh <commit>   → that exact commit
# Steps: backup → update code → rebuild → health check → automatic rollback if the new version is unhealthy.
set -eu
cd "$(dirname "$0")/.."

TARGET="${1:-origin/main}"
PREVIOUS="$(git rev-parse HEAD)"

healthy() {
  for _ in $(seq 1 36); do # up to 3 minutes
    if docker compose exec -T app wget -qO- http://127.0.0.1:5000/api/health >/dev/null 2>&1; then return 0; fi
    sleep 5
  done
  return 1
}

echo "==> Backup before deploying"
docker compose exec -T app node --disable-warning=ExperimentalWarning src/cli/backup.js || echo "(no running app to back up)"

echo "==> Fetching $TARGET"
git fetch --quiet origin main
# The server never has its own code changes (.env files are untracked and stay untouched)
git reset --quiet --hard "$TARGET"
echo "    $(git log -1 --format='%h %s')"

echo "==> Building and restarting"
docker compose up -d --build --remove-orphans

echo "==> Health check"
if healthy; then
  docker image prune -f >/dev/null # free disk space from old builds
  echo "==> Deployed $(git rev-parse --short HEAD) successfully"
  exit 0
fi

echo "!! New version is not healthy. Last app logs:"
docker compose logs --tail 60 app || true
echo "==> Rolling back to $PREVIOUS"
git reset --quiet --hard "$PREVIOUS"
docker compose up -d --build --remove-orphans
healthy && echo "==> Rolled back; the site runs the previous version" || echo "!! Rollback also unhealthy: check the server"
exit 1
