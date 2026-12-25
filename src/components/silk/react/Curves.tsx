// Three curves that are what is heard: the equaliser, the compressor and the
// envelope. What sounds is painted over them in mint, straight from its
// source; what a compressor takes away is obsidian, because no hand moved it.
import { useCallback, useEffect, useRef } from "react";
import { envelopePoints, plotDb, plotHz, plotX, plotY, STAGE_SHARE, type Stages } from "../../lofisounds/core/geometry";
import { bandDb, bandsDb, cuts, hertz, seconds, squeezed, stageTime, type Band, type BandKind, type Squeeze } from "../core/sound.ts";
import { Field } from "./Field.tsx";
import { say } from "../core/words.ts";
import { clamp, type Gesture } from "./value.ts";

/** Something outside React that is read when it says it changed. */
export type Source<T> = { getSnapshot: () => T; subscribe: (listener: () => void) => () => void };
/** Paints from a source, never through React. */
export function usePaint<T, N extends Element>(source: Source<T> | undefined, paint: (node: N, value: T) => void) {
  const node = useRef<N>(null), latest = useRef(paint);
  latest.current = paint;
  useEffect(() => {
    if (!source) return;
    const put = () => { if (node.current) latest.current(node.current, source.getSnapshot()); };
    put();
    return source.subscribe(put);
  }, [source]);
  // drawn again: what it said last is still so
  useEffect(() => { if (source && node.current) latest.current(node.current, source.getSnapshot()); });
  // it may be drawn later than its part, once the plane knows its size
  return useCallback((n: N | null) => { node.current = n; if (n && source) latest.current(n, source.getSnapshot()); }, [source]);
}
const minus = (s: string) => s.replace("-", "−").replace(".", ",");
export const decibels = (db: number) => minus(`${db > 0 ? "+" : ""}${Number(db.toFixed(1))} dB`);

// ---- the equaliser
export const BAND_NAMES: Record<BandKind, string> = { lowcut: "Corte grave", lowshelf: "Graves", bell: "Campana", highshelf: "Agudos", highcut: "Corte agudo" };
const RANGE = 18, Q = { min: 0.3, max: 12 }, qShare = (q: number) => Math.log(q / Q.min) / Math.log(Q.max / Q.min), qAt = (s: number) => Q.min * (Q.max / Q.min) ** clamp(s);
/** The spectrum of what sounds: dB at evenly spaced frequencies up to half of `rate`. */
export type Spectrum = { db: Float32Array; rate: number } | null;
export type EqualizerProps = Gesture<Band[]> & { label: string; value: Band[]; chosen: number; onChoose: (band: number) => void; spectrum?: Source<Spectrum>; height?: number; tones?: readonly string[] };

export function Equalizer({ label, value, chosen, onChoose, spectrum, height = 300, tones, ...gesture }: EqualizerProps) {
  const edit = (bands: Band[], id: string, f: (b: Band) => Partial<Band>) => bands.map((b, i) => (String(i) === id ? { ...b, ...f(b) } : b));
  const drop = (hz: number) => clamp(hz, 20, 20000), gain = (db: number) => clamp(Math.round(db * 10) / 10, -RANGE, RANGE);
  const bars = usePaint<Spectrum, SVGPathElement>(spectrum, (n, s) => {
    if (!s) return n.setAttribute("d", "");
    const { width: w, height: h } = n.ownerSVGElement!.getBoundingClientRect(), bins = s.db.length;
    let d = "";
    for (let x = 2; x < w; x += 5) {
      const a = Math.floor((plotHz((x - 2.5) / w) / s.rate) * 2 * bins), b = Math.max(a + 1, Math.ceil((plotHz((x + 2.5) / w) / s.rate) * 2 * bins));
      let top = -120;
      for (let i = a; i < b && i < bins; i++) top = Math.max(top, s.db[i]);
      const tall = clamp((top + 84) / 72) * h;
      if (tall > 1) d += `M${x} ${h}V${(h - tall).toFixed(1)}`;
    }
    n.setAttribute("d", d);
  });
  const curve = (f: (hz: number) => number, w: number, h: number) => { let d = ""; for (let x = 0; x <= w; x += 3) d += `${x ? "L" : "M"}${x} ${((1 - (f(plotHz(x / w)) + RANGE) / (RANGE * 2)) * h).toFixed(1)}`; return d; };
  return (
    <Field<Band[]>
      className="equalizer" label={label} value={value} height={height} {...gesture} chosen={String(chosen)} onChoose={(id) => onChoose(Number(id))}
      pack={(v) => v.flatMap((b) => [plotX(b.hz), (b.db + RANGE) / (RANGE * 2), qShare(b.q)])}
      unpack={(s, v) => v.map((b, i) => ({ ...b, hz: plotHz(s[i * 3]), db: s[i * 3 + 1] * RANGE * 2 - RANGE, q: qAt(s[i * 3 + 2]) }))}
      points={(v) => v.map((b, i) => ({ id: String(i), x: plotX(b.hz), y: cuts(b.kind) ? 0.5 : (b.db + RANGE) / (RANGE * 2), label: `Banda ${i + 1}, ${BAND_NAMES[b.kind]}`, text: `${hertz(b.hz)}${cuts(b.kind) ? "" : `, ${decibels(b.db)}`}${b.on ? "" : ", apagada"}`, mark: String(i + 1), tone: tones?.[i % tones.length], off: !b.on, way: cuts(b.kind) ? "x" : undefined }))}
      move={(was, id, x, y) => edit(was, id, (b) => ({ hz: drop(plotHz(x)), ...(!cuts(b.kind) && { db: gain(y * RANGE * 2 - RANGE) }) }))}
      step={(v, id, dx, dy, fine) => edit(v, id, (b) => ({ hz: drop(b.hz * 2 ** (dx / (fine ? 48 : 12))), ...(!cuts(b.kind) && { db: gain(b.db + dy * (fine ? 0.1 : 0.5)) }) }))}
      reset={(v, id) => edit(v, id, (b) => ({ db: 0, ...(b.kind === "bell" && { q: 1 }), ...(b.kind === "lowcut" && { hz: 20 }), ...(b.kind === "highcut" && { hz: 20000 }) }))}
      turn={(v, id, by) => edit(v, id, (b) => (b.kind === "bell" ? { q: clamp(b.q * 1.12 ** by, Q.min, Q.max) } : {}))}
      draw={(v, w, h) => {
        const b = v[chosen], total = curve((hz) => bandsDb(v, hz), w, h);
        return <>
          <path ref={bars} className="sounding" />
          {[50, 100, 200, 500, 1000, 2000, 5000, 10000].map((hz) => <g key={hz}><line className="rule" x1={plotX(hz) * w} x2={plotX(hz) * w} y1={0} y2={h} />{(w > 420 || [100, 1000, 10000].includes(hz)) && <text x={plotX(hz) * w + 5} y={h - 8}>{hz >= 1000 ? `${hz / 1000}k` : hz}</text>}</g>)}
          {[-12, -6, 0, 6, 12].map((db) => { const y = (1 - (db + RANGE) / (RANGE * 2)) * h; return <g key={db}><line className={db ? "rule" : "rule zero"} x1={0} x2={w} y1={y} y2={y} /><text x={7} y={y - 5}>{db > 0 ? `+${db}` : minus(String(db))}</text></g>; })}
          {b?.on && <path className="part" d={`${curve((hz) => bandDb(b, hz), w, h)}V${h / 2}H0z`} />}
          <path className="curve under" d={total} /><path className="curve" d={total} />
        </>;
      }}
    />
  );
}

// ---- the compressor
const LOW = -60;
export type CompressorProps = Gesture<Squeeze> & { label: string; value: Squeeze; /** What comes in and what is taken off it, in dB. */ live?: Source<{ input: number; taken: number } | null> };
export function Compressor({ label, value, live, ...gesture }: CompressorProps) {
  const share = (db: number) => plotY(db, LOW, 0), at = (s: number) => plotDb(s, LOW, 0), top = (v: Squeeze) => squeezed(0, v);
  const fit = (v: Squeeze): Squeeze => ({ threshold: clamp(Math.round(v.threshold * 2) / 2, -54, -3), ratio: clamp(Math.round(v.ratio * 10) / 10, 1, 20) });
  const dot = usePaint<{ input: number; taken: number } | null, SVGGElement>(live, (n, v) => {
    const s = n.ownerSVGElement!, w = s.clientWidth || s.getBoundingClientRect().width, h = s.clientHeight || w, on = v && v.input > LOW;
    n.style.visibility = on ? "" : "hidden";
    if (!on) return;
    const x = share(Math.min(0, v.input)) * w, y = (1 - share(Math.min(0, v.input))) * h, out = (1 - share(Math.min(0, v.input) - v.taken)) * h;
    n.children[0].setAttribute("d", `M${x.toFixed(1)} ${y.toFixed(1)}V${out.toFixed(1)}`);
    n.children[1].setAttribute("d", `M${(x - 5).toFixed(1)} ${(out - 5).toFixed(1)}h10v10h-10z`);
  });
  return (
    <Field<Squeeze>
      className="compressor" label={label} value={value} square {...gesture}
      pack={(v) => [share(v.threshold), Math.log(v.ratio) / Math.log(20)]} unpack={(s) => ({ threshold: at(s[0]), ratio: 20 ** clamp(s[1]) })}
      points={(v) => [{ id: "threshold", x: share(v.threshold), y: share(v.threshold), label: "Umbral", text: decibels(v.threshold), way: "x" }, { id: "ratio", x: 1, y: share(top(v)), label: "Ratio", text: `${minus(v.ratio.toFixed(1))} a 1`, way: "y" }]}
      move={(was, id, x, y) => fit(id === "threshold" ? { ...was, threshold: at(x) } : { ...was, ratio: was.threshold / Math.min(-0.01, was.threshold - Math.max(was.threshold * 0.95, at(y))) || 1 })}
      step={(v, id, dx, dy, fine) => { const by = dx + dy; return fit(id === "threshold" ? { ...v, threshold: v.threshold + by * (fine ? 0.5 : 1) } : { ...v, ratio: v.ratio - by * (fine ? 0.1 : 0.5) }); }}
      reset={(v, id) => ({ ...v, ...(id === "threshold" ? { threshold: -24 } : { ratio: 4 }) })}
      draw={(v, w, h) => {
        const x = share(v.threshold) * w, y = (1 - share(v.threshold)) * h, end = (1 - share(top(v))) * h;
        return <>
          {[-48, -36, -24, -12].map((db) => <g key={db}><line className="rule" x1={share(db) * w} x2={share(db) * w} y1={0} y2={h} /><line className="rule" y1={(1 - share(db)) * h} y2={(1 - share(db)) * h} x1={0} x2={w} /><text x={share(db) * w + 4} y={h - 8}>{minus(String(db))}</text></g>)}
          <path className="taken" d={`M${x} ${y}L${w} 0V${end}z`} /><line className="rule zero" x1={0} y1={h} x2={w} y2={0} />
          <path className="curve under" d={`M0 ${h}L${x} ${y}L${w} ${end}`} /><path className="curve" d={`M0 ${h}L${x} ${y}L${w} ${end}`} />
          <g ref={dot} style={{ visibility: "hidden" }}><path className="off" /><path className="on" /></g>
        </>;
      }}
    />
  );
}

// ---- the envelope
export type EnvelopeProps = Gesture<Stages> & { label: string; value: Stages; /** How many seconds a share of a stage is, where the host counts its own. */ time?: (stage: "attack" | "decay" | "release", share: number) => number; /** Where a note is on it: the stage (0 attack, 1 decay, 2 held, 3 release) and how far through. */ live?: Source<{ stage: number; share: number; level: number } | null>; height?: number };
export function Envelope({ label, value, time = (_, share) => stageTime(share), live, height = 260, ...gesture }: EnvelopeProps) {
  const S = STAGE_SHARE, seen = useRef<{ x: number; y: number }[]>([]), PAD = 0.05, across = (x: number) => PAD + (x / (S.attack + S.decay + S.plateau + S.hold + S.release)) * (1 - PAD * 2), up = (y: number) => 0.08 + y * 0.82, full = S.attack + S.decay + S.plateau + S.hold + S.release;
  const dot = usePaint<{ stage: number; share: number; level: number } | null, SVGPathElement>(live, (n, v) => {
    n.style.visibility = v ? "" : "hidden";
    if (!v || !seen.current.length) return;
    const box = n.ownerSVGElement!.getBoundingClientRect(), a = seen.current[v.stage], b = seen.current[v.stage + 1], x = across(a.x + (b.x - a.x) * v.share) * box.width, y = (1 - up(v.level)) * box.height;
    n.setAttribute("d", `M${(x - 5).toFixed(1)} ${(y - 5).toFixed(1)}h10v10h-10z`);
  });
  const names = [say("Ataque", "Attack"), say("Caída y sostén", "Decay and sustain"), say("Soltar", "Release")];
  return (
    <Field<Stages>
      className="envelope" label={label} value={value} height={height} {...gesture}
      pack={(v) => [v.attack, v.decay, v.sustain, v.release]} unpack={(s) => ({ attack: s[0], decay: s[1], sustain: s[2], release: s[3] })}
      points={(v) => { const p = envelopePoints(v); return [{ id: "a", x: across(p[1].x), y: up(1), label: names[0], text: seconds(time("attack", v.attack)), way: "x" as const }, { id: "d", x: across(p[2].x), y: up(v.sustain), label: names[1], text: `${seconds(time("decay", v.decay))}, ${Math.round(v.sustain * 100)} %` }, { id: "r", x: across(p[4].x), y: up(0), label: names[2], text: seconds(time("release", v.release)), way: "x" as const }]; }}
      move={(was, id, x, y) => {
        const p = envelopePoints(was), t = ((x - PAD) / (1 - PAD * 2)) * full;
        return id === "a" ? { ...was, attack: clamp(t / S.attack) } : id === "d" ? { ...was, decay: clamp((t - p[1].x) / S.decay), sustain: clamp((y - 0.08) / 0.82) } : { ...was, release: clamp((t - p[3].x) / S.release) };
      }}
      step={(v, id, dx, dy, fine) => { const k = fine ? 0.01 : 0.04; return id === "a" ? { ...v, attack: clamp(v.attack + (dx + dy) * k) } : id === "d" ? { ...v, decay: clamp(v.decay + dx * k), sustain: clamp(v.sustain + dy * k) } : { ...v, release: clamp(v.release + (dx + dy) * k) }; }}
      draw={(v, w, h) => {
        const p = envelopePoints(v);
        seen.current = p;
        const at = (q: { x: number; y: number }) => `${(across(q.x) * w).toFixed(1)} ${((1 - up(q.y)) * h).toFixed(1)}`, d = "M" + p.map(at).join("L");
        return <>
          {p.slice(1, 4).map((q, i) => <line key={i} className="rule" x1={across(q.x) * w} x2={across(q.x) * w} y1={0} y2={(1 - up(0)) * h} />)}<line className="rule zero" x1={0} x2={w} y1={(1 - up(0)) * h} y2={(1 - up(0)) * h} />
          <path className="part" d={d + "z"} /><path className="curve under" d={d} /><path className="curve" d={d} /><path ref={dot} className="on" style={{ visibility: "hidden" }} />
        </>;
      }}
    />
  );
}

// ---- the XY pad
export type Place = { x: number; y: number };
export type XYProps = Gesture<Place> & { label: string; value: Place; /** What grows across, and up. */ across: string; up: string; format?: (v: Place) => string; /** The way a hand went, played again. */ trace?: readonly Place[]; /** Where that takes it now. */ live?: Source<Place | null>; rest?: Place; onHold?: (held: boolean) => void };
export function XY({ label, value, across, up, format, trace, live, rest = { x: 0.5, y: 0.5 }, onHold, ...gesture }: XYProps) {
  const ghost = usePaint<Place | null, SVGPathElement>(live, (n, v) => {
    n.style.visibility = v ? "" : "hidden";
    if (!v) return;
    const box = n.ownerSVGElement!.getBoundingClientRect();
    n.setAttribute("d", `M${(v.x * box.width - 7).toFixed(1)} ${((1 - v.y) * box.height - 7).toFixed(1)}h14v14h-14z`);
  });
  return (
    <Field<Place>
      className="xy" label={label} value={value} square jump onHold={onHold} {...gesture} pack={(v) => [v.x, v.y]} unpack={(s) => ({ x: s[0], y: s[1] })}
      points={(v) => [{ id: "p", ...v, label: `${across} y ${up.toLowerCase()}`, text: format?.(v) ?? `${Math.round(v.x * 100)}, ${Math.round(v.y * 100)}` }]}
      move={(_, __, x, y) => ({ x, y })} step={(v, _, dx, dy, fine) => { const k = fine ? 0.01 : 0.05; return { x: clamp(v.x + dx * k), y: clamp(v.y + dy * k) }; }} reset={() => rest}
      draw={(v, w, h) => <>
        {[0.25, 0.5, 0.75].map((s) => <g key={s}><line className="rule" x1={s * w} x2={s * w} y1={0} y2={h} /><line className="rule" y1={s * h} y2={s * h} x1={0} x2={w} /></g>)}
        <text x={10} y={h - 11}>{across} →</text><text transform={`translate(20 ${h - 28}) rotate(-90)`}>{up} →</text>
        {!!trace?.length && <path className="trace" d={"M" + trace.map((p) => `${(p.x * w).toFixed(1)} ${((1 - p.y) * h).toFixed(1)}`).join("L")} />}
        <line className="cross" x1={v.x * w} x2={v.x * w} y1={0} y2={h} /><line className="cross" y1={(1 - v.y) * h} y2={(1 - v.y) * h} x1={0} x2={w} />
        <path ref={ghost} className="off ghost" style={{ visibility: "hidden" }} />
      </>}
    />
  );
}
