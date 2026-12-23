import { tr } from "./language";
import { midi, render, stems } from "./exports";
import { download } from "./files";
import { totalBars, type Scene } from "./project";

export type Output = "wav" | "mid" | "zip";
export async function exportMusic(
  parts: Scene[],
  title: string,
  format: Output,
  progress: (s: string) => void,
  normalize = false,
) {
  let summary = "";
  if (format === "mid") download(midi(parts), title + ".mid");
  else if (format === "zip")
    download(await stems(parts, progress), title + tr("-pistas.zip"));
  else {
    const { blob, reduction } = await render(parts, undefined, normalize);
    download(blob, title + ".wav");
    if (Math.abs(reduction) >= 0.05)
      summary =
        tr(" · ajuste de pico ") +
        (reduction < 0 ? "+" : "−") +
        Math.abs(reduction).toFixed(1) +
        " dB";
  }
  return (
    format.toUpperCase() + " · " + totalBars(parts) + tr(" compases") + summary
  );
}
