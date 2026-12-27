#!/bin/sh
# The release step: run it once per deploy, before the new version takes traffic.
# The image's entrypoint runs it at start unless RUN_RELEASE_ON_START=false. A platform with its
# own release phase can call it there instead: sh scripts/release.sh
set -eu
cd "$(dirname "$0")/.."
python manage.py migrate --noinput
python manage.py collectstatic --noinput
