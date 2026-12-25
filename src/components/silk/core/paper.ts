// Where what is written goes on the paper. A staff space is the measure of
// everything; what comes out is outlines, so any hand can draw them.
import { MIDDLE, pitchAt, type Score, type Sign } from "./score.ts";
import { SIGNS, type SignName } from "./signs.ts";

export type Print = { sign: SignName; x: number; y: number; sx?: number; sy?: number; soft?: true };
export type HeadAt = { id: string; pitch: number; step: number; staff: number; x: number; y: number; /** Ticks of the whole, and how long it is. */ at: number; len: number; sign: SignName; tied?: true };
type Laid = { index: number; x: number; w: number; at: [tick: number, x: number][] };
export type System = { y: number; h: number; left: number; right: number; bars: Laid[]; /** The top line of each staff. */ staves: number[]; prints: Print[]; heads: HeadAt[]; /** Stems, beams, ties and dots. */ ink: string; /** Bar lines and the lines off the staff. */ thin: string };
export type Page = { systems: System[]; height: number; sp: number };

const wide = (s: SignName, sp: number) => (SIGNS[s][0] / 250) * sp;
const f = (n: number) => n.toFixed(2);
const box = (x: number, y: number, w: number, h: number) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`;
const dot = (x: number, y: number, r: number) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
const flags = (value: number) => Math.max(0, Math.log2(value) - 2);

/** The room a bar asks for, and where each moment of it is. */
function asked(bar: Sign[][], len: number, sp: number): { at: [number, number][]; w: number } {
  const spots = new Map<number, number>();
  for (const e of bar.flat()) if (!e.full) spots.set(e.at, Math.max(spots.get(e.at) ?? 0, Math.min(3, e.heads.filter((h) => h.sign != null).length)));
  const list = [...spots].sort((a, b) => a[0] - b[0]), at: [number, number][] = [];
  let x = sp * 1.3;
  if (!list.length) return { at: [[0, x], [len, sp * 9]], w: sp * 9.5 };
  if (list[0][0] > 0) at.push([0, x]);
  list.forEach(([t, signs], i) => { x += signs * sp * 1.05; at.push([t, x]); x += sp * (1.75 + Math.log2(Math.max(1, ((list[i + 1]?.[0] ?? len) - t) / 6)) * 0.72); });
  at.push([len, x]);
  return { at, w: x + sp * 0.5 };
}

export function page(score: Score, width: number, sp: number, over = 0): Page {
  const grand = score.clefs.length > 1, left = grand ? sp * 1.6 : 1, head = left + sp * (4.4 + Math.abs(score.fifths)) + sp * 0.8, first = sp * 2.6, room = Math.max(sp * 10, width - head - 1);
  const all = score.bars.map((b) => asked(b, score.bar, sp)), lines: number[][] = [[]], need = (l: number[]) => l.reduce((s, i) => s + all[i].w, 0);
  all.forEach((a, i) => { const l = lines.at(-1)!; if (l.length && need(l) + a.w > room - (lines.length === 1 ? first : 0)) lines.push([i]); else l.push(i); });
  // a bar alone at the end looks lost: the line before shares
  const [a, z] = lines.slice(-2);
  while (z && z.length + 1 < a.length && need(z) + all[a.at(-1)!].w <= room) z.unshift(a.pop()!);
  const systems: System[] = [], ties = new Map<string, { x: number; y: number; over: boolean; system: number }>();
  let y = 0;
  lines.forEach((line, n) => {
    const start = head + (n ? 0 : first), space = width - 1 - start, by = Math.min(space / need(line), n + 1 === lines.length && n ? 1.7 : 9);
    let x = start;
    const bars = line.map((i): Laid => { const { at, w } = all[i], lead = Math.min(at[0][1], sp * 1.3), k = (w * by - lead - sp * 0.5) / (w - lead - sp * 0.5), b = { index: i, x, w: w * by, at: at.map(([t, x]): [number, number] => [t, lead + (x - lead) * k]) }; x += b.w; return b; });
    // room over and under each staff for what is written off it
    let end = over;
    const staves = score.clefs.map((clef, s) => {
      let up = 4, down = 4;
      for (const e of line.flatMap((i) => score.bars[i][s])) if (e.heads.length) { const m = MIDDLE[clef], stem = e.value > 1 ? 7 : 1; up = Math.max(up, e.heads.at(-1)!.step - m + (e.up ? stem : 1)); down = Math.max(down, m - e.heads[0].step + (e.up ? 1 : stem)); }
      const top = end + ((up - 4) * sp) / 2 + sp * (s ? 1.8 : 1.2);
      end = top + 4 * sp + ((down - 4) * sp) / 2;
      return top;
    });
    const s: System = { y, h: end + sp * 1.6, left, right: x, bars, staves, prints: [], heads: [], ink: "", thin: "" };
    draw(s, score, sp, n, ties);
    systems.push(s);
    y += s.h;
  });
  return { systems, height: y, sp };
}

const PLACES = { sharp: [38, 35, 39, 36, 33, 37], flat: [34, 37, 33, 36, 32, 35] };
function draw(sys: System, score: Score, sp: number, n: number, ties: Map<string, { x: number; y: number; over: boolean; system: number }>) {
  const { prints, staves, left } = sys, thin = Math.max(1, sp * 0.11), low = staves.at(-1)! + 4 * sp, digits = (v: number, x: number, y: number, size = 1, soft?: true) => { const all = [...String(v)].map((d) => `n${d}` as SignName); let at = x - all.reduce((s, d) => s + wide(d, sp) * size, 0) / 2; for (const d of all) { prints.push({ sign: d, x: at, y, ...(size !== 1 && { sx: size, sy: size }), ...(soft && { soft }) }); at += wide(d, sp) * size; } };
  if (staves.length > 1) prints.push({ sign: "brace", x: left - sp * 1.35, y: low, sx: 3.2, sy: (low - staves[0]) / (4 * sp) });
  sys.thin += box(left, staves[0], thin, low - staves[0]);
  staves.forEach((top, s) => {
    const bass = score.clefs[s] === "bass", sharp = score.fifths > 0, mid = MIDDLE[score.clefs[s]];
    prints.push({ sign: score.clefs[s], x: left + sp * 0.7, y: top + sp * (bass ? 1 : 3) });
    PLACES[sharp ? "sharp" : "flat"].slice(0, Math.abs(score.fifths)).forEach((step, i) => prints.push({ sign: sharp ? "sharp" : "flat", x: left + sp * (4.1 + i * (sharp ? 1 : 0.92)), y: top + 2 * sp - ((step - (bass ? 14 : 0) - mid) * sp) / 2 }));
    if (!n) { const x = left + sp * (5.6 + Math.abs(score.fifths)); digits(score.count, x, top + sp); digits(score.unit, x, top + 3 * sp); }
  });
  sys.bars.forEach((b) => {
    const last = b.index === score.bars.length - 1, x = b.x + b.w;
    if (last) sys.thin += box(x - sp * 0.4, staves[0], sp * 0.4, low - staves[0]) + box(x - sp * 0.9, staves[0], thin, low - staves[0]);
    else sys.thin += box(x - thin, staves[0], thin, low - staves[0]);
    staves.forEach((top, s) => bar(sys, b, score.bars[b.index][s], s, top, MIDDLE[score.clefs[s]], b.index * score.bar, sp, n, ties, digits));
  });
  // what goes on into the next line is tied to the margin
  for (const t of ties.values()) if (t.system === n) sys.ink += tie(t.x, sys.right - thin, t.y, t.over, sp);
}
/** Thin at its ends, full in the middle. */
function tie(a: number, z: number, y: number, over: boolean, sp: number) {
  if (z - a < 2) return "";
  const way = over ? -1 : 1, rise = Math.min(sp * 1.5, sp * 0.55 + (z - a) * 0.05) * 1.33 * way, full = sp * 0.24 * way, k = (z - a) * 0.22;
  return `M${f(a)} ${f(y)}C${f(a + k)} ${f(y + rise)} ${f(z - k)} ${f(y + rise)} ${f(z)} ${f(y)}C${f(z - k)} ${f(y + rise - full)} ${f(a + k)} ${f(y + rise - full)} ${f(a)} ${f(y)}Z`;
}
type Stem = { x: number; from: number; far: number; up: boolean; e: Sign };
function bar(sys: System, b: Laid, line: Sign[], staff: number, top: number, mid: number, t0: number, sp: number, n: number, ties: Map<string, { x: number; y: number; over: boolean; system: number }>, digits: (v: number, x: number, y: number, size?: number, soft?: true) => void) {
  const y = (step: number) => top + 2 * sp - ((step - mid) * sp) / 2, xAt = (t: number) => b.x + b.at.find((a) => a[0] === t)![1], thin = Math.max(1, sp * 0.13), headW = wide("head", sp), stems: Stem[] = [];
  const trios = new Map<number, { a: number; z: number; y: number; up: boolean; beam: boolean }>();
  for (const e of line) {
    const x = e.full ? 0 : xAt(e.at);
    if (e.rest) {
      const sign = `rest${e.value}` as SignName, w = wide(sign, sp), rx = e.full ? b.x + (b.w - w) / 2 : x, ry = top + sp * (e.value === 1 ? 1 : 2);
      sys.prints.push({ sign, x: rx, y: ry, soft: true });
      for (let d = 0; d < e.dots; d++) sys.ink += dot(rx + w + sp * (0.5 + d * 0.5), ry - sp * 0.5, sp * 0.2);
      if (e.trio != null) { const g = trios.get(e.trio) ?? { a: rx, z: rx, y: top - sp * 0.3, up: true, beam: false }; g.z = Math.max(g.z, rx + w); g.beam = false; trios.set(e.trio, g); }
      continue;
    }
    const { heads, up = true } = e, order = heads.map((_, i) => (up ? i : heads.length - 1 - i)), aside: boolean[] = [];
    // two notes a step apart cannot both be on one side of the stem
    order.forEach((i, k) => { const was = order[k - 1]; aside[i] = k > 0 && Math.abs(heads[i].step - heads[was].step) <= 1 && !aside[was]; });
    const far = aside.includes(true), shift = !up && far ? headW : 0, columns: number[] = [];
    for (const h of [...heads].reverse()) {
      if (h.sign == null) continue;
      let c = columns.findIndex((low) => low - h.step >= 6);
      if (c < 0) c = columns.length;
      columns[c] = h.step;
      const sign: SignName = ({ "-2": "flat2", "-1": "flat", 0: "natural", 1: "sharp", 2: "sharp2" } as const)[h.sign as 0]!;
      sys.prints.push({ sign, x: x - shift - sp * 0.25 - wide(sign, sp) - c * sp * 1.05, y: y(h.step) });
    }
    heads.forEach((h, i) => {
      const hx = x + (aside[i] ? (up ? headW - thin : thin - headW) : 0), hy = y(h.step), off = h.step - mid, sign: SignName = e.value === 1 ? "whole" : e.value === 2 ? "half" : "head";
      for (let l = 6; l <= Math.abs(off); l += 2) sys.thin += box(hx - sp * 0.4, y(mid + l * Math.sign(off)) - thin / 2, wide(sign, sp) + sp * 0.8, thin);
      for (let d = 0; d < e.dots; d++) sys.ink += dot(x + headW + (up && far ? headW : 0) + (up && !e.beam && e.value > 4 ? sp * 0.55 : 0) + sp * (0.55 + d * 0.55), hy - (off % 2 ? 0 : sp / 2), sp * 0.2);
      const over = heads.length > 1 ? i * 2 >= heads.length : !up, ty = (o: boolean) => hy + (o ? -0.6 : 0.6) * sp;
      const from = h.tied && ties.get(h.id);
      if (from) { ties.delete(h.id); sys.ink += tie(from.system === n ? from.x : sys.bars[0].x - sp * 0.6, hx + headW * 0.3, ty(from.over), from.over, sp); }
      if (h.tie) ties.set(h.id, { x: hx + headW * 0.75, y: ty(over), over, system: n });
      sys.heads.push({ id: h.id, pitch: h.pitch, step: h.step, staff, x: hx + wide(sign, sp) / 2, y: hy, at: t0 + e.at, len: e.len, sign, ...(h.tied && { tied: true as const }) });
    });
    const lowest = y(heads[0].step), highest = y(heads.at(-1)!.step);
    if (e.value > 1) {
      // an octave past the near head, and never short of the middle
      let end = up ? Math.min(highest - 3.5 * sp, top + 2 * sp) : Math.max(lowest + 3.5 * sp, top + 2 * sp);
      if (flags(e.value) > 2) end += (up ? -1 : 1) * sp * 0.8;
      stems.push({ x: up ? x + headW - thin : x, from: up ? lowest : highest, far: end, up, e });
    }
    if (e.trio != null) { const g = trios.get(e.trio) ?? { a: x, z: x, y: up ? highest - 3.6 * sp : lowest + 3.6 * sp, up, beam: true }; g.z = Math.max(g.z, x + headW); g.y = g.up ? Math.min(g.y, highest - 3.6 * sp) : Math.max(g.y, lowest + 3.6 * sp); g.beam &&= !!e.beam; trios.set(e.trio, g); }
  }
  // one straight line that the stems of a group all reach
  for (const id of new Set(stems.map((s) => s.e.beam))) {
    if (!id) continue;
    const g = stems.filter((s) => s.e.beam === id), a = g[0], z = g.at(-1)!, way = a.up ? -1 : 1, most = Math.max(...g.map((s) => flags(s.e.value))), clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v)), slope = clamp(clamp(z.far - a.far, sp) / Math.max(1, z.x - a.x), 0.18);
    let base = a.far;
    for (const s of g) { const at = base + slope * (s.x - a.x); if ((s.far - at) * way > 0) base += s.far - at; }
    base += way * Math.max(0, most - 2) * sp * 0.6;
    const at = (x: number) => base + slope * (x - a.x), t = -way * sp * 0.5;
    for (let level = 0; level < most; level++) g.forEach((s, i) => {
      if (flags(s.e.value) <= level) return;
      const next = g[i + 1] && flags(g[i + 1].e.value) > level, before = i > 0 && flags(g[i - 1].e.value) > level;
      if (!next && before) return;
      const to = next ? g[i + 1].x + thin : g[i + 1] ? s.x + sp : s.x - sp, l = Math.min(s.x, to), r = Math.max(s.x, to), d = -way * level * sp * 0.75;
      sys.ink += `M${f(l)} ${f(at(l) + d)}L${f(r)} ${f(at(r) + d)}V${f(at(r) + d + t)}L${f(l)} ${f(at(l) + d + t)}Z`;
    });
    for (const s of g) s.far = at(s.x);
  }
  for (const s of stems) {
    sys.ink += box(s.x, Math.min(s.from, s.far), thin, Math.abs(s.from - s.far));
    if (!s.e.beam && s.e.value > 4) sys.prints.push({ sign: `flag${s.e.value}${s.up ? "up" : "down"}` as SignName, x: s.x, y: s.far });
  }
  for (const [k, t] of trios) {
    for (const s of stems) if (s.e.trio === k && s.up === t.up) t.y = t.up ? Math.min(t.y, s.far) : Math.max(t.y, s.far);
    const at = t.y + (t.up ? -0.9 : 0.9) * sp, c = (t.a + t.z) / 2;
    digits(3, c, at, 0.62, true);
    if (!t.beam) { const l = t.a - sp * 0.2, r = t.z + sp * 0.2, hook = t.up ? at : at - sp * 0.6; sys.thin += box(l, at, Math.max(1, c - sp - l), thin) + box(c + sp, at, Math.max(1, r - c - sp), thin) + box(l, hook, thin, sp * 0.6) + box(r - thin, hook, thin, sp * 0.6); }
  }
}

/** Where a moment is. */
export function xOf(p: Page, tick: number): { system: number; x: number } {
  const len = barLen(p);
  let i = Math.floor(tick / len);
  const system = Math.max(0, p.systems.findIndex((s) => s.bars.some((b) => b.index === i))), b = p.systems[system].bars.find((b) => b.index === i) ?? p.systems[system].bars[0], t = tick - i * len, k = Math.max(1, b.at.findIndex((a) => a[0] > t)), [a, z] = [b.at[k - 1], b.at[k]];
  return { system, x: b.x + a[1] + ((z[1] - a[1]) * (t - a[0])) / Math.max(0.01, z[0] - a[0]) };
}
const barLen = (p: Page) => p.systems[0].bars[0].at.at(-1)![0];
/** The moment, the staff and the step under a point of the page. */
export function spot(p: Page, score: Score, x: number, y: number): { tick: number; step: number; staff: number; system: number; pitch: number } {
  const n = Math.max(0, p.systems.findLastIndex((s) => y >= s.y)), s = p.systems[n], b = s.bars.find((b) => x < b.x + b.w) ?? s.bars.at(-1)!, own = y - s.y, half = p.sp / 2;
  const staff = s.staves.reduce((best, top, i) => (Math.abs(top + 4 * half - own) < Math.abs(s.staves[best] + 4 * half - own) ? i : best), 0);
  const step = Math.min(58, Math.max(9, MIDDLE[score.clefs[staff]] - Math.round((own - s.staves[staff] - 4 * half) / half))), mid = wide("head", p.sp) / 2, at = x - b.x - mid;
  let k = b.at.findIndex((a) => a[1] > at);
  if (k < 0) k = b.at.length - 1;
  k = Math.max(1, k);
  const [c, d] = [b.at[k - 1], b.at[k]], share = Math.min(1, Math.max(0, (at - c[1]) / Math.max(0.01, d[1] - c[1])));
  return { tick: b.index * score.bar + Math.min(score.bar - 1, c[0] + (d[0] - c[0]) * share), step, staff, system: n, pitch: pitchAt(step, score.fifths) };
}
