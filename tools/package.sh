#!/bin/sh
set -eu
pnpm build
pnpm build:web
node tools/package.mjs
