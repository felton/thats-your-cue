#!/bin/sh
# The image's entrypoint: run the release step, then replace this shell with the command (the
# server, by default), so the server gets signals like SIGTERM directly.
set -eu
if [ "${RUN_RELEASE_ON_START:-true}" != "false" ]; then
  sh "$(dirname "$0")/release.sh"
fi
exec "$@"
