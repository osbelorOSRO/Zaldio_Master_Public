#!/bin/sh
set -e

exec node --import ./dist/src/tracing.js ./dist/src/main.js
