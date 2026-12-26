#!/usr/bin/env python3
"""Build the native garden and its installers.

    python3 pack/pack.py [windows] [linux]

Both by default, into dist/. Needs the pinned Rust, mingw-w64 and makensis for
Windows, and libasound2-dev and dpkg-deb for Linux.
"""
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tarfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
NATIVE = HERE.parent
REPO = NATIVE.parent
DIST = NATIVE / "dist"
NAME = "Modular Garden"
ID = "com.lofisons.modulargarden"
TRIPLE = {"windows": "x86_64-pc-windows-gnu", "linux": "x86_64-unknown-linux-gnu"}
VERSION = re.search(r'^version = "(.+?)"', (NATIVE / "Cargo.toml").read_text(), re.M)[1]


def run(*args: object, cwd: Path = NATIVE) -> str:
    return subprocess.run([str(a) for a in args], cwd=cwd, check=True, stdout=subprocess.PIPE, encoding="utf-8").stdout


def build(system: str) -> Path:
    out = NATIVE / "target"
    args = ["cargo", "build", "--release", "--locked", "-p", "garden-app"]
    if system == "windows":
        args += ["--target", TRIPLE[system]]
        out /= TRIPLE[system]
    subprocess.run(args, cwd=NATIVE, check=True)
    return out / "release" / ("modular-garden" + (".exe" if system == "windows" else ""))


def legal(folder: Path) -> list[Path]:
    names = ("LICENSE", "LICENCE", "NOTICE", "COPYING", "COPYRIGHT", "UNLICENSE")
    return sorted(p for p in folder.iterdir() if p.is_file() and p.name.upper().startswith(names))


def notices(system: str, to: Path) -> None:
    """The licence of everything that is inside travels with it."""
    to.mkdir(parents=True)
    shutil.copy(NATIVE / "app/LICENSE", to / "GPL-3.0.txt")
    shutil.copy(REPO / "LICENSE", to / "Modular Garden MIT.txt")
    shutil.copy(NATIVE / "app/silk-film/LICENSE", to / "Silk.txt")
    shutil.copy(NATIVE / "app/silk/LICENSE-opencode.txt", to / "Silk palettes.txt")
    for f in sorted((NATIVE / "app/assets").glob("*-LICENSE.txt")):
        shutil.copy(f, to / f.name)
    meta = json.loads(run("cargo", "metadata", "--locked", "--format-version", "1", "--filter-platform", TRIPLE[system]))
    # Only what is linked: not the tests' crates.
    tree = run("cargo", "tree", "--locked", "-p", "garden-app", "-e", "normal", "--target", TRIPLE[system], "--prefix", "none", "-f", "{p}")
    linked = {tuple(line.split()[:2]) for line in tree.splitlines() if line}
    rune = next(Path(p["manifest_path"]).parents[2] for p in meta["packages"] if p["name"] == "rune")
    for name in ("LICENSE", "THIRD_PARTY_NOTICES.md"):
        shutil.copy(rune / name, to / f"Rune {name}")
    texts: dict[str, str] = {}
    index, missing = [], []
    for p in meta["packages"]:
        if p["source"] is None or (p["name"], "v" + p["version"]) not in linked:
            continue
        folder = Path(p["manifest_path"]).parent
        found = legal(folder) or ([rune / "LICENSE"] if folder.is_relative_to(rune) else [])
        # Three families keep the text only in their repository.
        keys = [f"{k}-LICENSE.txt" for k in ("Symphonia", "Dasp", "rusty_h264") if p["name"].startswith(k.lower())]
        for f in found:
            text = f.read_text("utf-8", "replace")
            key = hashlib.sha256(text.encode()).hexdigest()[:12]
            texts[key] = text
            keys.append(key)
        if not keys:
            missing.append(p["name"])
        index.append(f'{p["name"]} {p["version"]} · {p["license"]} · {", ".join(keys)} · {p["repository"] or ""}')
    if missing:
        sys.exit("Missing the licence of " + ", ".join(missing))
    body = "\n".join(sorted(index)) + "\n" + "".join(f"\n--- {k} ---\n{v.strip()}\n" for k, v in sorted(texts.items()))
    (to / "Rust.txt").write_text(body, "utf-8")


def windows(exe: Path, out: Path) -> list[Path]:
    data = exe.read_bytes()
    assert data[:2] == b"MZ" and len(data) > 1 << 20
    app = out / "app"
    app.mkdir()
    shutil.copy(exe, app / f"{NAME}.exe")
    notices("windows", app / "Licencias")
    # The uninstaller removes these files by name and nothing else.
    lines = []
    for f in sorted(app.rglob("*"), key=lambda p: (-len(p.parts), p)):
        win = "$INSTDIR\\" + str(f.relative_to(app)).replace("/", "\\")
        lines.append(f'{"RMDir" if f.is_dir() else "Delete"} "{win}"')
    (out / "remove.nsh").write_text("\n".join(lines) + "\n")
    setup = out / f"Modular-Garden-{VERSION}-Setup.exe"
    defs = {"OUT": setup, "APP": app, "ICON": NATIVE / "app/assets/icon.ico", "VERSION": VERSION, "REMOVE": out / "remove.nsh"}
    run("makensis", "-V2", "-WX", "-INPUTCHARSET", "UTF8", *(f"-D{k}={v}" for k, v in defs.items()), HERE / "installer.nsi")
    return [setup]


def needs(exe: Path) -> str:
    """The libc it was linked against, and what it opens while it runs."""
    # A weak version is one it can do without.
    seen = re.findall(r"GLIBC_(\d+)\.(\d+) +Flags: none", run("readelf", "-V", exe))
    a, b = max((int(x), int(y)) for x, y in seen)
    return (f"libc6 (>= {a}.{b}), libgcc-s1, libasound2t64 | libasound2, libvulkan1, libx11-6, libx11-xcb1, "
            "libxcb1, libxkbcommon0, libxkbcommon-x11-0, libwayland-client0, libfontconfig1")


def linux(exe: Path, out: Path) -> list[Path]:
    assert exe.read_bytes()[:4] == b"\x7fELF"
    icon = NATIVE / "app/assets/icon.png"
    root = out / "deb"
    app = root / "opt/modular-garden"
    app.mkdir(parents=True)
    shutil.copy(exe, app / "modular-garden")
    shutil.copy(icon, app / "modular-garden.png")
    notices("linux", app / "licencias")

    def owned(info: tarfile.TarInfo) -> tarfile.TarInfo:
        info.uid = info.gid = 0
        info.uname = info.gname = "root"
        return info

    # Any distribution: unpack, and install.sh puts it in the home folder.
    tar = out / f"Modular-Garden-{VERSION}-linux-x64.tar.gz"
    with tarfile.open(tar, "w:gz") as t:
        t.add(app, "modular-garden", filter=owned)
        t.add(HERE / "install.sh", "modular-garden/install.sh", filter=owned)
    icons = root / "usr/share/icons/hicolor/512x512/apps"
    entries = root / "usr/share/applications"
    for d in (icons, entries, root / "usr/bin", root / "DEBIAN"):
        d.mkdir(parents=True)
    shutil.copy(icon, icons / f"{ID}.png")
    (root / "usr/bin/modular-garden").symlink_to("/opt/modular-garden/modular-garden")
    (entries / f"{ID}.desktop").write_text(f"""[Desktop Entry]
Type=Application
Name={NAME}
Comment=A synthesizer and a garden of music
Comment[es]=Sintetizador y jardín de música
Exec=/opt/modular-garden/modular-garden
Icon={ID}
Categories=AudioVideo;Audio;Music;
StartupWMClass={ID}
Terminal=false
""")
    # Goes up with every package of the same version.
    (root / "DEBIAN/control").write_text(f"""Package: modular-garden
Version: {VERSION}-1
Architecture: amd64
Maintainer: lofisons <noreply@lofisons.com>
Section: sound
Priority: optional
Depends: {needs(exe)}
Recommends: mesa-vulkan-drivers, xdg-desktop-portal
Description: {NAME}
 A synthesizer and a garden of music, by lofisons.
 .
 Sintetizador y jardín de música, de lofisons.
""")
    deb = out / f"Modular-Garden-{VERSION}-amd64.deb"
    run("dpkg-deb", "--root-owner-group", "-Zxz", "-b", root, deb)
    return [tar, deb]


def main() -> None:
    wanted = sys.argv[1:] or ["windows", "linux"]
    for system in wanted:
        if system not in TRIPLE:
            sys.exit("Unknown system: " + system)
    for system in wanted:
        exe = build(system)
        out = DIST / system
        if out.exists():
            shutil.rmtree(out)
        out.mkdir(parents=True)
        for f in {"windows": windows, "linux": linux}[system](exe, out):
            print(f, f"{f.stat().st_size / 1048576:.1f} MB")


if __name__ == "__main__":
    main()
