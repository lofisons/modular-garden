import { zonesOf } from "./bank";
export const sounds = [
  "VCO",
  "Junco",
  "Cristal",
  "Bruma",
  "Madera",
  "Cinta",
  "Fieltro",
  "Cajita",
  "Lana",
  "Fuelle",
  "Hondo",
  "Riel",
  "Latido",
  "Turbina",
  "Farol",
  "Muro",
  "Filamento",
  "Acero",
  "Ocaso",
  "Casete",
  "Velo",
  "Herrumbre",
  "Gamuza",
  "Alba",
  "Brasa",
  "Carrete",
  "Vibra",
  "Panal",
  "Alambre",
  "Resina",
  "Capilla",
  "Fosa",
  "Neblina",
  "Escarcha",
  "Astro",
  "Trole",
  "Linterna",
  "Espina",
  "Rizoma",
] as const;
export type Timbre = (typeof sounds)[number];
export const original: Timbre[] = ["VCO", "VCO", "VCO", "VCO", "VCO"];
export const house: Timbre[] = ["Junco", "Cinta", "Madera", "VCO", "Bruma"];
export const descriptions = [
  "Onda del oscilador. El bajo y Aire parten de una senoide.",
  "Piano eléctrico con láminas. Los golpes fuertes excitan más armónicos.",
  "Campana FM. El brillo cae más rápido que la fundamental.",
  "Dos osciladores ligeramente separados y un filtro suave.",
  "Cuerda pulsada con cuerpo grave y ataque corto.",
  "Teclas cálidas con una oscilación lenta de afinación.",
  "Piano con fieltro entre el martillo y la cuerda. Oscuro y cercano.",
  "Caja de música. Una lámina pequeña que brilla al golpe y se queda sonando.",
  "Cuerdas suaves. Dos arcos que se separan y se juntan despacio.",
  "Armonio de fuelle, con una segunda lámina una octava arriba.",
  "Bajo profundo y redondo. Casi todo es fundamental.",
  "Bajo metálico que muerde al principio y se queda firme.",
  "Sintetizador pulsante, claro y con filo.",
  "Bajo ancho y rugoso, para dejarlo sostenido.",
  "Sintetizador nocturno, brillante y con aire.",
  "Pared de sierras. Llena todo el espacio.",
  "Voz eléctrica delgada que se enciende poco a poco.",
  "Golpe brillante de metal pulido.",
  "Colchón cálido que se abre despacio.",
  "Teclas con el vaivén y el polvo de una cinta vieja.",
  "Colchón muy suave, casi sin ataque.",
  "Teclas gastadas, con grano y poco brillo.",
  "Piano apagado y cercano, de martillo blando.",
  "Colchón luminoso, abierto en los agudos.",
  "Piano eléctrico tibio, que se apaga lento.",
  "Cuerdas de cinta, con una afinación que respira.",
  "Láminas de vibráfono con un trémolo leve.",
  "Pluck dulce y corto, con un eco de madera.",
  "Cuerda fina pulsada, brillante al inicio.",
  "Pad espeso, de color ámbar.",
  "Órgano de una sala pequeña.",
  "Fondo oscuro y ancho, para notas largas.",
  "Aire con tono. Más textura que nota.",
  "Pad frío, con cristales en los agudos.",
  "Campanas lejanas que se quedan flotando.",
  "Acorde eléctrico de ciudad, con vibración lenta.",
  "Tono claro que gira alrededor de la nota.",
  "Bajo corto y seco, con punta.",
  "Bajo grave que se extiende por debajo de todo.",
];
/** Struck or blown: they speak sooner than a tape or a pad. */
export const quick: Partial<Record<Timbre, number>> = {
  Madera: 0.16,
  Junco: 0.32,
  Cristal: 0.32,
  Fieltro: 0.32,
  Cajita: 0.16,
};
/** A recorded sound that dies by itself was struck. */
export const haste = (t: Timbre) =>
  quick[t] ?? (zonesOf(t)?.every((z) => !z.loop) ? 0.16 : 0.95);
/** The first ones are made while they sound. The rest are recorded. */
export const recordedFrom = sounds.indexOf("Hondo");

export function voicesFor(c: BaseAudioContext) {
  const cache = new Map<Timbre, PeriodicWave>();
  function wave(name: Timbre, harmonics: number[]) {
    if (!cache.has(name))
      cache.set(
        name,
        c.createPeriodicWave(
          new Float32Array(harmonics.length),
          new Float32Array(harmonics),
        ),
      );
    return cache.get(name)!;
  }
  // Each note owns its modulators and turns them off with its carrier. No global timer or sample library.
  return function color(
    osc: OscillatorNode,
    at: number,
    output: GainNode,
    name: Timbre,
    strength: number,
  ) {
    const freq = osc.frequency.value;
    const extra: OscillatorNode[] = [];
    const start = (ratio: number) => {
      const n = c.createOscillator();
      n.frequency.value = freq * ratio;
      n.start(at);
      extra.push(n);
      return n;
    };
    const v = Math.max(0.04, Math.min(1, strength));
    if (name === "VCO") osc.connect(output);
    if (name === "Cajita") {
      // A tine held at one end: its second mode is 6.27 times the first.
      osc.setPeriodicWave(wave(name, [0, 0.6, 1, 0.03, 0.1]));
      const mod = start(6.27),
        amount = c.createGain(),
        damper = c.createGain();
      amount.gain.setValueAtTime(freq * 2.7 * v ** 1.4, at);
      amount.gain.setTargetAtTime(freq * 0.02, at + 0.002, 0.045);
      mod.connect(amount).connect(osc.frequency);
      damper.gain.setValueAtTime(1.5, at);
      damper.gain.setTargetAtTime(0.05, at + 0.005, 0.85);
      osc.connect(damper).connect(output);
    }
    if (name === "Fieltro") {
      const table = wave(name, [0, 1, 0.36, 0.13, 0.07, 0.03, 0.015]);
      osc.setPeriodicWave(table);
      const blend = c.createGain(),
        lpf = c.createBiquadFilter(),
        damper = c.createGain();
      blend.gain.value = 0.66;
      lpf.frequency.setValueAtTime(freq * (2 + 2.6 * v), at);
      lpf.frequency.setTargetAtTime(freq * 1.45, at, 0.26);
      damper.gain.setValueAtTime(1.45, at);
      damper.gain.setTargetAtTime(0.2, at + 0.005, 1.1);
      const twin = start(1.0011);
      twin.setPeriodicWave(table);
      osc.connect(blend);
      twin.connect(blend).connect(lpf).connect(damper).connect(output);
    }
    if (name === "Lana") {
      const table = wave(name, [0, 1, 0.5, 0.27, 0.13, 0.09, 0.05, 0.02]);
      osc.setPeriodicWave(table);
      const blend = c.createGain(),
        lpf = c.createBiquadFilter(),
        depth = c.createGain();
      blend.gain.value = 0.68;
      lpf.frequency.value = Math.min(16000, freq * (1.8 + 0.9 * v));
      const twin = start(1.0046),
        sway = start(0.23 / freq);
      twin.setPeriodicWave(table);
      depth.gain.value = 6;
      sway.connect(depth).connect(osc.detune);
      osc.connect(blend);
      twin.connect(blend).connect(lpf).connect(output);
    }
    if (name === "Fuelle") {
      const table = wave(name, [0, 1, 0.42, 0.36, 0.17, 0.14, 0.06, 0.04]);
      osc.setPeriodicWave(table);
      const blend = c.createGain(),
        high = c.createGain(),
        lpf = c.createBiquadFilter();
      blend.gain.value = 0.95;
      high.gain.value = 0.3;
      lpf.frequency.value = Math.min(16000, freq * (2.6 + 1.4 * v));
      const twin = start(2.0035);
      twin.setPeriodicWave(table);
      osc.connect(blend);
      twin.connect(high).connect(blend);
      blend.connect(lpf).connect(output);
    }
    if (name === "Junco" || name === "Cristal") {
      const reed = name === "Junco";
      if (reed) osc.setPeriodicWave(wave(name, [0, 1, 0.13, 0.09, 0.02, 0.01]));
      const mod = start(reed ? 1.998 : 3.51),
        amount = c.createGain();
      amount.gain.setValueAtTime(freq * (reed ? 0.48 : 1.65) * v ** 1.65, at);
      amount.gain.setTargetAtTime(
        freq * (reed ? 0.024 : 0.003),
        at + 0.003,
        reed ? 0.085 : 0.22,
      );
      mod.connect(amount).connect(osc.frequency);
      const damper = c.createGain();
      damper.gain.setValueAtTime(reed ? 1.3 : 1.15, at);
      damper.gain.setTargetAtTime(
        reed ? 0.24 : 0.06,
        at + 0.005,
        reed ? 1.4 : 0.7,
      );
      osc.connect(damper).connect(output);
    }
    if (name === "Madera") {
      osc.setPeriodicWave(
        wave(
          name,
          [0, 1, 0.38, 0.17, 0.1, 0.13, 0.07, 0.025, 0.04, 0.024, 0.02],
        ),
      );
      const lpf = c.createBiquadFilter();
      lpf.frequency.setValueAtTime(Math.min(15000, freq * (7 + 10 * v)), at);
      lpf.frequency.setTargetAtTime(freq * 2.35, at, 0.065);
      osc.frequency.setValueAtTime(freq * 1.014, at);
      osc.frequency.exponentialRampToValueAtTime(freq, at + 0.039);
      osc.connect(lpf).connect(output);
    }
    if (name === "Bruma" || name === "Cinta") {
      const mist = name === "Bruma";
      const table = wave(
        name,
        mist
          ? [0, 1, 0.49, 0.32, 0.18, 0.145, 0.13, 0.1, 0.09, 0.07, 0.04]
          : [0, 1, 0.22, 0.32, 0.07, 0.08, 0.03, 0.028, 0.02],
      );
      osc.setPeriodicWave(table);
      const blend = c.createGain(),
        lpf = c.createBiquadFilter();
      lpf.frequency.value = Math.min(
        16000,
        mist ? freq * (3 + v) : freq * (4 + 3 * v),
      );
      blend.gain.value = mist ? 0.72 : 1.05;
      osc.connect(blend).connect(lpf).connect(output);
      if (mist) {
        const twin = start(1.0038);
        twin.setPeriodicWave(table);
        twin.connect(blend);
      } else {
        const sway = start((0.43 + 0.2 * v) / freq),
          depth = c.createGain();
        depth.gain.value = 4.5;
        sway.connect(depth).connect(osc.detune);
      }
    }
    return (time: number) => extra.forEach((n) => n.stop(time));
  };
}
