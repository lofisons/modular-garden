import { guide, pitches, qualities, type Chord, type Kind } from "./roots";

export const extensions = ["6", "M7", "7", "9"] as const;
export type Color = (typeof extensions)[number];
export type Shape = Kind | "Nota" | "Guía";

export function invert(notes: number[], steps: number) {
  const result = [...notes];
  for (let i = 0; i < Math.abs(steps); i++) {
    const moved = steps > 0 ? result.shift()! + 12 : result.pop()! - 12;
    result.push(moved);
    result.sort((a, b) => a - b);
  }
  return result;
}

export function interpret(
  key: number,
  tonic: number,
  scale: number[],
  shape: Shape,
  colors: Color[],
  rotation: number,
): Chord {
  let pitch = key;
  let seventh = false;
  if (shape === "Guía") {
    const distance = (key - tonic + 120) % 12;
    const degree = scale.findLastIndex((n) => n <= distance);
    pitch -= distance - scale[degree];
    const guided = guide(scale, degree);
    shape = guided.kind;
    seventh = guided.maj7;
  }
  const root = pitch % 12;
  if (shape === "Nota")
    return { root, name: pitches[root], notes: [pitch], strum: 0 };
  const tones = [...qualities[shape]];
  const has = (c: Color) => colors.includes(c);
  const major = has("M7") || (has("7") && seventh);
  const minor = has("7") && !seventh;
  if (has("6")) tones.push(9);
  if (minor) tones.push(10);
  if (major) tones.push(11);
  if (has("9")) tones.push(14);
  const suffix =
    shape === "Maj" ? "" : shape === "Min" ? "m" : shape.toLowerCase();
  const number = has("9") ? "9" : "7";
  let label =
    major && minor ? "(7,M7)" : major ? "maj" + number : minor ? number : "";
  if (has("6")) label += label ? "(add6)" : "6";
  if (has("9") && ((!major && !minor) || (major && minor)))
    label += has("6") ? "/9" : "add9";
  return {
    root,
    name: pitches[root] + suffix + label,
    notes: invert(
      tones.map((n) => pitch + n),
      rotation,
    ),
    strum: 0,
  };
}
