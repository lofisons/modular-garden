// SPDX-License-Identifier: GPL-3.0-only
//! An MP4 with one picture track and one sound track, written as it comes.
//! The index goes at the end, so a long night does not live in memory.
use oxideav_aac::codec_encoder::make_encoder;
use oxideav_core::{AudioFrame, CodecId, CodecParameters, Encoder as Coder, Frame, SampleFormat};
use rusty_h264_common::YuvFrame;
use rusty_h264_encoder::{Encoder, EncoderConfig, Preset};
use std::{
    fs::File,
    io::{BufWriter, Seek, SeekFrom, Write},
    path::Path,
};

type Done<T> = Result<T, String>;
pub const FPS: u32 = 30;
const TICK: u32 = 3000;
const SCALE: u32 = FPS * TICK;
const BLOCK: usize = 1024;
/// What the AAC coder puts before the first sample.
const PRIMING: u32 = 1024;

fn bad(e: std::io::Error) -> String {
    format!("No se pudo escribir el vídeo · {e}")
}
fn atom(name: &[u8; 4], parts: &[&[u8]]) -> Vec<u8> {
    let size = 8 + parts.iter().map(|p| p.len()).sum::<usize>();
    let mut out = (size as u32).to_be_bytes().to_vec();
    out.extend(name);
    for p in parts {
        out.extend(*p)
    }
    out
}
fn words(v: &[u32]) -> Vec<u8> {
    v.iter().flat_map(|x| x.to_be_bytes()).collect()
}
#[derive(Default)]
struct Track {
    places: Vec<u64>,
    sizes: Vec<u32>,
    /// How long each sample lasts, in the units of its track.
    spans: Vec<u32>,
    keys: Vec<u32>,
}
impl Track {
    fn long(&self) -> u64 {
        self.spans.iter().map(|s| *s as u64).sum()
    }
    fn table(&self, entry: &[u8]) -> Vec<u8> {
        let mut runs: Vec<[u32; 2]> = vec![];
        for s in &self.spans {
            match runs.last_mut() {
                Some(r) if r[1] == *s => r[0] += 1,
                _ => runs.push([1, *s]),
            }
        }
        let n = self.sizes.len() as u32;
        let places: Vec<u8> = self.places.iter().flat_map(|p| p.to_be_bytes()).collect();
        let keys = atom(b"stss", &[&words(&[0, self.keys.len() as u32]), &words(&self.keys)]);
        atom(
            b"stbl",
            &[
                &atom(b"stsd", &[&words(&[0, 1]), entry]),
                &atom(b"stts", &[&words(&[0, runs.len() as u32]), &words(&runs.concat())]),
                if self.keys.is_empty() { &[] } else { &keys },
                &atom(b"stsc", &[&words(&[0, 1, 1, 1, 1])]),
                &atom(b"stsz", &[&words(&[0, 0, n]), &words(&self.sizes)]),
                &atom(b"co64", &[&words(&[0, n]), &places]),
            ],
        )
    }
}
pub struct Movie {
    out: BufWriter<File>,
    at: u64,
    size: (usize, usize),
    rate: u32,
    video: Encoder,
    sound: Box<dyn Coder>,
    pictures: Track,
    blocks: Track,
    /// The parameter sets, as the first picture gave them.
    sets: [Vec<u8>; 2],
    config: Vec<u8>,
    last: Option<u32>,
    pending: Vec<[f32; 2]>,
    samples: u64,
}
impl Movie {
    pub fn new(path: &Path, (w, h): (usize, usize), rate: u32) -> Done<Self> {
        let mut c = EncoderConfig::new(w, h);
        c.preset = Preset::Fast;
        c.gop_size = FPS * 2;
        c.framerate = FPS as f32;
        // Every picture in goes out at once.
        c.lookahead = 0;
        c.bframes = 0;
        c.bitrate = 0;
        c.qp = 23;
        let video = Encoder::new(c).map_err(|e| format!("No se pudo preparar la imagen · {e:?}"))?;
        let mut p = CodecParameters::audio(CodecId::new("aac"));
        p.sample_rate = Some(rate);
        p.channels = Some(2);
        p.sample_format = Some(SampleFormat::F32P);
        p.bit_rate = Some(192_000);
        p.options.insert("transport", "raw");
        let sound = make_encoder(&p).map_err(|e| format!("No se pudo preparar el sonido · {e}"))?;
        let config = sound.output_params().extradata.clone();
        let mut out = BufWriter::new(File::create(path).map_err(bad)?);
        let head = atom(b"ftyp", &[b"isom", &words(&[512]), b"isomiso2avc1mp41"]);
        out.write_all(&head).map_err(bad)?;
        // A box of sixty-four bits, whose size is known at the end.
        out.write_all(&words(&[1])).and_then(|()| out.write_all(b"mdat")).and_then(|()| out.write_all(&[0; 8])).map_err(bad)?;
        Ok(Self {
            at: head.len() as u64 + 16,
            out,
            size: (w, h),
            rate,
            video,
            sound,
            pictures: Track::default(),
            blocks: Track::default(),
            sets: Default::default(),
            config,
            last: None,
            pending: vec![],
            samples: 0,
        })
    }
    fn put(&mut self, data: &[u8]) -> Done<u64> {
        let at = self.at;
        self.out.write_all(data).map_err(bad)?;
        self.at += data.len() as u64;
        Ok(at)
    }
    /// A picture for a place in the grid of thirty a second.
    pub fn picture(&mut self, frame: &YuvFrame, place: u32) -> Done<()> {
        let stream = self.video.encode(frame);
        let (mut data, mut key) = (vec![], false);
        for unit in units(&stream) {
            match unit[0] & 31 {
                7 => self.sets[0] = unit.to_vec(),
                8 => self.sets[1] = unit.to_vec(),
                kind @ 1..=5 => {
                    key |= kind == 5;
                    data.extend((unit.len() as u32).to_be_bytes());
                    data.extend(unit)
                }
                _ => (),
            }
        }
        if data.is_empty() {
            return Err("La imagen no se pudo comprimir.".into());
        }
        if let Some(before) = self.last {
            self.pictures.spans.push((place - before) * TICK)
        }
        self.last = Some(place);
        let at = self.put(&data)?;
        self.pictures.places.push(at);
        self.pictures.sizes.push(data.len() as u32);
        if key {
            self.pictures.keys.push(self.pictures.sizes.len() as u32)
        }
        Ok(())
    }
    pub fn hear(&mut self, frames: &[[f32; 2]]) -> Done<()> {
        self.samples += frames.len() as u64;
        self.pending.extend(frames);
        let whole = self.pending.len() / BLOCK * BLOCK;
        let ready: Vec<_> = self.pending.drain(..whole).collect();
        for block in ready.chunks(BLOCK) {
            self.block(block)?
        }
        Ok(())
    }
    fn block(&mut self, block: &[[f32; 2]]) -> Done<()> {
        let side = |c: usize| block.iter().flat_map(|f| f[c].to_le_bytes()).collect::<Vec<u8>>();
        let frame = AudioFrame { samples: block.len() as u32, pts: None, data: vec![side(0), side(1)] };
        self.sound.send_frame(&Frame::Audio(frame)).map_err(|e| format!("El sonido no se pudo comprimir · {e}"))?;
        self.packets()
    }
    fn packets(&mut self) -> Done<()> {
        while let Ok(packet) = self.sound.receive_packet() {
            let at = self.put(&packet.data)?;
            self.blocks.places.push(at);
            self.blocks.sizes.push(packet.data.len() as u32);
            self.blocks.spans.push(BLOCK as u32)
        }
        Ok(())
    }
    pub fn finish(mut self) -> Done<u64> {
        if self.last.is_none() {
            return Err("El vídeo quedó vacío.".into());
        }
        self.pictures.spans.push(TICK);
        let mut tail = std::mem::take(&mut self.pending);
        tail.resize(BLOCK, [0.; 2]);
        self.block(&tail)?;
        self.sound.flush().map_err(|e| format!("El sonido no se pudo cerrar · {e}"))?;
        self.packets()?;
        let body = self.at;
        let index = self.index();
        self.put(&index)?;
        self.out.flush().map_err(bad)?;
        let mut file = self.out.into_inner().map_err(|e| bad(e.into_error()))?;
        let start = 24 + 8;
        file.seek(SeekFrom::Start(start + 8)).map_err(bad)?;
        file.write_all(&(body - start).to_be_bytes()).map_err(bad)?;
        file.sync_all().map_err(bad)?;
        Ok(self.at)
    }
    fn index(&self) -> Vec<u8> {
        const FLAT: [u32; 9] = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x4000_0000];
        let (w, h) = (self.size.0 as u32, self.size.1 as u32);
        let long = |ticks: u64, scale: u32| (ticks * 1000 / scale as u64) as u32;
        let seen = long(self.pictures.long(), SCALE);
        let heard = long(self.samples, self.rate);
        let track = |id: u32, ms: u32, size: [u32; 2], volume: u32, start: u32, media: Vec<u8>| {
            let head = [vec![7, 0, 0, id, 0, ms, 0, 0, 0, volume << 16], FLAT.to_vec(), size.map(|v| v << 16).to_vec()].concat();
            let edit = atom(b"edts", &[&atom(b"elst", &[&words(&[0, 1, ms, start, 0x10000])])]);
            atom(b"trak", &[&atom(b"tkhd", &[&words(&head)]), &edit, &media])
        };
        let media = |scale: u32, ticks: u64, kind: &[u8; 4], head: Vec<u8>, table: Vec<u8>| {
            let data = atom(b"dinf", &[&atom(b"dref", &[&words(&[0, 1]), &atom(b"url ", &[&words(&[1])])])]);
            atom(
                b"mdia",
                &[
                    &atom(b"mdhd", &[&words(&[0, 0, 0, scale, ticks as u32, 0x55c4_0000])]),
                    &atom(b"hdlr", &[&words(&[0, 0]), kind, &[0; 12], b"Modular Garden\0"]),
                    &atom(b"minf", &[&head, &data, &table]),
                ],
            )
        };
        let [sps, pps] = &self.sets;
        let two = |v: usize| (v as u16).to_be_bytes();
        let avcc = atom(b"avcC", &[&[1, sps[1], sps[2], sps[3], 0xff, 0xe1], &two(sps.len()), sps, &[1], &two(pps.len()), pps]);
        // The colours of high definition, in studio range.
        let colr = atom(b"colr", &[b"nclx", &[0, 1, 0, 1, 0, 1, 0]]);
        let mut name = [0u8; 32];
        name[0] = 14;
        name[1..15].copy_from_slice(b"Modular Garden");
        let picture = atom(
            b"avc1",
            &[&[0, 0, 0, 0, 0, 0, 0, 1], &[0; 16], &two(w as usize), &two(h as usize), &words(&[0x48_0000, 0x48_0000, 0]), &[0, 1], &name, &[0, 24, 255, 255], &avcc, &colr],
        );
        let part = |tag: u8, body: &[u8]| [&[tag, body.len() as u8], body].concat();
        let coder = [&[0x40, 0x15, 0, 0, 0][..], &words(&[192_000, 192_000]), &part(5, &self.config)].concat();
        let es = part(3, &[&[0, 2, 0][..], &part(4, &coder), &part(6, &[2])].concat());
        let sound = atom(
            b"mp4a",
            &[&[0, 0, 0, 0, 0, 0, 0, 1], &[0; 8], &[0, 2, 0, 16, 0, 0, 0, 0], &words(&[self.rate << 16]), &atom(b"esds", &[&words(&[0]), &es])],
        );
        let video = media(SCALE, self.pictures.long(), b"vide", atom(b"vmhd", &[&words(&[1, 0, 0])]), self.pictures.table(&picture));
        let audio = media(self.rate, self.blocks.long(), b"soun", atom(b"smhd", &[&words(&[0, 0])]), self.blocks.table(&sound));
        let head = [vec![0, 0, 0, 1000, seen.max(heard), 0x10000, 0x100_0000, 0, 0], FLAT.to_vec(), vec![0; 6], vec![3]].concat();
        atom(b"moov", &[&atom(b"mvhd", &[&words(&head)]), &track(1, seen, [w, h], 0, 0, video), &track(2, heard, [0, 0], 0x100, PRIMING, audio)])
    }
}
/// The units of an Annex B stream, without their start codes.
fn units(s: &[u8]) -> Vec<&[u8]> {
    let mut starts = vec![];
    let mut i = 0;
    while i + 3 <= s.len() {
        if s[i..i + 3] == [0, 0, 1] {
            starts.push(i);
            i += 3
        } else {
            i += 1
        }
    }
    (0..starts.len())
        .map(|k| {
            let end = starts.get(k + 1).copied().unwrap_or(s.len());
            let mut unit = &s[starts[k] + 3..end];
            while let [rest @ .., 0] = unit {
                unit = rest
            }
            unit
        })
        .filter(|u| !u.is_empty())
        .collect()
}
/// From red, green, blue and a spare to the planes of a film.
pub fn planes(rgba: &[u8], out: &mut YuvFrame) {
    let (w, h) = (out.width, out.height);
    let (y, u, v) = (&mut out.y, &mut out.u, &mut out.v);
    let rows = y.chunks_mut(w * 2).zip(u.chunks_mut(w / 2)).zip(v.chunks_mut(w / 2)).zip(rgba.chunks(w * 8));
    for (((y, u), v), px) in rows.take(h / 2) {
        let (above, below) = px.split_at(w * 4);
        let (up, down) = y.split_at_mut(w);
        for x in 0..w / 2 {
            let mut sum = [0i32; 3];
            for (row, light) in [(above, &mut *up), (below, &mut *down)] {
                for k in 0..2 {
                    let i = (x * 2 + k) * 4;
                    let [r, g, b] = [0, 1, 2].map(|c| row[i + c] as i32);
                    light[x * 2 + k] = (16 + ((11966 * r + 40254 * g + 4064 * b + 32768) >> 16)) as u8;
                    sum[0] += r;
                    sum[1] += g;
                    sum[2] += b
                }
            }
            let [r, g, b] = sum;
            u[x] = (128 + ((-6596 * r - 22188 * g + 28784 * b + 131072) >> 18)) as u8;
            v[x] = (128 + ((28784 * r - 26145 * g - 2639 * b + 131072) >> 18)) as u8
        }
    }
}
