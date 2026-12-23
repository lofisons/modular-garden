#!/bin/sh
# Installs Modular Garden for this person only, without root.
#   ./install.sh            install or update
#   ./install.sh --remove   take it out. The gardens stay in ~/.local/share/modular-garden
set -eu
data="${XDG_DATA_HOME:-$HOME/.local/share}"
target="$data/modular-garden-app"
entry="$data/applications/com.lofisons.modulargarden.desktop"
link="$HOME/.local/bin/modular-garden"
here="$(cd "$(dirname "$0")" && pwd)"

if [ "${1:-}" = "--remove" ]; then
  rm -rf "$target"
  rm -f "$entry" "$link"
  echo "Modular Garden se quitó. Tus jardines siguen en su sitio."
  exit 0
fi
if [ "$here" = "$target" ]; then
  echo "Ya está instalado aquí. Ejecuta el install.sh de la carpeta nueva." >&2
  exit 1
fi
rm -f "$data/applications/modular-garden.desktop" # from the first edition
mkdir -p "$data/applications" "$HOME/.local/bin"
rm -rf "$target.new"
cp -R "$here" "$target.new"
rm -rf "$target"
mv "$target.new" "$target"
ln -sf "$target/modular-garden" "$link"
cat > "$entry" <<END
[Desktop Entry]
Type=Application
Name=Modular Garden
Comment=Sintetizador y jardín de música
Exec="$target/modular-garden"
Icon=$target/modular-garden.png
Categories=AudioVideo;Audio;Music;
StartupWMClass=com.lofisons.modulargarden
Terminal=false
END
echo "Listo. Abre Modular Garden desde tu menú o con: $link"
