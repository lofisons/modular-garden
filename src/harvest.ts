import type { Played } from "./engine";
import type { Patch, Printed } from "./music";
import { maxPrint } from "./project";

const worklet = `
class GardenTape extends AudioWorkletProcessor {
 constructor(){
   super();this.pos=0;this.left=new Float32Array(4096);this.right=new Float32Array(4096);
 }
 process(inputs){
   const input=inputs[0];
   if(!input?.length)return true;
   const l=input[0],r=input[1]||l;
   if(!this.pos)this.at=currentFrame;
   this.left.set(l,this.pos);this.right.set(r,this.pos);
   this.pos+=l.length;
   if(this.pos===4096){
    this.port.postMessage({at:this.at,left:this.left,right:this.right},[this.left.buffer,this.right.buffer]);
    this.left=new Float32Array(4096);this.right=new Float32Array(4096);this.pos=0;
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
export class Memory {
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
    this.blocks = [];
    this.events = [];
    this.rate = c.sampleRate;
    this.cap = Math.min(historySeconds, 8000000 / this.rate);
    const token = this.token;
    const accept = (block: Block) => {
      if (token !== this.token) return;
      this.blocks.push(block);
      while (this.seconds > this.cap) this.blocks.shift();
    };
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
        tap.port.onmessage = (e) => accept(e.data);
        node.connect(tap).connect(c.destination);
        this.remove = () => {
          tap.port.close();
          node.disconnect(tap);
          tap.disconnect();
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
    tap.onaudioprocess = (e) =>
      accept({
        at: Math.round(e.playbackTime * c.sampleRate),
        left: e.inputBuffer.getChannelData(0).slice(),
        right: e.inputBuffer.getChannelData(1).slice(),
      });
    node.connect(tap).connect(c.destination);
    this.remove = () => {
      tap.onaudioprocess = null;
      node.disconnect(tap);
      tap.disconnect();
    };
  }
  audio(seconds: number) {
    let length = 0;
    const buffers: ArrayBuffer[] = [];
    const target = Math.round(seconds * this.rate);
    for (let i = this.blocks.length - 1; i >= 0 && length < target; i--) {
      const block = this.blocks[i],
        start = Math.max(0, block.left.length - (target - length));
      buffers.push(
        pcmBlock(block.left.subarray(start), block.right.subarray(start)),
      );
      length += block.left.length - start;
    }
    if (!length) throw Error("Aún no hay audio en la memoria.");
    return new Blob([waveHeader(this.rate, length), ...buffers.reverse()], {
      type: "audio/wav",
    });
  }
  // Preserve heard timing across a tempo change by expressing seconds at the current BPM.
  print(bars: number, bpm: number, now = this.endTime): Patch["print"] {
    const seconds = 15 / bpm;
    const start = Math.max(0, now - bars * 16 * seconds);
    const events: Printed[] = [];
    for (const e of this.events) {
      if (!e.audible || e.end <= start || e.at >= now || e.end <= e.at)
        continue;
      const at = (Math.max(start, e.at) - start) / seconds;
      const len = (Math.min(now, e.end) - Math.max(start, e.at)) / seconds;
      if (at >= bars * 16 || len < 0.001) continue;
      events.push({
        at,
        len,
        id: e.id,
        n: e.n,
        v: e.v,
        tune: e.tune,
        decay: e.decay,
      });
    }
    if (!events.length) return;
    if (events.length > maxPrint)
      throw Error("Demasiadas notas. Prueba con menos compases.");
    return { bars, events: events.sort((a, b) => a.at - b.at) };
  }
}
