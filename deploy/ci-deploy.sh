#!/bin/sh
# Entry point for GitHub Actions. The GitHub deploy key is locked to this script in ~/.ssh/authorized_keys:
#   restrict,command="sh /opt/academy/deploy/ci-deploy.sh" ssh-ed25519 AAAA… github-actions-deploy
# so whoever holds that key can do exactly one thing: deploy a commit of main. No shell, no forwarding.
set -eu
SHA="${SSH_ORIGINAL_COMMAND:-}"
case "$SHA" in
  *[!0-9a-f]* | "") echo "Refused: expected a 40-character commit id" >&2; exit 2 ;;
esac
[ "${#SHA}" -eq 40 ] || { echo "Refused: expected a 40-character commit id" >&2; exit 2; }

cd "$(dirname "$0")/.."
git fetch --quiet origin main
# Only commits that are on main can be deployed
git merge-base --is-ancestor "$SHA" origin/main || { echo "Refused: $SHA is not on main" >&2; exit 2; }

exec sh deploy/deploy.sh "$SHA"
