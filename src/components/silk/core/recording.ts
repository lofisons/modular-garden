// A recording as it is made. It listens all the time, so that a level shows
// before anything is kept; between start and stop it keeps what it hears.
import { read, type Reading } from "./meter.ts";

/** What was kept: each side, or one alone, and both mixed. */
export type Taken = { sides: Float32Array[]; data: Float32Array; rate: number };
/** Outlines a second. */
export const PACE = 50;

const joined = (chunks: Float32Array[], from: number, to: number) => {
  const out = new Float32Array(Math.max(0, to - from));
  let at = -from;
  for (const c of chunks) { const a = Math.max(0, -at), b = Math.min(c.length, out.length - at); if (b > a) out.set(c.subarray(a, b), at + a); at += c.length; }
  return out;
};

export class Recording {
  readonly rate: number;
  /** It is keeping what it hears. */
  on = false;
  /** The highest of each fiftieth of a second: of what is kept, and of the last moment heard. Over 1 it was too much. */
  kept: number[] = [];
  heard: number[] = [];
  private now: Reading = { levels: [-120, -120], rms: [-120, -120], phase: 0 };
  private ears = new Set<() => void>();
  private chunks: Float32Array[][] = [[], []];
  private n = 0;
  private skip = 0;
  private top = 0;
  private count = 0;
  private stay: number;
  private two = false;
  constructor(rate: number, memory = 8) { this.rate = rate; this.stay = memory * PACE; }
  getSnapshot = () => this.now;
  subscribe = (f: () => void) => { this.ears.add(f); return () => void this.ears.delete(f); };
  get seconds() { return Math.max(0, this.n - this.skip) / this.rate; }
  /** `late`: how much later than it was played the sound arrives, in seconds. It is taken off the start. */
  start(late = 0) { this.on = true; this.kept = []; this.chunks = [[], []]; this.n = 0; this.two = false; this.skip = Math.round(late * this.rate); this.top = this.count = 0; this.tell(); }
  /** Null when there was nothing yet. */
  stop(): Taken | null {
    if (!this.on) return null;
    this.on = false;
    const sides = (this.two ? this.chunks : this.chunks.slice(0, 1)).map((c) => joined(c, this.skip, this.n)), [l, r] = sides;
    this.chunks = [[], []];
    this.tell();
    return l.length ? { sides, data: r ? l.map((v, i) => (v + r[i]) / 2) : l, rate: this.rate } : null;
  }
  push(l: Float32Array, r?: Float32Array) {
    const each = Math.round(this.rate / PACE);
    if (this.on) {
      this.chunks[0].push(l.slice());
      this.chunks[1].push((r ?? l).slice());
      this.two ||= !!r;
    }
    for (let i = 0; i < l.length; i++) {
      const v = Math.max(Math.abs(l[i]), r ? Math.abs(r[i]) : 0);
      if (v > this.top) this.top = v;
      if (++this.count < each) continue;
      this.heard.push(this.top);
      if (this.heard.length > this.stay) this.heard.shift();
      if (this.on && this.n + i >= this.skip) this.kept.push(this.top);
      this.top = this.count = 0;
    }
    if (this.on) this.n += l.length;
    this.now = read(l, r ?? l);
    this.tell();
  }
  private tell() { for (const f of this.ears) f(); }
}

/** The outline of a finished sound, `count` tall ones from its start to its end. */
export function peaksOf(data: ArrayLike<number>, count: number): number[] {
  return Array.from({ length: count }, (_, k) => { let top = 0; const a = Math.floor((k * data.length) / count), b = Math.floor(((k + 1) * data.length) / count); for (let i = a; i < b; i++) top = Math.max(top, Math.abs(data[i])); return top; });
}

/** The host may have let go of the node first. */
const loose = (node: AudioNode, from: AudioNode) => { try { node.disconnect(from); } catch { /* it was already */ } };
/** Everything that goes through a node, as it goes. It gives back how to stop. */
export async function capture(ctx: AudioContext, node: AudioNode, hear: (l: Float32Array, r: Float32Array) => void): Promise<() => void> {
  try {
    const code = `registerProcessor("silk-capture",class extends AudioWorkletProcessor{constructor(){super();this.b=[new Float32Array(512),new Float32Array(512)];this.n=0;this.on=true;this.port.onmessage=()=>{this.on=false}}process([i]){if(!i.length)i=[new Float32Array(128)];const l=i[0],r=i[1]||l;this.b[0].set(l,this.n);this.b[1].set(r,this.n);this.n+=l.length;if(this.n>=512){this.port.postMessage([this.b[0].slice(),this.b[1].slice()]);this.n=0}return this.on}})`;
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
    const w = new AudioWorkletNode(ctx, "silk-capture", { numberOfOutputs: 0 });
    w.port.onmessage = (e) => hear(e.data[0], e.data[1]);
    node.connect(w);
    return () => { w.port.onmessage = null; w.port.postMessage(0); loose(node, w); };
  } catch {
    // where a page may not load one of those, the old way
    const p = ctx.createScriptProcessor(1024, 2, 2);
    p.onaudioprocess = (e) => hear(e.inputBuffer.getChannelData(0), e.inputBuffer.getChannelData(1));
    node.connect(p).connect(ctx.destination);
    return () => { p.onaudioprocess = null; loose(node, p); p.disconnect(); };
  }
}
