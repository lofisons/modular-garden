#!/bin/sh
set -eu
pnpm build
pnpm build:web
pnpm build:desktop
node tools/package.mjs
