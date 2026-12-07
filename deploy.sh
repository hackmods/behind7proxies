#!/usr/bin/env bash
# Rebuilds the upload bundle and ships it to CapRover (app "www" on the behind7proxies machine).
set -e
cd "$(dirname "$0")"

tar -cf deploy.tar captain-definition Dockerfile index.html styles.css game.js map.js links.js assets
caprover deploy --caproverName behind7proxies --caproverApp www --tarFile ./deploy.tar
