#!/bin/sh
set -e
# On Railway the attached volume's path wins (the app does the same), so a wrong DATA_DIR can't matter.
DIR="${RAILWAY_VOLUME_MOUNT_PATH:-${DATA_DIR:-/data}}"
mkdir -p "$DIR"
if [ "$(id -u)" = "0" ]; then
  # Volumes are mounted root-owned; hand them to the unprivileged app user, then drop privileges.
  chown -R node:node "$DIR"
  exec gosu node "$@"
fi
exec "$@"
