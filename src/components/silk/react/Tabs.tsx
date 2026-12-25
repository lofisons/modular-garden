// The parts of one place, one at a time: a block that slides to the one that
// is there, as a segment's does, and what it holds under it.
import { useRef, type ReactNode } from "react";
import { Tabs as T, TabsPanel, TabsList, TabsTab } from "@ui-sdk/react/tabs";
import { FEEL } from "../core/body.ts";
import { click } from "../core/clock.ts";
import { usePlace } from "./motion.ts";

export type TabsProps<V extends string> = { label: string; tabs: readonly { value: V; label: string; show: ReactNode }[]; value: V; onValueChange: (value: V) => void; className?: string };
export function Tabs<V extends string>({ label, tabs, value, onValueChange, className }: TabsProps<V>) {
  const thumb = useRef<HTMLSpanElement>(null), slip = useRef<HTMLSpanElement>(null);
  const i = tabs.findIndex((t) => t.value === value), width = `calc((100% + 4px) / ${tabs.length})`;
  usePlace(i, (x) => { if (thumb.current) thumb.current.style.transform = `translateX(${x * 100}%)`; }, { feel: FEEL.travel });
  usePlace(i, (x, slipping) => { if (!slip.current) return; slip.current.style.transform = `translateX(${x * 100}%)`; slip.current.style.visibility = slipping ? "" : "hidden"; });
  return (
    <T className={className ? `places ${className}` : "places"} value={value} onValueChange={(v) => { if (v == null) return; click(0.6); onValueChange(v as V); }}>
      <div className="segment tall places-list">
        <span className="slip" ref={slip} style={{ width }} /><span className="thumb" ref={thumb} style={{ width }} />
        <TabsList aria-label={label}>{tabs.map((t) => <TabsTab key={t.value} value={t.value}>{t.label}</TabsTab>)}</TabsList>
      </div>
      {tabs.map((t) => <TabsPanel key={t.value} value={t.value} className="place-of">{t.value === value && t.show}</TabsPanel>)}
    </T>
  );
}
