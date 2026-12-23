// npm ci && node build.mjs [windows] [linux] · the installers, both by default.
import { downloadArtifact } from "@electron/get";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import * as ResEdit from "resedit";
const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const name = "Modular Garden";
const { version } = JSON.parse(readFileSync(at("../../package.json"), "utf8"));
const { devDependencies } = JSON.parse(
  readFileSync(at("package.json"), "utf8"),
);
const wanted = process.argv.slice(2);
const targets = { windows, linux };
for (const t of wanted) if (!targets[t]) throw Error("Unknown system: " + t);
await import("../build.mjs");
for (const t of wanted.length ? wanted : Object.keys(targets)) {
  const out = at("../dist/" + t);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const file of await targets[t](out))
    console.log(file, Math.round(statSync(file).size / 1048576) + " MB");
}

/** Electron with the garden inside. */
async function unpack(platform, dir) {
  const inside = join(dir, "resources/app");
  mkdirSync(dir, { recursive: true });
  // @electron/get checks the published SHA-256 before handing the file over.
  const zip = await downloadArtifact({
    version: devDependencies.electron,
    platform,
    arch: "x64",
    artifactName: "electron",
  });
  execFileSync("unzip", ["-q", zip, "-d", dir]);
  rmSync(join(dir, "resources/default_app.asar"), { force: true });
  mkdirSync(inside, { recursive: true });
  cpSync(at("../dist/app"), join(inside, "app"), { recursive: true });
  cpSync(at("../dist/door"), join(inside, "door"), { recursive: true });
  cpSync(at("main.js"), join(inside, "main.js"));
  cpSync(at("../../tools/web/garden-512.png"), join(inside, "garden.png"));
  // The licences of what is inside travel with it.
  cpSync(at("../../LICENSE"), join(inside, "LICENSE.txt"));
  const { writeNotices } = await import("../../tools/notices.mjs");
  writeNotices(inside + "/", true);
  writeFileSync(
    join(inside, "package.json"),
    JSON.stringify({
      name: "modular-garden",
      productName: name,
      version,
      type: "module",
      main: "main.js",
      desktopName: "modular-garden.desktop",
    }),
  );
}

async function linux(out) {
  const root = join(out, "deb");
  const dir = join(root, "opt/modular-garden");
  await unpack("linux", dir);
  renameSync(join(dir, "electron"), join(dir, "modular-garden"));
  const entry = (exec, icon) =>
    `[Desktop Entry]
Type=Application
Name=${name}
Comment=Sintetizador y jardín de música
Exec=${exec}
Icon=${icon}
Categories=AudioVideo;Audio;Music;
StartupWMClass=modular-garden
Terminal=false
`;
  // Any distribution: unpack, and install.sh puts it in the home folder.
  cpSync(at("install.sh"), join(dir, "install.sh"));
  const tar = join(out, `Modular-Garden-${version}-linux-x64.tar.gz`);
  execFileSync("chmod", ["755", join(dir, "install.sh")]);
  execFileSync("tar", [
    "--owner=0",
    "--group=0",
    "-czf",
    tar,
    "-C",
    join(root, "opt"),
    "modular-garden",
  ]);
  rmSync(join(dir, "install.sh"));
  // Debian and Ubuntu. The sandbox helper needs its bit where namespaces are closed.
  execFileSync("chmod", ["4755", join(dir, "chrome-sandbox")]);
  for (const path of ["DEBIAN", "usr/bin", "usr/share/applications"])
    mkdirSync(join(root, path), { recursive: true });
  const icons = join(root, "usr/share/icons/hicolor/512x512/apps");
  mkdirSync(icons, { recursive: true });
  cpSync(
    at("../../tools/web/garden-512.png"),
    join(icons, "modular-garden.png"),
  );
  symlinkSync(
    "/opt/modular-garden/modular-garden",
    join(root, "usr/bin/modular-garden"),
  );
  writeFileSync(
    join(root, "usr/share/applications/modular-garden.desktop"),
    entry("/opt/modular-garden/modular-garden", "modular-garden"),
  );
  writeFileSync(
    join(root, "DEBIAN/control"),
    `Package: modular-garden
Version: ${version}
Architecture: amd64
Maintainer: lofisons <noreply@lofisons.com>
Section: sound
Priority: optional
Depends: libgtk-3-0t64 | libgtk-3-0, libnss3, libasound2t64 | libasound2, libgbm1, libxss1, libxtst6, libatspi2.0-0t64 | libatspi2.0-0, libsecret-1-0, libnotify4, xdg-utils
Description: ${name}
 Sintetizador y jardín de música de lofisons.
`,
  );
  const deb = join(out, `Modular-Garden-${version}-amd64.deb`);
  execFileSync("dpkg-deb", ["--root-owner-group", "-Zxz", "-b", root, deb]);
  return [tar, deb];
}

async function windows(out) {
  const dir = join(out, "app");
  await unpack("win32", dir);
  // The icon and the name of the program, without Windows.
  const ico = join(out, "garden.ico");
  execFileSync("convert", [
    at("../../tools/web/garden-512.png"),
    "-define",
    "icon:auto-resize=256,128,64,48,32,16",
    ico,
  ]);
  const exe = ResEdit.NtExecutable.from(
    readFileSync(join(dir, "electron.exe")),
  );
  const res = ResEdit.NtExecutableResource.from(exe);
  const group = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries)[0];
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    group.id,
    group.lang,
    ResEdit.Data.IconFile.from(readFileSync(ico)).icons.map((i) => i.data),
  );
  const info = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  const lang = info.getAllLanguagesForStringValues()[0];
  info.setFileVersion(version + ".0");
  info.setProductVersion(version + ".0");
  info.setStringValues(lang, {
    ProductName: name,
    FileDescription: name,
    CompanyName: "lofisons",
    InternalName: name,
    OriginalFilename: name + ".exe",
    LegalCopyright: "lofisons",
  });
  info.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  writeFileSync(join(dir, "electron.exe"), Buffer.from(exe.generate()));
  renameSync(join(dir, "electron.exe"), join(dir, name + ".exe"));

  // The uninstaller removes these files by name and nothing else.
  const lines = [];
  const walk = (path) => {
    for (const f of readdirSync(path)) {
      const full = join(path, f);
      const win = "$INSTDIR\\" + relative(dir, full).replaceAll("/", "\\");
      if (statSync(full).isDirectory()) {
        walk(full);
        lines.push(`RMDir "${win}"`);
      } else lines.push(`Delete "${win}"`);
    }
  };
  walk(dir);
  writeFileSync(join(out, "remove.nsh"), lines.join("\n") + "\n");
  const setup = join(out, `Modular-Garden-${version}-Setup.exe`);
  execFileSync(
    "makensis",
    [
      "-V2",
      "-WX",
      "-INPUTCHARSET",
      "UTF8",
      `-DOUT=${setup}`,
      `-DAPP=${dir}`,
      `-DICON=${ico}`,
      `-DVERSION=${version}`,
      `-DREMOVE=${join(out, "remove.nsh")}`,
      at("installer.nsi"),
    ],
    { stdio: "inherit" },
  );
  return [setup];
}
