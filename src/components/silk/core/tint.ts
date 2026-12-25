// A colour by how light it is, how strong and which: OKLCH, where a step looks
// as big wherever it is taken. A screen cannot show them all; `within` says
// how strong one can be.
export type Lch = [light: number, strong: number, hue: number];

const linear = ([L, C, H]: Lch) => {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
};
export const shown = (c: Lch) => linear(c).every((x) => x >= -0.0001 && x <= 1.0001);
/** The strongest a hue can be at that light, on a screen. */
export function within(light: number, hue: number): number {
  let a = 0, b = 0.4;
  for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (shown([light, m, hue])) a = m; else b = m; }
  return a;
}
export const hexed = (c: Lch) => "#" + linear(shown(c) ? c : [c[0], Math.min(c[1], within(c[0], c[2])), c[2]]).map((x) => Math.round(255 * Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))).toString(16).padStart(2, "0")).join("");
export function lch(hex: string): Lch {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, C = Math.hypot(A, B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C < 0.0005 ? 0 : C, C < 0.0005 ? 0 : (((Math.atan2(B, A) * 180) / Math.PI) + 360) % 360];
}
/** What somebody types as a colour: "#f60", "FF6D1F". Null when it is none. */
export function hexOf(text: string): string | null {
  const t = text.trim().replace(/^#/, "").toLowerCase();
  return /^[0-9a-f]{6}$/.test(t) ? "#" + t : /^[0-9a-f]{3}$/.test(t) ? "#" + [...t].map((c) => c + c).join("") : null;
}
