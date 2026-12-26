#!/bin/sh
# Installs Modular Garden for this person only, without root.
#   ./install.sh            install or update
#   ./install.sh --remove   take it out. The gardens stay in ~/.local/share/modular-garden
set -eu
data="${XDG_DATA_HOME:-$HOME/.local/share}"
target="$data/modular-garden-app"
entry="$data/applications/com.lofisons.modulargarden.desktop"
link="$HOME/.local/bin/modular-garden"
say() { # Spanish for whoever has the system in Spanish
  case "${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}" in es*) echo "$1" ;; *) echo "$2" ;; esac
}
here="$(cd "$(dirname "$0")" && pwd)"

if [ "${1:-}" = "--remove" ]; then
  rm -rf "$target"
  rm -f "$entry" "$link"
  say "Modular Garden se quitó. Tus jardines siguen en su sitio." "Modular Garden was removed. Your gardens are still in their place."
  exit 0
fi
if [ "$here" = "$target" ]; then
  say "Ya está instalado aquí. Ejecuta el install.sh de la carpeta nueva." "It is already installed here. Run the install.sh of the new folder." >&2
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
Comment=A synthesizer and a garden of music
Comment[es]=Sintetizador y jardín de música
Exec="$target/modular-garden"
Icon=$target/modular-garden.png
Categories=AudioVideo;Audio;Music;
StartupWMClass=com.lofisons.modulargarden
Terminal=false
END
say "Listo. Abre Modular Garden desde tu menú o con: $link" "Done. Open Modular Garden from your menu or with: $link"
