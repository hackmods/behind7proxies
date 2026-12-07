#!/usr/bin/env bash
# Rebuilds the upload bundle and ships it to CapRover (app "www" on the captain-01 machine; MACHINE=name overrides).
set -e
cd "$(dirname "$0")"

tar -cf deploy.tar captain-definition Dockerfile nginx.conf index.html styles.css game.js map.js links.js assets
caprover deploy --caproverName "${MACHINE:-captain-01}" --caproverApp www --tarFile ./deploy.tar
