// SPDX-License-Identifier: GPL-3.0-only
//! The name and the icon Windows shows for the program.
use std::{env, fs, path::PathBuf, process::Command};

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=assets/icon.ico");
    println!("cargo:rerun-if-env-changed=WINDRES");
    if env::var("CARGO_CFG_TARGET_OS").unwrap() != "windows" {
        return;
    }
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    fs::copy("assets/icon.ico", out.join("icon.ico")).unwrap();
    let v = env::var("CARGO_PKG_VERSION").unwrap();
    let numbers = v.replace('.', ",");
    let text = format!(
        r#"1 ICON "icon.ico"
1 VERSIONINFO
FILEVERSION {numbers},0
PRODUCTVERSION {numbers},0
FILETYPE 1
BEGIN
  BLOCK "StringFileInfo"
  BEGIN
    BLOCK "040904B0"
    BEGIN
      VALUE "CompanyName", "lofisons"
      VALUE "FileDescription", "Modular Garden"
      VALUE "ProductName", "Modular Garden"
      VALUE "ProductVersion", "{v}"
      VALUE "FileVersion", "{v}"
      VALUE "OriginalFilename", "Modular Garden.exe"
      VALUE "LegalCopyright", "lofisons"
    END
  END
  BLOCK "VarFileInfo"
  BEGIN
    VALUE "Translation", 0x409, 1200
  END
END
"#
    );
    fs::write(out.join("app.rc"), text).unwrap();
    let native = env::var("HOST") == env::var("TARGET");
    let tool = env::var("WINDRES").unwrap_or(if native { "windres" } else { "x86_64-w64-mingw32-windres" }.into());
    let status = Command::new(tool).args(["-i", "app.rc", "-O", "coff", "-o", "app.o"]).current_dir(&out).status();
    assert!(status.expect("Instala windres").success(), "Windows resources failed");
    println!("cargo:rustc-link-arg-bin=modular-garden={}", out.join("app.o").display())
}
