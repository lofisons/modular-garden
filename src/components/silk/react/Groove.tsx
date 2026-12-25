// The disc as what it is: one groove with every song in it, cut as loud as
// each second is. It turns under a laser that does not. What has played is
// printed, what sounds pushes the turns round it, and a finger opens them.
// Close enough, the words are in it.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { click, motion, wake, sleep } from "../core/clock.ts";
import { clockOf, RADII, spoken, turned, type Sung } from "../core/disc.ts";
import { carry, GAP, Groove as Cutting, plate, push, type Engraving } from "../core/groove.ts";
import { katakana } from "../core/kana.ts";
import type { Source } from "./Curves.tsx";
import type { Hand } from "./Disc.tsx";
import { Key } from "./Key.tsx";
import { Seeker, type Song } from "./Machines.tsx";
import { useDrag } from "./motion.ts";
import { clamp, type LiveValue } from "./value.ts";

export type CutSong = Song & { /** Not there yet: a thin line, and it is cut when it comes. */ cut?: Engraving | null; words?: readonly Sung[] | null };
export type GrooveProps = {
  title: string; artist: string; songs: readonly CutSong[]; current: Song["id"];
  /** With a cover, what plays prints it. */
  picture?: string;
  now: LiveValue; hand: Hand; playing: boolean;
  /** How loud it is, 0 to 1. */
  level: Source<number>;
  onPlay: (on: boolean) => void;
  onSeek: (song: Song["id"], seconds: number) => void;
  /** Seconds in a turn. Left out, the disc has some thirty turns, whatever it lasts. */
  turn?: number;
  /** Over it, while it is seen whole. */
  children?: ReactNode; className?: string;
};

const TAU = Math.PI * 2, PAST = 32;
const VERTEX = `#version 300 es
in vec2 at; void main() { gl_Position = vec4(at, 0., 1.); }`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size, mid, laser, finger; uniform float R, rot, pitch, turns, now, rows, touch, near, px, cover, past[${PAST}];
uniform sampler2D plate, picture; uniform vec3 ink, soft, hair, tone; out vec4 o;
const float TAU = 6.28318530718, HUB = ${RADII.mirror};
void over(vec3 c, float a) { float all = o.a + a * (1. - o.a); o = vec4(all > 0. ? mix(o.rgb, c, a / all) : c, all); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) - mid; float r = length(p), pp = pitch * R; vec2 out_ = p / max(r, 1.);
  // what sounded a moment ago is that much further from the laser
  vec2 l = p - laser; float dl = length(l), k = dl / (12. * px); int i = int(min(k, ${PAST - 2}.));
  float push = mix(past[i], past[i + 1], clamp(k - float(i), 0., 1.)) * exp(-dl / (150. * px)) * min(pp * .8, 15. * px) * dot(out_, l / max(dl, 1.));
  vec2 f = p - finger; float s = max(24. * px, pp * 1.1);
  push += touch * exp(-dot(f, f) / (2. * s * s)) * dot(out_, f) / s * min(pp * 1.1, 13. * px) * 1.6;
  float part = fract(-(atan(p.y, p.x) - rot) / TAU), x = ((r - push) / R - HUB) / pitch, n = floor(x - part + .5), u = n + part;
  o = vec4(0.); if (u < 0. || u > turns) return;
  vec2 cut = texture(plate, vec2(part, (n + .5) / rows)).rg; float loud = cut.g, way = (cut.r * 255. - 128.) / 127.;
  if (loud < .02) return;
  bool heard = u <= now; float d = (x - u) * pp, line = d - way * .26 * pp * near, ahead = (texture(plate, vec2(fract(part + 1. / (TAU * r)), (n + .5) / rows)).r * 255. - 128.) / 127., g = clamp(length(vec2(1., (ahead - way) * .26 * pp * near)), 1., 6.);
  vec3 c = ink;
  if (cover > .5) { float a = -part * TAU; c = texture(picture, .5 + .5 * vec2(cos(a), sin(a)) * (HUB + pitch * u)).rgb; }
  float wide = heard ? (cover > .5 ? .27 + .2 * loud : .05 + .4 * loud) : .04 + .27 * loud;
  float body = max(wide * pp, (heard ? .6 : .45) * px), thin = 1.1 * px + .02 * pp;
  // the second ink comes late: it is still off its place where the laser has just been
  float late = heard ? 1. - clamp((now - u) / 1.1, 0., 1.) : 0.;
  if (late > 0.) over(tone, clamp(body * (1. - near) + thin * 1.6 * near - abs(line - (2. + 1.4 * near) * px * (.4 + late)) / g + .5, 0., 1.) * step(.02, late));
  if (near > 0.) over(cover > .5 && heard ? c : hair, clamp(.2 * loud * pp - abs(d) + .5, 0., 1.) * near * (cover > .5 ? 1. : .5));
  vec3 main_ = heard ? mix(c, ink, cover > .5 ? near : 0.) : soft;
  over(main_, clamp(mix(body, thin, near) - abs(line) / g + .5, 0., 1.) * (heard ? 1. : mix(.55, .75, near)));
}`;

function press(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { premultipliedAlpha: false, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s); }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const corner = gl.getAttribLocation(program, "at"); gl.enableVertexAttribArray(corner); gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const names = new Map<string, WebGLUniformLocation | null>(), at = (n: string) => { if (!names.has(n)) names.set(n, gl.getUniformLocation(program, n)); return names.get(n)!; };
  const sheet = (unit: number, name: string) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.uniform1i(at(name), unit); };
  sheet(0, "plate"); sheet(1, "picture"); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  return {
    plate(p: { wide: number; rows: number; data: Uint8Array }) { gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, p.wide, p.rows, 0, gl.RG, gl.UNSIGNED_BYTE, p.data); gl.uniform1f(at("rows"), p.rows); },
    picture(i: TexImageSource) { gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i); },
    draw(v: Record<string, number | number[] | Float32Array>) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      for (const [n, x] of Object.entries(v)) typeof x === "number" ? gl.uniform1f(at(n), x) : x.length === 2 ? gl.uniform2fv(at(n), x) : x.length === 3 ? gl.uniform3fv(at(n), x) : gl.uniform1fv(at(n), x);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    lose() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}

export function Groove({ title, artist, songs, current, picture, now, hand, playing, level, onPlay, onSeek, turn: asked, children, className }: GrooveProps) {
  const root = useRef<HTMLDivElement>(null), below = useRef<HTMLCanvasElement>(null), above = useRef<HTMLCanvasElement>(null), word = useRef<HTMLSpanElement>(null), [blind, setBlind] = useState(false), [near, setNear] = useState(false);
  const lengths = songs.map((s) => s.seconds).join(), turn = asked ?? Math.max(6, songs.reduce((n, s) => n + s.seconds, 0) / 30), cutting = useMemo(() => new Cutting(songs, turn), [lengths, turn]), i = Math.max(0, songs.findIndex((s) => s.id === current));
  const lyrics = useMemo(() => songs.map((s) => (s.words ? spoken(s.words, s.seconds) : [])), [songs]);
  const kana = useMemo(() => katakana(artist), [artist]);
  const latest = useRef({ cutting, i, songs, lyrics, title, kana, playing, onPlay, onSeek, picture: false });
  latest.current = { ...latest.current, cutting, i, songs, lyrics, title, kana, playing, onPlay, onSeek };
  const machine = useRef<ReturnType<typeof make> | null>(null);

  function make() {
    const gl = press(below.current!), pen = above.current!.getContext("2d")!;
    let w = 0, h = 0, px = 1, u = 0, seen = -1, soon = 0, first = true, ink: Record<string, number[]> = {}, css: Record<string, string> = {}, fonts = { read: "", mono: "", kana: "" };
    const rail = push(), round = push(), zoom = push(), touch = push(), past = new Float32Array(PAST), finger = [0, 0], held = { head: false };
    let aged = 0;
    const colours = () => {
      const s = getComputedStyle(root.current!), dot = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      for (const n of ["ink", "soft", "hair", "tone", "ground", "edge", "awake"]) { css[n] = s.getPropertyValue(`--${n}`).trim(); dot.clearRect(0, 0, 1, 1); dot.fillStyle = css[n]; dot.fillRect(0, 0, 1, 1); ink[n] = [...dot.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); }
      fonts = { read: s.getPropertyValue("--read"), mono: s.getPropertyValue("--mono"), kana: s.getPropertyValue("--kana") };
    };
    const fit = () => { const b = root.current!.getBoundingClientRect(); w = b.width; h = b.height; px = Math.min(2, devicePixelRatio || 1); for (const c of [below.current!, above.current!]) { c.width = Math.round(w * px); c.height = Math.round(h * px); } };
    /** Where everything is, in px of the page. */
    const where = () => {
      const g = latest.current.cutting, base = Math.min(w, h) / 2 - 14, z = Math.exp(zoom.x), R = base * z, at = u + rail.x, angle = motion.still ? -u * TAU : TAU / 4, rot = motion.still ? 0 : TAU / 4 + (u + round.x) * TAU, r = g.radius(clamp(at, 0, g.turns)) * R, k = clamp((z - 1) / 0.9);
      const e = k * k * (3 - 2 * k), lx = Math.cos(angle) * r, ly = Math.sin(angle) * r;
      return { g, base, R, z, angle, rot, r, pp: g.pitch * R, mx: w / 2 - lx * e, my: h / 2 - ly * e, lx, ly };
    };
    const most = () => { const g = latest.current.cutting; return Math.log(Math.max(3, 54 / (g.pitch * (Math.min(w, h) / 2 - 14)))); };
    /** Letters on the curve. `in_`: their feet are outwards, and they read against the clock. */
    const bend = (text: string, r: number, from: number, in_: boolean, wide = 0) => {
      let a = from; const s = in_ ? -1 : 1;
      for (const c of text) {
        const adv = pen.measureText(c).width + wide, mid = a + (s * adv) / 2 / r;
        const X = where_.mx + Math.cos(mid) * r, Y = where_.my + Math.sin(mid) * r;
        if (X > -40 && X < w + 40 && Y > -40 && Y < h + 40) { pen.save(); pen.translate(X, Y); pen.rotate(mid + (in_ ? -TAU / 4 : TAU / 4)); pen.fillText(c, -adv / 2, 0); pen.restore(); }
        a += (s * adv) / r;
      }
    };
    const long = (text: string, wide = 0) => [...text].reduce((n, c) => n + pen.measureText(c).width + wide, 0);
    let where_ = null as unknown as ReturnType<typeof where>;
    const draw = () => {
      if (!w || !latest.current.songs.length) return;
      const { g, R, rot, r, pp, mx, my, lx, ly, angle, z } = (where_ = where()), close = clamp((pp - 20) / 14), L = latest.current;
      gl?.draw({ size: [w * px, h * px], mid: [mx * px, my * px], laser: [lx * px, ly * px], finger: [(finger[0] - mx) * px, (finger[1] - my) * px], R: R * px, rot: ((rot % TAU) + TAU) % TAU, pitch: g.pitch, turns: g.turns, now: u + rail.x, touch: motion.still ? 0 : touch.x, near: close, px, cover: L.picture ? 1 : 0, past, ink: ink.ink, soft: ink.soft, hair: ink.hair, tone: ink.tone });
      pen.setTransform(px, 0, 0, px, 0, 0); pen.clearRect(0, 0, w, h);
      const ring = (f: number, c: string, t: number) => { pen.beginPath(); pen.arc(mx, my, R * f, 0, TAU); pen.strokeStyle = c; pen.lineWidth = t; pen.stroke(); };
      ring(1, css.edge, 1.5); ring(RADII.mirror, css.edge, 1.5); ring(0.21, css.hair, 1); ring(0.2, css.hair, 1); ring(RADII.hole, css.edge, 1.5);
      const hub = R * 0.292, size = clamp(R * 0.045, 9, 40);
      if (my + R * RADII.mirror > 0) {
        pen.fillStyle = css.ink; pen.font = `600 ${size}px ${fonts.mono}`; pen.textBaseline = "alphabetic";
        const t = L.title.toUpperCase(), a = long(t, 1.2) / (hub - size * 0.2); bend(t, hub - size * 0.2, rot - TAU / 4 - a / 2, false, 1.2);
        pen.font = `400 ${size}px ${fonts.kana}`; const b = long(L.kana, 2) / (hub + size * 0.55); bend(L.kana, hub + size * 0.55, rot + TAU / 4 + b / 2, true, 2);
      }
      // each song's name, on the bare turns before it
      const name = clamp(pp * 1.25, 11, 26);
      if (pp > 4) g.cuts.forEach((c, k) => { const s = L.songs[k]; if (!s) return; pen.fillStyle = k === L.i ? css.ink : css.soft; pen.font = `600 ${name}px ${fonts.read}`; const q = R * g.radius(c.from - GAP / 2) + name * 0.34; bend(`${k + 1}  ${s.name}`, q, rot - (c.from + 0.01) * TAU, true, 0.4); });
      if (close > 0.15) {
        const type = Math.min(pp * 0.4, 25), here = u + rail.x; pen.font = `600 ${type}px ${fonts.read}`; pen.globalAlpha = close;
        L.lyrics.forEach((all, k) => { const said = k === L.i ? all.filter((s) => g.at(k, s.at) <= here).at(-1) : null; for (const s of all) { const v = g.at(k, s.at), q = R * g.radius(v + 0.5); if (Math.abs(q - r) > Math.hypot(w, h)) continue; pen.fillStyle = s === said ? css.tone : v <= here ? css.ink : css.soft; bend(s.text, q + type * 0.34, rot - v * TAU, true); } });
        pen.globalAlpha = 1;
      }
      // the laser and what carries it: a pair of lines, and a frame that lets the groove be seen
      pen.save(); pen.translate(mx, my); pen.rotate(angle - TAU / 4); pen.lineWidth = 1; pen.strokeStyle = css.soft; pen.globalAlpha = 0.7;
      const out = R + Math.min(10, 6 * z); pen.beginPath(); for (const x of [-11, 11]) { pen.moveTo(x, R * RADII.mirror); pen.lineTo(x, r - 11); pen.moveTo(x, r + 11); pen.lineTo(x, out); } pen.stroke();
      pen.globalAlpha = 1; pen.lineWidth = 1.5; pen.strokeStyle = held.head ? css.awake : css.ink; pen.beginPath(); for (const s of [-1, 1]) { pen.moveTo(s * 9, r - 11); pen.lineTo(s * 16, r - 11); pen.lineTo(s * 16, r + 11); pen.lineTo(s * 9, r + 11); } pen.stroke();
      pen.fillStyle = css.ground; pen.beginPath(); pen.arc(0, r, 5.5, 0, TAU); pen.fill(); pen.fillStyle = css.tone; pen.beginPath(); pen.arc(0, r, 3.5 + past[0] * 1.6, 0, TAU); pen.fill(); pen.restore();
      root.current!.style.setProperty("--zoom", z.toFixed(3)); root.current!.dataset.u = (u + rail.x).toFixed(3); root.current!.dataset.turns = g.turns.toFixed(3); setNear(z > 1.35);
    };
    const mover = {
      resting: false,
      settle() { for (const p of [rail, round, zoom, touch]) { p.x = p.to; p.v = 0; } past.fill(0); this.resting = true; },
      step(dt: number) {
        carry(rail, dt, 15, 0.82); carry(round, dt, 11, 0.86); carry(zoom, dt, 12, 0.9); carry(touch, dt, touch.to ? 26 : 44, touch.to ? 0.7 : 0.13);
        aged += dt; const v = level.getSnapshot() ?? 0;
        while (aged > 1 / 60) { aged -= 1 / 60; past.copyWithin(1, 0); past[0] = clamp(v); }
        this.resting = !v && past.every((x) => x < 0.004) && [rail, round, zoom, touch].every((p) => p.x === p.to && !p.v);
      },
    };
    const ask = () => { mover.resting = false; wake(mover, draw); };
    const place = () => {
      const L = latest.current, to = L.cutting.at(L.i, now.getSnapshot() ?? 0), gap = to - u;
      // somewhere else at once: the sound is there, the laser and the disc go
      if (!first && Math.abs(gap) > 0.12 && !(hand.held && L.i === seen)) { rail.x -= gap; const a = round.x - gap; round.x = a - Math.round(a); }
      u = to; seen = L.i; first = false; ask();
    };
    const engraved = () => { cancelAnimationFrame(soon); soon = requestAnimationFrame(() => { const L = latest.current; gl?.plate(plate(L.cutting, L.songs.map((s) => s.cut))); ask(); }); };
    colours(); fit();
    return { gl, ask, place, engraved, fit, colours, where, most, zoom, touch, finger, held, get u() { return u; }, get w() { return w; }, get h() { return h; }, reset() { first = true; }, end() { cancelAnimationFrame(soon); sleep(mover); } };
  }

  useEffect(() => {
    const m = (machine.current = make()); setBlind(!m.gl);
    const size = new ResizeObserver(() => { m.fit(); m.ask(); }); size.observe(root.current!);
    const worn = new MutationObserver(() => { m.colours(); m.ask(); }); worn.observe(document.documentElement, { attributes: true });
    document.fonts.ready.then(() => { m.colours(); m.ask(); });
    m.engraved(); m.place();
    const off = now.subscribe(m.place), heard = level.subscribe(m.ask);
    return () => { off(); heard(); size.disconnect(); worn.disconnect(); m.end(); machine.current = null; };
  }, [now, level]);
  const whole = useRef(cutting);
  useEffect(() => { const m = machine.current!; if (whole.current !== cutting) { whole.current = cutting; m.reset(); m.zoom.to = 0; } m.engraved(); m.place(); }, [cutting, songs]);
  useEffect(() => machine.current!.place(), [i]);
  useEffect(() => {
    const m = machine.current!; latest.current.picture = false; m.ask();
    if (!picture) return;
    const img = new Image(); let live = true; img.onload = () => { if (!live) return; const c = document.createElement("canvas"); c.width = c.height = 1024; c.getContext("2d")!.drawImage(img, 0, 0, 1024, 1024); m.gl?.picture(c); latest.current.picture = true; m.ask(); }; img.src = picture;
    return () => { live = false; };
  }, [picture]);

  const zoomTo = (to: number) => { const m = machine.current!; m.zoom.to = clamp(to, 0, m.most()); m.ask(); };
  const latestZoom = useRef(zoomTo); latestZoom.current = zoomTo;
  useEffect(() => {
    const n = root.current!; let elsewhere = -1e9, mine = -1e9;
    const page = (e: WheelEvent) => { if (!n.contains(e.target as Node)) elsewhere = e.timeStamp; };
    const wheel = (e: WheelEvent) => {
      const m = machine.current!;
      if (e.timeStamp - elsewhere < 220 && e.timeStamp - mine > 220) { elsewhere = e.timeStamp; return; }
      // seen whole, going back is the page's
      if (!e.ctrlKey && e.deltaY > 0 && m.zoom.to === 0) return;
      mine = e.timeStamp; e.preventDefault(); latestZoom.current(m.zoom.to - e.deltaY * (e.deltaMode ? 0.06 : e.ctrlKey ? 0.012 : 0.0026));
    };
    n.addEventListener("wheel", wheel, { passive: false }); addEventListener("wheel", page, { passive: true, capture: true });
    return () => { n.removeEventListener("wheel", wheel); removeEventListener("wheel", page, true); };
  }, []);

  const spotAt = (x: number, y: number) => {
    const m = machine.current!, b = root.current!.getBoundingClientRect(), v = m.where(), dx = x - b.x - v.mx, dy = y - b.y - v.my, r = Math.hypot(dx, dy) / v.R;
    if (r < RADII.mirror || r > 1) return null;
    const u = v.g.nearest(r, Math.atan2(dy, dx) - v.rot);
    return { ...v.g.spot(u)!, u };
  };
  const says = (s: { index: number; seconds: number } | null) => { if (word.current) word.current.textContent = s ? `${songs[s.index].name} ${clockOf(s.seconds)}` : ""; };
  const over = (e: PointerEvent) => {
    const m = machine.current!, b = root.current!.getBoundingClientRect(), s = spotAt(e.clientX, e.clientY), on = !!s && !(e.target as Element).closest("[data-over]");
    m.finger[0] = e.clientX - b.x; m.finger[1] = e.clientY - b.y; m.touch.to = on ? 1 : 0; says(on ? s : null); m.ask();
  };
  const leave = () => { const m = machine.current!; m.touch.to = 0; says(null); m.ask(); };

  // two fingers bring it closer
  const fingers = useRef(new Map<number, [number, number]>()), pinch = useRef<{ far: number; from: number } | null>(null);
  const apart = () => { const [a, b] = [...fingers.current.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  const touches = {
    onPointerDownCapture(e: PointerEvent) { if (e.pointerType !== "touch") return; fingers.current.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.current.size === 1) pinch.current = null; if (fingers.current.size === 2) { pinch.current = { far: apart(), from: machine.current!.zoom.to }; e.currentTarget.setPointerCapture(e.pointerId); } },
    onPointerMoveCapture(e: PointerEvent) { if (!fingers.current.has(e.pointerId)) return; fingers.current.set(e.pointerId, [e.clientX, e.clientY]); if (pinch.current && fingers.current.size > 1) zoomTo(pinch.current.from + Math.log(apart() / pinch.current.far)); },
    onPointerUpCapture(e: PointerEvent) { fingers.current.delete(e.pointerId); },
    onPointerCancelCapture(e: PointerEvent) { fingers.current.delete(e.pointerId); },
  };

  const down = useDrag<HTMLDivElement>((e) => {
    if ((e.target as Element).closest("[data-over]") || !songs.length) return null;
    const m = machine.current!, n = e.currentTarget, b = n.getBoundingClientRect(), v = m.where(), was = { id: current, seconds: now.getSnapshot() ?? 0 };
    const cx = b.x + v.mx, cy = b.y + v.my, far = Math.hypot(e.clientX - cx, e.clientY - cy);
    if (far > v.R + 8) return null;
    let { clientX: x, clientY: y, timeStamp: t } = e, on = false;
    n.focus({ preventScroll: true }); m.touch.to = 1;
    const head = Math.hypot(e.clientX - cx - v.lx, e.clientY - cy - v.ly) < 24;
    if (head) {
      // the laser goes from turn to turn, and the disc stays as it is
      const start = m.u; let last = 0; n.dataset.held = ""; m.held.head = true; click(0.5); m.ask();
      return {
        move(q) {
          over(q as unknown as PointerEvent); if (pinch.current) return;
          const go = Math.round(((q.clientX - x) * Math.cos(v.angle) + (q.clientY - y) * Math.sin(v.angle)) / v.pp); if (go === last) return;
          last = go; click(0.5); const s = v.g.spot(clamp(start + go, 0, v.g.turns))!; latest.current.onSeek(songs[s.index].id, s.seconds); says(s);
        },
        end(back) { delete n.dataset.held; m.held.head = false; m.ask(); if (back) latest.current.onSeek(was.id, was.seconds); },
      };
    }
    const middle = () => { const q = m.where(); return [b.x + q.mx, b.y + q.my]; };
    return {
      move(q) {
        over(q as unknown as PointerEvent);
        if (pinch.current) { if (on) { on = false; hand.free(1); } ({ clientX: x, clientY: y, timeStamp: t } = q); return; }
        if (!on) { if (Math.hypot(q.clientX - x, q.clientY - y) < 4) return; on = true; n.dataset.held = ""; click(0.4); hand.grab(); }
        const [mx, my] = middle(); hand.turn(turned(mx, my, x, y, q.clientX, q.clientY) * turn, (q.timeStamp - t) / 1000);
        ({ clientX: x, clientY: y, timeStamp: t } = q);
      },
      end(back, when) {
        delete n.dataset.held; if (e.pointerType === "touch") leave();
        if (on) { hand.free(back ? 1 : (when - t) / 1000); if (back) latest.current.onSeek(was.id, was.seconds); return; }
        if (back || pinch.current) return;
        const s = spotAt(x, y);
        if (s) { click(0.6); latest.current.onSeek(songs[s.index].id, s.seconds); if (!latest.current.playing) latest.current.onPlay(true); } else latest.current.onPlay(!latest.current.playing);
      },
    };
  });
  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest("button")) return;
    const m = machine.current!, by = ({ "+": 0.35, "=": 0.35, "-": -0.35 } as Record<string, number>)[e.key];
    if (by) { e.preventDefault(); zoomTo(m.zoom.to + by); } else if (e.key === "0") zoomTo(0); else if (e.key === " " && e.target === e.currentTarget) { e.preventDefault(); onPlay(!playing); }
    const next = ({ PageDown: 1, PageUp: -1 } as Record<string, number>)[e.key]; if (next && songs[i + next]) { e.preventDefault(); e.stopPropagation(); onSeek(songs[i + next].id, 0); }
  };
  return (
    <div ref={root} className={className ? `cut-of ${className}` : "cut-of"} role="group" tabIndex={-1} aria-label={`El surco de ${title}`} data-near={near || undefined} onPointerDown={down} onPointerMove={over} onPointerLeave={leave} onKeyDownCapture={key} {...touches}>
      <div className="cut-hold" aria-hidden="true" /><canvas ref={below} aria-hidden="true" /><canvas ref={above} aria-hidden="true" />
      <Seeker now={now} seconds={songs[i]?.seconds ?? 1} onSeek={(s) => onSeek(current, s)} />
      {blind && <p className="cut-blind">Este navegador no puede dibujar el surco.</p>}
      <div className="cut-over">{children}</div>
      <span ref={word} className="cut-word" aria-hidden="true" />
      <div className="cut-zoom" data-over=""><Key size="compact" icon="zoomin" aria-label="Acercar" onClick={() => zoomTo(machine.current!.zoom.to + 0.6)} /><Key size="compact" icon="zoomout" aria-label="Alejar" onClick={() => zoomTo(machine.current!.zoom.to < 0.75 ? 0 : machine.current!.zoom.to - 0.6)} /></div>
    </div>
  );
}
/** A name upright beside what it names, hollow. */
export const Kana = ({ children, upright = false }: { children: string; upright?: boolean }) => <span className="hollow-of" lang="ja" aria-hidden="true" data-upright={upright || undefined}>{children}</span>;
