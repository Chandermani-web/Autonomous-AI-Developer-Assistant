#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
[ -d node_modules ] || npm install
[ -d frontend/node_modules ] || npm --prefix frontend install
npm run dev
