// What stops the page for a moment: a dialog, a question, and the list of
// everything that can be done. Behind them the page is covered by a screen of
// dots, not by a blur.
import type { ReactNode } from "react";
import { AlertDialog, AlertDialogBackdrop, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, createConfirm } from "@ui-sdk/react/alert-dialog";
import { Command, CommandEmpty, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandItemText, CommandList, CommandShortcut } from "@ui-sdk/react/command";
import { Dialog as D, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@ui-sdk/react/dialog";
import type { GlyphName } from "../core/glyphs.ts";
import { say } from "../core/words.ts";
import { Glyph } from "./Glyph.tsx";
import { Key } from "./Key.tsx";
import { Marker } from "./Popup.tsx";

export type DialogProps = { title: string; note?: string; open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode; /** Its keys: the safe one first, the answer last. */ foot?: ReactNode; size?: "small" | "normal" | "wide"; /** While it works it can't be closed by accident. */ busy?: boolean; className?: string };
export const Dialog = ({ title, note, open, onOpenChange, children, foot, size = "normal", busy, className }: DialogProps) => (
  <D open={open} onOpenChange={onOpenChange} dismissible={!busy}>
    <DialogBackdrop className="screen-of" />
    <DialogContent className={`sheet dialog ${size} ${className ?? ""}`}>
      <header className="dialog-head"><div><DialogTitle className="title-of">{title}</DialogTitle>{note && <DialogDescription className="hint-under">{note}</DialogDescription>}</div><DialogClose render={<Key voice="quiet" size="compact" icon="close" aria-label={say("Cerrar", "Close")} disabled={busy} />} /></header>
      <div className="dialog-body">{children}</div>
      {foot && <footer className="dialog-foot">{foot}</footer>}
    </DialogContent>
  </D>
);

/** Before what cannot be undone: `if (await ask({ … }))`. One `Asking` near the root shows it. */
type Question = { title: string; note: string; yes: string; no?: string; danger?: boolean };
export const ask = createConfirm<Question>();
export const Asking = () => (
  <AlertDialog controller={ask.controller}>
    <AlertDialogBackdrop className="screen-of" />
    <AlertDialogContent className="sheet dialog small">
      {({ payload: q }: { payload?: Question | null }) => q && <>
        <header className="dialog-head"><div><AlertDialogTitle className="title-of">{q.title}</AlertDialogTitle><AlertDialogDescription className="hint-under">{q.note}</AlertDialogDescription></div></header>
        <footer className="dialog-foot"><AlertDialogClose render={<Key voice="quiet" />}>{q.no ?? say("Cancelar", "Cancel")}</AlertDialogClose><AlertDialogClose value="confirm" render={<Key voice={q.danger ? "danger" : "primary"} />}>{q.yes}</AlertDialogClose></footer>
      </>}
    </AlertDialogContent>
  </AlertDialog>
);

export type CommandsGroup = { name: string; items: { id: string; label: string; icon?: GlyphName; shortcut?: string; note?: string; /** Other words for it. */ words?: string[]; disabled?: boolean; act: () => void }[] };
/** Everything that can be done, by its name. */
export function Commands({ open, onOpenChange, groups, label = "¿Qué quieres hacer?" }: { open: boolean; onOpenChange: (open: boolean) => void; groups: readonly CommandsGroup[]; label?: string }) {
  const many = groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <D open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="screen-of" />
      <DialogContent className="sheet dialog palette">
        <DialogTitle className="unseen">Comandos</DialogTitle>
        <Command>
          <div className="ask-of"><Glyph name="search" /><CommandInput aria-label={label} placeholder={label} /><DialogClose render={<Key voice="quiet" size="compact" icon="close" aria-label={say("Cerrar", "Close")} />} /></div>
          <CommandList className="results"><Marker />
            {groups.map((g) => <CommandGroup key={g.name}><CommandGroupLabel className="legend">{g.name}</CommandGroupLabel>{g.items.map((i) => (
              <CommandItem key={i.id} value={i.id} label={i.label} keywords={i.words} disabled={i.disabled} className="row-of" shortcut={i.shortcut} onSelect={() => { onOpenChange(false); i.act(); }}>
                <span className="sign-of">{i.icon && <Glyph name={i.icon} />}</span><span className="words"><CommandItemText>{i.label}</CommandItemText>{i.note && <small>{i.note}</small>}</span>{i.shortcut && <CommandShortcut className="kbd" />}
              </CommandItem>
            ))}</CommandGroup>)}
          </CommandList>
          <CommandEmpty className="nothing">Nada con ese nombre. Prueba con otra palabra.</CommandEmpty>
        </Command>
        <footer className="palette-foot" aria-hidden="true"><span><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> elegir</span><span><kbd className="kbd">↵</kbd> hacerlo</span><span>{many} comandos</span></footer>
      </DialogContent>
    </D>
  );
}
