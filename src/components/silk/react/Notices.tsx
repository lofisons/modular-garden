// What the app says by itself: a notice that leaves on its own, and how far a
// long thing has got. Nothing here is eased: a bar is where the work is.
import { Progress as P, ProgressIndicator, ProgressTrack } from "@ui-sdk/react/progress";
import { createToaster, Toast, ToastAction, ToastClose, ToastDescription, ToastRegion, ToastTitle } from "@ui-sdk/react/toast";
import { say } from "../core/words.ts";
import { Glyph } from "./Glyph.tsx";

/** `tell("Quitaste Bruma", { action: { label: "Deshacer", onAction } })` */
export const tell = createToaster({ duration: 6000 });
export const Notices = () => (
  <ToastRegion toaster={tell} className="notices" aria-label={say("Avisos", "Notices")}>
    {() => <Toast className="notice"><div className="words"><ToastTitle /><ToastDescription className="small-of" /></div><ToastAction className="notice-act" /><ToastClose className="wipe" aria-label={say("Cerrar el aviso", "Close the notice")}><Glyph name="close" /></ToastClose></Toast>}
  </ToastRegion>
);

/** `value` 0 to 1, or null while nobody knows how long: then the hatch walks. */
export const Progress = ({ label, value, note, legend = true }: { label: string; value: number | null; note?: string; legend?: boolean }) => (
  <P className="progress" aria-label={label} value={value == null ? null : Math.round(value * 100)}>
    {legend && <span className="over-of"><span className="legend">{label}</span><span className="count-of">{note ?? (value == null ? "" : `${Math.round(value * 100)} %`)}</span></span>}
    <ProgressTrack className="bar-of"><ProgressIndicator className="bar-ink" style={{ width: value == null ? "100%" : `${value * 100}%` }} /></ProgressTrack>
  </P>
);
