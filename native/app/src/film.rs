// SPDX-License-Identifier: GPL-3.0-only
//! Pictures that stay: a still, a clip of what is being played, and a whole
//! song filmed without playing it. They are painted apart from the window, so
//! neither a slow computer nor a covered window drops a frame.
use crate::{
    air::Teller,
    app::{Shown, settle},
    audio,
    flora::Flora,
    library::Library,
    mp4::{self, FPS, Movie},
    prints::Print,
    riso::{self, Layout, Moment},
    session::{Session, Shared, lock},
};
use garden_core::project::Book;
use garden_engine::Tape;
use rune::{AppSpec, Env, Pixels, Runtime, render::cpu_boot};
use rusty_h264_common::YuvFrame;
use std::{
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering::Relaxed},
        mpsc::{Receiver, RecvTimeoutError, Sender, channel, sync_channel},
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};

type Done<T> = Result<T, String>;
/// What a picture is made with.
#[derive(Clone, Copy)]
pub struct Look {
    pub print: Print,
    pub layout: &'static Layout,
    /// Two thirds of the size, for a slower computer or a lighter file.
    pub light: bool,
}
impl Look {
    pub fn size(&self) -> (u32, u32) {
        let k = |v: f32| if self.light { v as u32 * 2 / 3 } else { v as u32 };
        (k(self.layout.w), k(self.layout.h))
    }
}
struct Stage {
    m: Moment,
    look: Look,
    grain: Pixels,
}
/// A window that nobody sees.
struct Easel {
    rt: Runtime<Stage>,
    size: (u32, u32),
}
impl Easel {
    fn new(m: Moment, look: Look) -> Self {
        let size = look.size();
        let (w, h) = (size.0 as f32, size.1 as f32);
        let grain = riso::grain(look.print.colors[1], look.print.colors[0]);
        let mut spec = AppSpec::new(
            "Modular Garden",
            (w, h),
            || unreachable!(),
            |s: &Stage, cx| {
                let (w, h) = cx.window_size();
                let tile = 384. * w / s.look.layout.w;
                riso::sheet(riso::picture(&s.m, &s.look.print, s.look.layout, [w, h], false), &s.look.print, &s.grain, [w, h], tile)
            },
        );
        spec.fonts = crate::FONTS;
        spec.families = crate::FAMILIES;
        let env = Env { scale: 1., system_dark: false };
        Self { rt: spec.with_init(move || Stage { m, look, grain }).headless_runtime((w, h), env), size }
    }
    /// The moment in blue, green, red and a spare.
    fn paint(&mut self, m: Moment, pixels: &mut Vec<u8>, threads: usize) -> Done<()> {
        self.rt.update(|s, tx| {
            s.m = m;
            tx.instant()
        });
        self.rt.frame(1. / FPS as f64);
        let (w, h) = self.size;
        let rt = &self.rt;
        pixels.resize((w * h * 4) as usize, 0);
        let scene = cpu_boot::Scene::new(&rt.instances, &rt.text.atlas, &rt.images, (w, h), [0.; 4])
            .fade_stops(rt.fade_stops())
            .backdrop_filters(rt.backdrop_filters())
            .spatial_nodes(rt.spatial_nodes());
        cpu_boot::paint(&scene, &mut cpu_boot::Target::new(pixels, w, h), threads).map_err(|_| "No se pudo pintar la imagen.".to_owned())?;
        Ok(())
    }
}
pub fn still(m: Moment, look: Look) -> Done<Vec<u8>> {
    let mut pixels = vec![];
    let mut easel = Easel::new(m.clone(), look);
    // Letters reach the atlas in the first pass.
    easel.paint(m.clone(), &mut pixels, 2)?;
    easel.paint(m, &mut pixels, 2)?;
    for px in pixels.chunks_exact_mut(4) {
        px.swap(0, 2);
        px[3] = 255
    }
    let (w, h) = easel.size;
    rune::encode_png_rgba8(w, h, &pixels).map_err(|e| format!("No se pudo guardar la imagen · {e:?}"))
}

/// The room where frames are painted, compressed and written, each at its
/// own table.
struct Lab {
    easel: Easel,
    to: Option<std::sync::mpsc::SyncSender<Work>>,
    back: Receiver<Vec<u8>>,
    writer: Option<JoinHandle<Done<u64>>>,
    spare: usize,
    threads: usize,
}
enum Work {
    Picture(Vec<u8>, u32),
    Sound(Vec<[f32; 2]>),
}
impl Lab {
    fn new(m: Moment, look: Look, path: &Path, rate: u32, busy: bool) -> Done<Self> {
        let (w, h) = look.size();
        let size = (w as usize, h as usize);
        let mut movie = Movie::new(path, size, rate)?;
        let (to, work) = sync_channel::<Work>(6);
        let (home, back) = channel();
        let writer = thread::spawn(move || {
            let mut frame = YuvFrame::black(size.0, size.1);
            for w in work {
                match w {
                    Work::Picture(pixels, place) => {
                        mp4::planes(&pixels, &mut frame);
                        let _ = home.send(pixels);
                        movie.picture(&frame, place)?
                    }
                    Work::Sound(frames) => movie.hear(&frames)?,
                }
            }
            movie.finish()
        });
        // While somebody plays, the sound comes first.
        let all = thread::available_parallelism().map_or(2, |n| n.get());
        let threads = if busy { (all / 2).max(1) } else { all.saturating_sub(1).max(1) }.min(6);
        Ok(Self { easel: Easel::new(m, look), to: Some(to), back, writer: Some(writer), spare: 4, threads })
    }
    fn send(&mut self, w: Work) -> Done<()> {
        if self.to.as_ref().unwrap().send(w).is_ok() {
            return Ok(());
        }
        self.to = None;
        Err(self.close().err().unwrap_or("El vídeo se interrumpió.".into()))
    }
    fn picture(&mut self, m: Moment, place: u32) -> Done<()> {
        let mut pixels = if self.spare > 0 {
            self.spare -= 1;
            vec![]
        } else {
            self.back.recv().unwrap_or_default()
        };
        self.easel.paint(m, &mut pixels, self.threads)?;
        self.send(Work::Picture(pixels, place))
    }
    fn close(&mut self) -> Done<u64> {
        self.to = None;
        self.writer.take().map_or(Err("El vídeo se interrumpió.".into()), |w| w.join().unwrap_or(Err("El vídeo se interrumpió.".into())))
    }
}

static LEAVING: AtomicBool = AtomicBool::new(false);
static AT_WORK: Mutex<Vec<JoinHandle<()>>> = Mutex::new(vec![]);
/// The window is gone: a clip that was being recorded is finished, a song
/// that was being filmed is left.
pub fn leave() {
    LEAVING.store(true, Relaxed);
    let all = std::mem::take(&mut *AT_WORK.lock().unwrap_or_else(|e| e.into_inner()));
    for w in all {
        let _ = w.join();
    }
}
fn work(f: impl FnOnce() + Send + 'static) {
    let mut all = AT_WORK.lock().unwrap_or_else(|e| e.into_inner());
    all.retain(|w| !w.is_finished());
    all.push(thread::spawn(f))
}
fn report(shared: &Shared, text: String) {
    let mut s = lock(shared);
    if s.filming != text {
        s.filming = text;
        s.version += 1
    }
}
fn over(shared: &Shared, out: Done<String>) {
    let mut s = lock(shared);
    s.filming.clear();
    s.cancel = false;
    s.say(out.unwrap_or_else(|e| e))
}
fn weigh(bytes: u64) -> String {
    format!("{:.1} MB", bytes as f64 / 1048576.)
}
/// Somewhere else on the disk, maybe on another one.
fn carry(from: &Path, to: &Path) -> Done<()> {
    if std::fs::rename(from, to).is_ok() {
        return Ok(());
    }
    std::fs::copy(from, to).map_err(|e| format!("No se pudo guardar ahí. El vídeo está en {} · {e}", from.display()))?;
    let _ = std::fs::remove_file(from);
    Ok(())
}

// ---- What is being played ----

enum Shot {
    Frame(Box<Moment>, u32, Vec<[f32; 2]>),
    /// Where it has to go, once somebody has said it.
    End(Option<PathBuf>),
}
/// A camera over the garden, with a clock of its own: the window can be small,
/// covered or busy, and the film does not notice.
pub struct Clip {
    end: Sender<Option<PathBuf>>,
    running: Arc<AtomicBool>,
    began: Instant,
}
impl Clip {
    pub fn new(shared: &Shared, look: Look) -> Done<Self> {
        let (tape, library) = {
            let s = lock(shared);
            (s.audio.tape.clone(), s.library.clone())
        };
        let folder = library.file("videos");
        std::fs::create_dir_all(&folder).map_err(|e| format!("No se pudo empezar el vídeo · {e}"))?;
        let file = folder.join(format!("toma-{}.mp4", crate::library::millis()));
        let (end, answer) = channel();
        let (to, shots) = channel();
        let running = Arc::new(AtomicBool::new(true));
        report(shared, "Grabando".into());
        let (garden, rate, on) = (shared.clone(), tape.rate, running.clone());
        work(move || {
            let out = develop(&garden, look, &file, rate as u32, shots);
            // A film that broke stops the camera too.
            on.store(false, Relaxed);
            if out.is_err() {
                let _ = std::fs::remove_file(&file);
            }
            over(&garden, out)
        });
        let (garden, on) = (shared.clone(), running.clone());
        work(move || {
            shoot(&garden, &tape, &to, &on);
            let path = loop {
                match answer.recv_timeout(Duration::from_millis(200)) {
                    Err(RecvTimeoutError::Timeout) if !LEAVING.load(Relaxed) => (),
                    Ok(path) => break path,
                    Err(_) => break None,
                }
            };
            let _ = to.send(Shot::End(path));
        });
        Ok(Self { end, running, began: Instant::now() })
    }
    pub fn seconds(&self) -> f64 {
        self.began.elapsed().as_secs_f64()
    }
    pub fn runs(&self) -> bool {
        self.running.load(Relaxed)
    }
    /// The camera stops now; the film ends when it is known where it goes.
    pub fn cut(&self) {
        self.running.store(false, Relaxed)
    }
    pub fn end(self, path: Option<PathBuf>) {
        self.cut();
        let _ = self.end.send(path);
    }
}
fn shoot(shared: &Shared, tape: &Tape, to: &Sender<Shot>, on: &AtomicBool) {
    let (mut flora, mut meters, mut teller) = (Flora::default(), [0.; 7], Teller::new());
    let first = tape.head();
    let (mut heard, mut last) = (first, None);
    while on.load(Relaxed) && !LEAVING.load(Relaxed) {
        let head = tape.head();
        let place = ((head - first) as f64 / tape.rate * FPS as f64) as u32;
        if last.is_some_and(|l| place <= l) {
            thread::sleep(Duration::from_millis(3));
            continue;
        }
        let dt = last.map_or(1., |l| (place - l) as f32) / FPS as f32;
        last = Some(place);
        let shown = Shown::of(&lock(shared));
        flora.read(tape, shown.awake, dt);
        settle(&mut meters, tape, shown.awake, dt);
        let caption = teller.caption(&shown.desk, false);
        let sound = tape.read(heard, head);
        heard = head;
        if to.send(Shot::Frame(Box::new(Moment::new(&shown, meters, &flora, caption)), place, sound)).is_err() {
            break;
        }
    }
}
fn develop(shared: &Shared, look: Look, file: &Path, rate: u32, shots: Receiver<Shot>) -> Done<String> {
    let mut lab = None;
    let mut waiting = std::collections::VecDeque::new();
    let mut ended: Option<Option<PathBuf>> = None;
    let mut done = 0u32;
    loop {
        // Whatever has come is taken in, to know how much is left.
        loop {
            let next = if waiting.is_empty() && ended.is_none() {
                shots.recv_timeout(Duration::from_millis(250))
            } else {
                shots.try_recv().map_err(|_| RecvTimeoutError::Timeout)
            };
            match next {
                Ok(Shot::Frame(m, place, sound)) => waiting.push_back((m, place, sound)),
                Ok(Shot::End(path)) => ended = Some(path),
                Err(RecvTimeoutError::Disconnected) => ended = ended.or(Some(None)),
                Err(RecvTimeoutError::Timeout) => {
                    if LEAVING.load(Relaxed) && ended.is_none() {
                        ended = Some(None)
                    }
                    break;
                }
            }
        }
        let Some((m, place, sound)) = waiting.pop_front() else {
            if ended.is_some() { break } else { continue }
        };
        let lab = match &mut lab {
            Some(l) => l,
            none => none.insert(Lab::new((*m).clone(), look, file, rate, true)?),
        };
        lab.send(Work::Sound(sound))?;
        // A computer that falls half a minute behind drops pictures, never
        // sound: a long take would fill the memory.
        if done as usize % (1 + waiting.len() / 900) == 0 {
            lab.picture(*m, place)?
        }
        done += 1;
        if ended.is_some() && done % 10 == 0 {
            report(shared, format!("Terminando el vídeo · {} %", 100 * done as usize / (done as usize + waiting.len())))
        }
    }
    let size = weigh(lab.map_or(Err("El vídeo quedó vacío.".to_owned()), |mut l| l.close())?);
    match ended.flatten() {
        Some(path) => {
            carry(file, &path)?;
            Ok(format!("Vídeo guardado · {size}"))
        }
        None => Ok(format!("Vídeo guardado en {} · {size}", file.display())),
    }
}

// ---- A song that nobody has to wait for ----

/// The whole song, or some bars of the open garden, in a garden of its own
/// whose clock is the film.
pub fn song(shared: &Shared, library: Library, book: Book, bars: Option<i32>, look: Look, path: PathBuf) {
    lock(shared).cancel = false;
    report(shared, "Filmando · 0 %".into());
    let shared = shared.clone();
    work(move || {
        let draft = path.with_extension("parte.mp4");
        let out = roll(&shared, library, book, bars, look, &draft).and_then(|size| carry(&draft, &path).map(|()| format!("Vídeo guardado · {}", weigh(size))));
        if out.is_err() {
            let _ = std::fs::remove_file(&draft);
        }
        over(&shared, out)
    });
}
/// Somebody changed their mind.
pub fn cancel(shared: &Shared) {
    let mut s = lock(shared);
    s.cancel = true;
}
fn roll(shared: &Shared, library: Library, book: Book, bars: Option<i32>, look: Look, path: &Path) -> Done<u64> {
    let (audio, mut hand) = audio::by_hand(48000.);
    let tape = audio.tape.clone();
    let long = match bars {
        Some(n) => n as f64 * 240. / book.patch.bpm,
        None => crate::export::seconds(&book.scenes),
    } + 1.6;
    let mut g = Session::alone(audio, library, book);
    let (mut flora, mut meters) = (Flora::default(), [0.; 7]);
    let total = (long * FPS as f64).ceil() as u32;
    match bars {
        Some(n) => g.play_bars(n),
        None => g.arrange(true),
    }
    let step = tape.rate as u64 / FPS as u64;
    let mut lab = None;
    for i in 0..total {
        if i % 6 == 0 {
            if LEAVING.load(Relaxed) || lock(shared).cancel {
                drop(lab);
                return Err("Vídeo cancelado.".into());
            }
            report(shared, format!("Filmando · {} %", 100 * i / total))
        }
        for part in 0..4 {
            g.pulse();
            hand.turn(step * (part + 1) / 4 - step * part / 4)
        }
        g.pulse();
        let dt = 1. / FPS as f32;
        let shown = Shown::of(&g);
        flora.read(&tape, shown.awake, dt);
        settle(&mut meters, &tape, shown.awake, dt);
        let m = Moment::new(&shown, meters, &flora, None);
        let lab = match &mut lab {
            Some(l) => l,
            none => none.insert(Lab::new(m.clone(), look, path, tape.rate as u32, false)?),
        };
        let head = tape.head();
        lab.send(Work::Sound(tape.read(head - step, head)))?;
        lab.picture(m, i)?
    }
    lab.map_or(Err("El vídeo quedó vacío.".into()), |mut l| l.close())
}
