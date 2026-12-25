import { tr } from "./language";
import { BarClock, toStep, type BarCut } from "./barClock";
import type { Played } from "./engine";
import type { Patch, Printed } from "./music";
import { maxPrint, finishPrint } from "./project";

const worklet = `
class GardenTape extends AudioWorkletProcessor {
 constructor() {
   super();
   this.reset();
   this.port.onmessage = () => {
     this.done = true;
     if(this.pos) this.send();
     this.port.postMessage(null);
   };
 }
 reset() {
   this.pos=0;
   this.left=new Float32Array(4096);
   this.right=new Float32Array(4096);
 }
 send(){
   this.sent=true;
   this.port.postMessage(
     {at:this.at,left:this.left,right:this.right,size:this.pos},
     [this.left.buffer,this.right.buffer]
   );
 }
 process(inputs,outputs){
   if(this.done)return false;
   // Browsers disconnect silent inputs, including the count-in. Preserve
   // those frames using the worklet's zeroed output as the silent channel.
   const input=inputs[0];
   const l=input[0]||outputs[0][0], r=input[1]||l;
   if(this.pos && this.at+this.pos!==currentFrame){
     // The first silent quantum can be stamped before the output device
     // opens. Anchor preroll to the first regular callback, never a note.
     if(!this.sent && this.pos===l.length && this.at+this.pos<currentFrame &&
        currentFrame-this.at<sampleRate*.05 && !this.left.some(Boolean) && !this.right.some(Boolean)){
       this.at=currentFrame-this.pos;
     }else{
       this.send();
       this.reset();
     }
   }
   let start=0;
   while(start<l.length){
     if(!this.pos)this.at=currentFrame+start;
     const size=Math.min(4096-this.pos,l.length-start);
     this.left.set(size===l.length?l:l.subarray(start,start+size),this.pos);
     this.right.set(size===r.length?r:r.subarray(start,start+size),this.pos);
     start+=size;
     this.pos+=size;
     if(this.pos===4096){
       this.send();
       this.reset();
     }
   }
   return true;
 }
}
registerProcessor("garden-tape",GardenTape);`;
type Block = { at: number; left: Float32Array; right: Float32Array };
export const historySeconds = 160;
const toPCM = (x: number) =>
  Math.max(-32768, Math.min(32767, Math.round(x * 32767)));

export function waveHeader(rate: number, frames: number) {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const tag = (at: number, text: string) =>
    [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  const int = (at: number, value: number) => view.setUint32(at, value, true);
  tag(0, "RIFF");
  int(4, 36 + frames * 4);
  tag(8, "WAVEfmt ");
  int(16, 16);
  int(20, 0x20001);
  int(24, rate);
  int(28, rate * 4);
  int(32, 0x100004);
  tag(36, "data");
  int(40, 4 * frames);
  return header;
}
export function pcmBlock(left: Float32Array, right: Float32Array, factor = 1) {
  const data = new DataView(new ArrayBuffer(left.length * 4));
  for (let i = 0; i < left.length; i++) {
    data.setInt16(4 * i, toPCM(left[i] * factor), true);
    data.setInt16(4 * i + 2, toPCM(right[i] * factor), true);
  }
  return data.buffer;
}
// A device can report the same currentFrame for a run of quanta, then
// catch up. Port messages are ordered, and each PCM frame is sent once.
// Repair a jump forward only when a later callback confirms its duration.
// A genuinely missing packet must still leave a gap.
function nextAnchor(blocks: readonly Block[], index: number, frame: number) {
  let predicted = frame;
  for (let i = index; i + 1 < blocks.length && predicted - frame < 8192; i++) {
    predicted += blocks[i].left.length;
    if (blocks[i + 1].at === predicted) return i + 1;
  }
  return index;
}

export function captureWave(
  blocks: readonly Block[],
  rate: number,
  from: number,
  to: number,
) {
  if (from >= to || !blocks.length)
    throw Error(tr("Aún no hay audio en la memoria."));
  const frames = to - from;
  const pcm = new DataView(new ArrayBuffer(frames * 4));
  let head = from,
    lost = 0;
  const missing: [number, number][] = [];
  let expected = blocks[0].at,
    anchor = 0;
  for (let i = 0; i < blocks.length; i++) {
    const { at, left, right } = blocks[i];
    if (i >= anchor && expected < at) anchor = nextAnchor(blocks, i, expected);
    const origin = i < anchor ? expected : Math.max(at, expected);
    expected = origin + left.length;
    if (origin >= to) break;
    const begin = Math.max(head, origin),
      end = Math.min(to, origin + left.length);
    if (begin >= end) continue;
    if (begin > head) missing.push([head - from, begin - from]);
    for (let j = begin; j < end; j++) {
      const out = (j - from) * 4;
      pcm.setInt16(out, toPCM(left[j - origin]), true);
      pcm.setInt16(out + 2, toPCM(right[j - origin]), true);
    }
    head = end;
  }
  if (head < to) missing.push([head - from, frames]);
  // Leave genuinely missing frames silent. Two milliseconds of ramp at
  // the edges avoid a click. Never change the stored take or shift time.
  const span = Math.max(1, Math.round(rate * 0.002));
  function taper(edge: number, dir: 1 | -1) {
    for (let k = 0; k < span; k++) {
      const index = edge + dir * k;
      if (index < 0 || index >= frames) break;
      const gain = 0.5 - 0.5 * Math.cos((Math.PI * k) / span);
      for (let c = 0; c < 2; c++) {
        const offset = index * 4 + c * 2;
        pcm.setInt16(
          offset,
          Math.round(pcm.getInt16(offset, true) * gain),
          true,
        );
      }
    }
  }
  for (const [a, b] of missing) {
    lost += b - a;
    taper(a - 1, -1);
    taper(b, 1);
  }
  if (lost === frames)
    throw Error(tr("No hay audio en ese tramo. Elige otro corte."));
  return {
    blob: new Blob([waveHeader(rate, frames), pcm], { type: "audio/wav" }),
    missingMs: Math.ceil((lost * 1000) / rate),
  };
}

export class Memory {
  clock = new BarClock();
  private blocks: Block[] = [];
  private rate = 44100;
  private token = 0;
  private events: Played[] = [];
  private recent = new Set<Played>();
  private endTime = 0;
  private cap = historySeconds;
  private remove?: () => void;
  get seconds() {
    const a = this.blocks[0],
      b = this.blocks.at(-1);
    return a && b ? (b.at + b.left.length - a.at) / this.rate : 0;
  }
  get recorded() {
    return this.events.length;
  }
  add(e: Played) {
    this.events.push(e);
    if (e.audible) this.recent.add(e);
    if (this.recent.size > 512) this.active(e.at - 2);
    if (this.events.length > maxPrint * 2) this.events.splice(0, 2048);
    if (this.events.length % 128 === 0)
      this.events = this.events.filter((v) => v.end > e.at - this.cap);
  }
  /** What sounds now and what is already scheduled. */
  known(): Iterable<Played> {
    return this.recent;
  }
  active(now: number) {
    const found: Played[] = [];
    // Future notes can already be scheduled and held notes may outlive an entire bar.
    for (const e of this.recent) {
      if (e.end <= now) this.recent.delete(e);
      else if (e.at <= now && e.audible) found.push(e);
    }
    return found;
  }
  close(now: number) {
    this.remove?.();
    this.remove = undefined;
    this.token++;
    this.endTime = now;
    this.recent.clear();
    for (const e of this.events) e.end = Math.min(e.end, now);
  }
  async connect(c: AudioContext, node: AudioNode) {
    this.close(0);
    this.clock = new BarClock();
    this.blocks = [];
    this.events = [];
    this.rate = c.sampleRate;
    this.cap = Math.min(historySeconds, 8000000 / this.rate);
    const token = this.token;
    const blocks = this.blocks;
    const accept = (block: Block & { size?: number }) => {
      if (this.blocks !== blocks) return;
      const received = block.size ?? block.left.length;
      // On Stop accept just the last fraction of the worklet's buffer up to
      // the transport boundary. A later session has its own blocks array.
      const length =
        token === this.token
          ? received
          : Math.min(received, Math.round(this.endTime * this.rate) - block.at);
      if (length <= 0) return;
      if (length < block.left.length) {
        block.left = block.left.subarray(0, length);
        block.right = block.right.subarray(0, length);
      }
      this.blocks.push(block);
      while (this.seconds > this.cap) this.blocks.shift();
    };
    // On WebKit an offline reload can start a suspended context. Loading
    // the processor while the device is opening can stall both threads.
    // Player resumes from the original gesture. A stop must also release us.
    if (c.state !== "running") {
      await new Promise<void>((resolve) => {
        const ready = () => {
          if (c.state !== "running" && c.state !== "closed") return;
          c.removeEventListener("statechange", ready);
          resolve();
        };
        c.addEventListener("statechange", ready);
        ready();
      });
      if (token !== this.token || c.state === "closed") return;
    }
    if (c.audioWorklet) {
      const url = URL.createObjectURL(
        new Blob([worklet], { type: "text/javascript" }),
      );
      try {
        await c.audioWorklet.addModule(url);
        if (token !== this.token) return;
        const tap = new AudioWorkletNode(c, "garden-tape", {
          channelCount: 2,
          channelCountMode: "explicit",
          outputChannelCount: [2],
        });
        let done = false;
        const end = () => {
          if (done) return;
          done = true;
          tap.port.close();
          node.disconnect(tap);
          tap.disconnect();
        };
        tap.port.onmessage = (e) => (e.data ? accept(e.data) : end());
        node.connect(tap).connect(c.destination);
        this.remove = () => {
          tap.port.postMessage("stop");
          // A suspended context may never deliver another message.
          setTimeout(end, 120);
        };
        return;
      } catch {
        /* Some local-file hosts don't support loading a worklet from a blob. */
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    if (token !== this.token || !c.createScriptProcessor) return;
    const tap = c.createScriptProcessor(4096, 2, 2);
    // playbackTime is the future output buffer, not the first input
    // frame. Clock the input from the instant the tap was connected.
    let frame = Math.round(c.currentTime * c.sampleRate);
    tap.onaudioprocess = (e) => {
      const left = e.inputBuffer.getChannelData(0).slice();
      accept({
        at: frame,
        left,
        right: e.inputBuffer.getChannelData(1).slice(),
      });
      frame += left.length;
    };
    node.connect(tap).connect(c.destination);
    this.remove = () => {
      tap.onaudioprocess = null;
      node.disconnect(tap);
      tap.disconnect();
    };
  }
  lastBars(count: number, now = this.endTime) {
    return this.clock.cut(count, now, now - this.cap);
  }
  canHear(cut: BarCut) {
    const first = this.blocks[0],
      last = this.blocks.at(-1);
    return (
      !!first &&
      !!last &&
      first.at <= Math.round(cut.from * this.rate) &&
      last.at + last.left.length >= Math.round(cut.to * this.rate)
    );
  }
  audio(seconds: number, cut?: BarCut) {
    const first = this.blocks[0],
      last = this.blocks.at(-1);
    if (cut && !this.canHear(cut))
      throw Error(
        tr("Falta audio para ese corte. Prueba con menos compases o elige Libre."),
      );
    if (!first || !last) throw Error(tr("Aún no hay audio en la memoria."));
    const to = cut
      ? Math.round(cut.to * this.rate)
      : last.at + last.left.length;
    const from = cut
      ? Math.round(cut.from * this.rate)
      : Math.max(first.at, to - Math.round(seconds * this.rate));
    return captureWave(this.blocks, this.rate, from, to);
  }
  // Preserve heard timing across a tempo change by expressing seconds at the current BPM.
  print(
    bars: number,
    bpm: number,
    now = this.endTime,
    cut?: BarCut,
  ): Patch["print"] {
    if (cut) {
      bars = cut.bars;
      now = cut.to;
    }
    const seconds = 15 / bpm;
    const start = cut?.from ?? Math.max(0, now - bars * 16 * seconds);
    const events: Printed[] = [];
    for (const e of this.events) {
      if (!e.audible || e.end <= start || e.at >= now || e.end <= e.at)
        continue;
      const at = cut
        ? toStep(cut, e.at)
        : (Math.max(start, e.at) - start) / seconds;
      const len = cut
        ? toStep(cut, e.end) - at
        : (Math.min(now, e.end) - Math.max(start, e.at)) / seconds;
      if (at >= bars * 16 || len < 0.001) continue;
      events.push({
        at,
        len: Math.min(bars * 16, len),
        id: e.id,
        n: e.n,
        v: e.v,
        tune: e.tune,
        decay: e.decay,
      });
    }
    if (!events.length) return;
    return finishPrint(events, bars);
  }
}
