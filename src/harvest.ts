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
     this.send();
     this.reset();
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
    if (cut) {
      if (!this.canHear(cut))
        throw Error(
          "Falta audio para ese corte. Prueba con menos compases o elige Libre.",
        );
      const a = Math.round(cut.from * this.rate),
        b = Math.round(cut.to * this.rate);
      const buffers = [waveHeader(this.rate, b - a)];
      let next = a;
      for (const { at, left, right } of this.blocks) {
        if (at >= b) break;
        const start = Math.max(next - at, 0);
        const end = Math.min(b - at, left.length);
        if (start >= end) continue;
        const gap = at + start - next;
        // Hardware can skip a few render quanta when it starts. Lay those
        // silent frames on the same clock instead of shifting every attack.
        if (gap > this.rate * 0.04)
          throw Error(
            "Hubo una pausa en el audio. Elige menos compases o usa Libre.",
          );
        if (gap) buffers.push(new ArrayBuffer(gap * 4));
        buffers.push(
          pcmBlock(left.subarray(start, end), right.subarray(start, end)),
        );
        next = at + end;
      }
      if (next !== b)
        throw Error("Todavía no ha terminado de llegar el audio.");
      return new Blob(buffers, { type: "audio/wav" });
    }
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
