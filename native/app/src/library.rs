// SPDX-License-Identifier: GPL-3.0-only
//! The gardens of this computer: one .garden file each, written whole or not at all.
use garden_core::project::{Book, PROJECT_LIMIT, decode, encode};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};

pub const PREVIOUS: &str = "before-replace";
pub const AGENTS: &str = "before-agents";
#[derive(Clone, Debug, PartialEq)]
pub struct Entry {
    pub id: String,
    pub title: String,
    /// Seconds since 1970.
    pub date: u64,
}
#[derive(Clone)]
pub struct Library {
    root: PathBuf,
    /// The last session, waiting for the disk, and who writes it.
    waiting: Arc<Mutex<Option<Arc<Book>>>>,
    writing: Arc<Mutex<()>>,
}
type Done<T> = Result<T, String>;
pub fn millis() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}
fn home() -> PathBuf {
    let var = |n: &str| std::env::var_os(n).filter(|v| !v.is_empty()).map(PathBuf::from);
    if let Some(p) = var("GARDEN_DATA") {
        return p;
    }
    #[cfg(windows)]
    let base = var("APPDATA").map(|p| p.join("Modular Garden"));
    #[cfg(not(windows))]
    let base = var("XDG_DATA_HOME")
        .or_else(|| var("HOME").map(|h| h.join(".local/share")))
        .map(|p| p.join("modular-garden"));
    base.unwrap_or_else(|| std::env::temp_dir().join("modular-garden"))
}
pub fn write(path: &Path, bytes: &[u8]) -> Done<()> {
    let mut name = path.file_name().unwrap_or_default().to_owned();
    name.push(".part");
    let part = path.with_file_name(name);
    let done = fs::write(&part, bytes).and_then(|()| fs::rename(&part, path));
    done.map_err(|e| {
        let _ = fs::remove_file(&part);
        format!("No se pudo guardar · {e}")
    })
}
pub fn read(path: &Path) -> Done<Book> {
    if fs::metadata(path).map_err(|e| e.to_string())?.len() > PROJECT_LIMIT as u64 {
        return Err("Elige una semilla de hasta 12 MB.".into());
    }
    decode(&fs::read_to_string(path).map_err(|e| e.to_string())?)
}
/// The title without the weight of the samples.
fn title(path: &Path) -> Option<String> {
    let text = fs::read_to_string(path).ok()?;
    let doc: serde_json::Value = serde_json::from_str(&text).ok()?;
    doc["title"].as_str().map(Into::into)
}
impl Library {
    pub fn open() -> Self {
        Self::at(home())
    }
    pub fn at(root: PathBuf) -> Self {
        let _ = fs::create_dir_all(root.join("gardens"));
        Self { root, waiting: Default::default(), writing: Default::default() }
    }
    pub fn file(&self, name: &str) -> PathBuf {
        self.root.join(name)
    }
    fn path(&self, id: &str) -> PathBuf {
        self.root.join("gardens").join(format!("{id}.garden"))
    }
    pub fn list(&self) -> Vec<Entry> {
        let files = fs::read_dir(self.root.join("gardens")).into_iter().flatten().flatten();
        let mut all: Vec<Entry> = files
            .filter_map(|f| {
                let path = f.path();
                if path.extension()? != "garden" {
                    return None;
                }
                let date = f.metadata().ok()?.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_secs();
                Some(Entry { id: path.file_stem()?.to_str()?.into(), title: title(&path)?, date })
            })
            .collect();
        all.sort_by(|a, b| b.date.cmp(&a.date).then(a.id.cmp(&b.id)));
        all
    }
    pub fn load(&self, id: &str) -> Done<Book> {
        read(&self.path(id)).map_err(|_| "Esta copia no se puede leer.".into())
    }
    /// Under its own name, or under a new one.
    pub fn put(&self, book: &Book, id: Option<&str>) -> Done<()> {
        let text = encode(book)?;
        let mut fresh = format!("{:x}", millis());
        while id.is_none() && self.path(&fresh).exists() {
            fresh.push('a')
        }
        write(&self.path(id.unwrap_or(&fresh)), text.as_bytes())
    }
    pub fn remove(&self, id: &str) -> Done<()> {
        fs::remove_file(self.path(id)).map_err(|_| "No se pudo borrar la copia.".into())
    }
    pub fn restore(&self) -> (Book, Option<&'static str>) {
        let path = self.file("sesion.garden");
        if !path.exists() {
            return (Book::default(), None);
        }
        match read(&path) {
            Ok(b) => (b, None),
            Err(_) => {
                // Whatever it was, the next save must not run over it.
                let _ = fs::rename(&path, self.file("sesion-ilegible.garden"));
                (Book::default(), Some("No se pudo leer la última sesión. Quedó aparte, en la carpeta de datos."))
            }
        }
    }
    /// A session with long discs takes a while to write: the clock leaves it here.
    pub fn later(&self, book: Arc<Book>) {
        *self.waiting.lock().unwrap_or_else(|e| e.into_inner()) = Some(book)
    }
    /// Writes what waits, one at a time and in order.
    pub fn settle(&self) -> Done<()> {
        let _one = self.writing.lock().unwrap_or_else(|e| e.into_inner());
        let book = self.waiting.lock().unwrap_or_else(|e| e.into_inner()).take();
        book.map_or(Ok(()), |b| self.autosave(&b))
    }
    pub fn autosave(&self, book: &Book) -> Done<()> {
        write(&self.file("sesion.garden"), encode(book)?.as_bytes())
    }
}
