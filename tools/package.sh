#!/bin/sh
set -eu
pnpm build
cp LICENSE dist/
(
  for file in node_modules/react/LICENSE node_modules/react-dom/LICENSE node_modules/@fontsource*/*/LICENSE node_modules/@ui-sdk/*/LICENSE src/styles/fonts/LICENSE-geist.txt; do
    echo "$file"
    cat "$file"
    echo
  done
) > dist/NOTICES.txt
zip -j Modular-Garden.zip dist/Modular-Garden.html dist/LICENSE dist/NOTICES.txt
