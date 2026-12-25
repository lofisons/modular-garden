// A key: it stands over the plate, a press takes it down, and one that is on
// stays lower. Its behaviour is the UI SDK's button.
import { useEffect, useRef, useState, type ComponentProps, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { Button } from "@ui-sdk/react/button";
import type { GlyphName } from "../core/glyphs.ts";
import { Glyph } from "./Glyph.tsx";
import { useBody, usePress } from "./motion.ts";

/** `primary` one to a view · `neutral` the usual one · `outline` beside another · `quiet` to leave or skip · `danger` deletes or records */
export type KeyVoice = "primary" | "neutral" | "outline" | "quiet" | "danger";
export type KeySize = "compact" | "normal" | "roomy";
const HEIGHT = { compact: 28, normal: 36, roomy: 44 };

export type KeyProps = Omit<ComponentProps<typeof Button>, "children" | "onClick" | "render" | "className" | "style" | "pendingAnnouncement"> & {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  voice?: KeyVoice;
  size?: KeySize;
  icon?: GlyphName;
  /** A key that stays down while it is on. */
  pressed?: boolean;
  /** Return a promise and it stays down, hatched and as wide as it was, until it settles. */
  onClick?: (event: MouseEvent<HTMLElement>) => unknown;
  /** The word while it works, and the one it shows a moment once done. */
  working?: string;
  done?: string;
};

/** What a menu or a dialog asks of its key, and what a press asks: neither hides the other. */
const both = (props: Record<string, any>, press: Record<string, (e: any) => void>) => Object.fromEntries(Object.entries(press).map(([k, f]) => [k, (e: unknown) => { props[k]?.(e); f(e); }]));

export function Key({ children, className, style, voice = "neutral", size = "normal", icon, pressed, onClick, working, done, disabled, ...props }: KeyProps) {
  const [phase, setPhase] = useState<"idle" | "working" | "done">("idle");
  const node = useRef<HTMLSpanElement>(null), alive = useRef(true), timer = useRef(0);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; clearTimeout(timer.current); };
  }, []);
  const busy = phase === "working", rest = size === "compact" ? 3 : 4;
  const body = useBody(busy || pressed ? 1 : rest, 0, (z) => node.current?.parentElement?.style.setProperty("--z", z.toFixed(3)));
  const press = usePress(body, !busy && !disabled);
  const run = (e: MouseEvent<HTMLElement>) => {
    const work = onClick?.(e);
    if (!(work instanceof Promise)) return work;
    clearTimeout(timer.current);
    setPhase("working");
    return work.then(
      () => {
        if (!alive.current) return;
        setPhase(done ? "done" : "idle");
        if (done) timer.current = window.setTimeout(() => setPhase("idle"), 1300);
      },
      (error) => {
        if (alive.current) setPhase("idle");
        throw error;
      },
    );
  };
  const glyph = icon && <Glyph name={icon} />;
  const words = working || done;
  return (
    <Button
      {...props}
      {...both(props, press)}
      className={["block", voice, children == null && "square", size === "compact" && "small-text", className].filter(Boolean).join(" ")}
      style={{ "--h": `${HEIGHT[size]}px`, ...style } as CSSProperties}
      aria-pressed={pressed}
      disabled={disabled}
      data-busy={busy ? "" : undefined}
      pendingAnnouncement={working ?? ""}
      onClick={run}
    >
      <span className="face" ref={node}>
        {words ? (
          // all its words share one place, so it is as wide as the widest from the start
          <span className="swap">
            <span data-on={phase === "idle" ? "" : undefined}>{glyph}{children}</span>
            {working && <span data-on={busy ? "" : undefined}>{working}</span>}
            {done && <span data-on={phase === "done" ? "" : undefined}>{done}</span>}
          </span>
        ) : (
          <>{glyph}{children}</>
        )}
      </span>
    </Button>
  );
}
