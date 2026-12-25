// A conversation: what was said, and where the next thing is written. `@`
// names something of the song, and it stands in the text as one piece.
import { useState, type ReactNode } from "react";
import { createTokenInputController, TokenInput, TokenInputEditor, TokenInputToken, TokenInputTokenRemove, type TokenInputController, type TokenInputValue } from "@ui-sdk/react/token-input";
import { TriggerMenu, TriggerMenuContent, TriggerMenuEmpty, TriggerMenuItem, TriggerMenuList } from "@ui-sdk/react/trigger-menu";
import { Glyph } from "./Glyph.tsx";
import { Key } from "./Key.tsx";
import { Marker } from "./Popup.tsx";

export type Source = { value: string; label: string; note?: string; tone?: string };
export type Talking = TokenInputController;
/** What a message box is held by: `talk().insert(…)`, `clear()`. */
export const talk = createTokenInputController;
export const Mention = ({ label, tone }: { label: string; tone?: string }) => <span className="mention">{tone && <i className="chip-of" style={{ background: tone }} />}{label}</span>;

export function Composer({ label, placeholder, sources, onSend, busy = false, onStop, hand, foot }: {
  label: string; placeholder: string; sources: readonly Source[];
  /** The words, and what was named in them. */
  onSend: (message: TokenInputValue) => void;
  /** It answers: the key stops it. */
  busy?: boolean; onStop?: () => void;
  hand?: Talking; /** Beside the key. */ foot?: ReactNode;
}) {
  const [own] = useState(talk), c = hand ?? own, [empty, setEmpty] = useState(true);
  const send = (v: TokenInputValue) => { if (busy || !c.getLabel().trim()) return; onSend(v); c.clear(); setEmpty(true); };
  return (
    <TokenInput controller={c} onSubmit={send} onValueChange={(v) => setEmpty(!v.some((s) => typeof s !== "string" || s.trim()))} renderToken={(t) => <TokenInputToken className="mention"><i className="chip-of" style={{ background: sources.find((s) => s.value === t.value)?.tone }} />{t.label}<TokenInputTokenRemove aria-label={`Quitar ${t.label}`}><Glyph name="close" /></TokenInputTokenRemove></TokenInputToken>}>
      <div className="composer">
        <TokenInputEditor className="editor-of" aria-label={label} placeholder={placeholder} />
        <div className="composer-foot">{foot}{busy ? <Key icon="stop" aria-label="Detener la respuesta" onClick={onStop} /> : <Key voice="primary" icon="send" aria-label="Enviar" disabled={empty} onClick={() => send(c.getValue())} />}</div>
      </div>
      <TriggerMenu triggers={[{ char: "@", type: "mention", items: sources.map((s) => ({ value: s.value, label: s.label })) }]}>
        <TriggerMenuContent className="sheet list" side="top" sideOffset={28}><Marker />
          <TriggerMenuEmpty className="nothing">Nada con ese nombre</TriggerMenuEmpty>
          <TriggerMenuList>{(state) => (state.items as Source[]).map((i) => { const s = sources.find((s) => s.value === i.value); return <TriggerMenuItem key={i.value} value={i.value} label={i.label} className="row-of"><span className="sign-of"><i className="chip-of" style={{ background: s?.tone }} /></span><span className="words">{i.label}{s?.note && <small>{s.note}</small>}</span></TriggerMenuItem>; })}</TriggerMenuList>
        </TriggerMenuContent>
      </TriggerMenu>
    </TokenInput>
  );
}

/** One turn. What the hand said is on a plate of its own; an answer is just read. */
export const Said = ({ by, children, going, foot }: { by: "you" | string; children: ReactNode; /** Still being said. */ going?: boolean; foot?: ReactNode }) => (
  <article className="said" data-you={by === "you" ? "" : undefined} aria-busy={going || undefined}>{by !== "you" && <h4><Glyph name="spark" />{by}</h4>}<div className="said-text">{children}{going && <i className="caret-of" />}</div>{foot && <div className="said-foot">{foot}</div>}</article>
);
