// What opens over the page: menus, lists to pick from, panels and hints. A
// sheet of the same plate comes up from it and stands there. Under the row
// that is chosen goes a strip of ink that travels from row to row.
import { useEffect, useRef, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { Menu, MenuCheckboxItem, MenuContent, MenuContextTrigger, MenuGroup, MenuGroupLabel, MenuItem, MenuItemIndicator, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuSub, MenuSubContent, MenuSubTrigger, MenuTrigger } from "@ui-sdk/react/menu";
import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";
import { Select, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from "@ui-sdk/react/select";
import { Tooltip, TooltipContent, TooltipShortcut, TooltipTrigger } from "@ui-sdk/react/tooltip";
import { FEEL, Register } from "../core/body.ts";
import { sleep, wake } from "../core/clock.ts";
import type { GlyphName } from "../core/glyphs.ts";
import { Glyph } from "./Glyph.tsx";
import { Key, type KeyProps } from "./Key.tsx";

/** The ink under the row that `mark` finds in its parent, and the accent that comes after it. */
export function Marker({ mark = "[data-highlighted]:not([data-disabled])" }: { mark?: string }) {
  const ink = useRef<HTMLElement>(null), slip = useRef<HTMLElement>(null);
  useEffect(() => {
    const box = ink.current!.parentElement!, all = [new Register(0, FEEL.travel), new Register(0, FEEL.travel), new Register(0), new Register(0)];
    const body = { step: (dt: number) => { for (const r of all) r.step(dt); }, settle: () => { for (const r of all) r.settle(); }, get resting() { return all.every((r) => r.resting); } };
    const paint = () => [ink.current, slip.current].forEach((n, i) => { if (n) { n.style.transform = `translateY(${all[i * 2].at.toFixed(2)}px)`; n.style.height = `${all[i * 2 + 1].at.toFixed(2)}px`; } });
    let here: Element | null = null, target = -1, tall = -1;
    const look = () => {
      const n = box.querySelector<HTMLElement>(mark), first = !here;
      if (n && n === here && target === top(n, box) && tall === n.offsetHeight) return;
      here = n;
      for (const e of [ink.current, slip.current]) if (e && e.hidden === !!n) e.hidden = !n;
      if (!n) return;
      target = top(n, box); tall = n.offsetHeight;
      const to = [target, n.offsetHeight, target, n.offsetHeight];
      all.forEach((r, i) => (first ? r.snap(to[i]) : r.follow(to[i])));
      first ? paint() : wake(body, paint);
    };
    const o = new MutationObserver(look);
    o.observe(box, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-highlighted", "data-disabled", "aria-current", "hidden"] });
    look();
    return () => { o.disconnect(); sleep(body); };
  }, [mark]);
  return <><i ref={ink} className="marker" aria-hidden="true" hidden /><i ref={slip} className="marker slip" aria-hidden="true" hidden /></>;
}
/** How far down `box` a row is, whatever it stands in. */
function top(n: HTMLElement, box: HTMLElement) {
  let y = 0;
  for (let e: HTMLElement | null = n; e && e !== box; e = e.offsetParent as HTMLElement | null) { if (!box.contains(e)) break; y += e.offsetTop; }
  return y;
}

// ---- menus
// A sheet moves as it comes up. When that takes it from under a pointer that
// has not moved, the row chosen with the keys must stay chosen.
let last = [NaN, NaN];
if (typeof addEventListener === "function") {
  for (const t of ["pointermove", "pointerdown"] as const) addEventListener(t, (e) => { last = [e.clientX, e.clientY]; }, { capture: true, passive: true });
  const still = (e: PointerEvent) => { if (Math.hypot(e.clientX - last[0], e.clientY - last[1]) < 1 && (e.target as Element).closest?.(".sheet.menu")) e.stopImmediatePropagation(); };
  for (const t of ["pointerout", "pointerleave"] as const) addEventListener(t, still, true);
}
export { Menu, MenuContextTrigger, Popover, PopoverTrigger };
/** The key a menu opens from: it stays down while the menu is open. */
export const MenuButton = ({ children, ...props }: KeyProps) => <MenuTrigger render={<Key {...props} />}>{children}</MenuTrigger>;
export const Items = ({ children, className, ...props }: ComponentProps<typeof MenuContent>) => <MenuContent sideOffset={8} align="start" {...props} className={`sheet menu ${className ?? ""}`}><Marker />{children as ReactNode}</MenuContent>;

type Face = { children: ReactNode; icon?: GlyphName; /** Shown at its end; the app listens for it. */ shortcut?: string; /** A line about it. */ note?: string };
const Words = ({ icon, note, children }: Omit<Face, "shortcut">) => <><span className="sign-of">{icon && <Glyph name={icon} />}</span><span className="words">{children}{note && <small>{note}</small>}</span></>;
export const Item = ({ children, icon, note, shortcut, danger, onAct, ...props }: Face & { danger?: boolean; onAct?: () => void; disabled?: boolean; label?: string }) => (
  <MenuItem {...props} className="row-of" shortcut={shortcut} destructive={danger} onSelect={() => onAct?.()}><Words icon={icon} note={note}>{children}</Words></MenuItem>
);
/** On or off, and the menu stays open. */
export const Tick = ({ children, note, value, checked, onCheckedChange }: Face & { value: string; checked: boolean; onCheckedChange: (on: boolean) => void }) => (
  <MenuCheckboxItem value={value} className="row-of" checked={checked} onCheckedChange={(v) => onCheckedChange(!!v)} closeOnSelect={false}><span className="sign-of"><i className="tickbox" data-on={checked ? "" : undefined}><MenuItemIndicator><Glyph name="check" /></MenuItemIndicator></i></span><span className="words">{children}{note && <small>{note}</small>}</span></MenuCheckboxItem>
);
export const Choices = ({ label, value, onValueChange, children }: { label: string; value: string; onValueChange: (v: string) => void; children: ReactNode }) => <MenuRadioGroup value={value} onValueChange={(v) => v != null && onValueChange(String(v))}><MenuGroupLabel className="legend">{label}</MenuGroupLabel>{children}</MenuRadioGroup>;
export const Choice = ({ value, children }: { value: string; children: ReactNode }) => <MenuRadioItem className="row-of" value={value}><span className="sign-of"><MenuItemIndicator><i className="dot-of" /></MenuItemIndicator></span><span className="words">{children}</span></MenuRadioItem>;
export const Line = () => <MenuSeparator className="line-of" />;
export const Group = ({ label, children }: { label: string; children: ReactNode }) => <MenuGroup><MenuGroupLabel className="legend">{label}</MenuGroupLabel>{children}</MenuGroup>;
export const Sub = ({ name, icon, children }: { name: string; icon?: GlyphName; children: ReactNode }) => <MenuSub><MenuSubTrigger className="row-of"><Words icon={icon}>{name}</Words><span className="more-of"><Glyph name="next" /></span></MenuSubTrigger><MenuSubContent className="sheet menu" sideOffset={4}><Marker />{children}</MenuSubContent></MenuSub>;

// ---- one of a list
export type PickerOption<T extends string> = { value: T; label: string; note?: string; tone?: string; group?: string; disabled?: boolean };
export function Picker<T extends string>({ label, options, value, onValueChange, legend = true, disabled, className, style }: { label: string; options: readonly PickerOption<T>[]; value: T; onValueChange: (value: T) => void; legend?: boolean; disabled?: boolean; className?: string; style?: CSSProperties }) {
  const groups = [...new Set(options.map((o) => o.group))], now = options.find((o) => o.value === value);
  const row = (o: PickerOption<T>) => <SelectItem key={o.value} value={o.value} disabled={o.disabled} className="row-of"><span className="sign-of">{o.tone && <i className="chip-of" style={{ background: o.tone }} />}</span><span className="words">{o.label}{o.note && <small>{o.note}</small>}</span><SelectItemIndicator className="picked"><Glyph name="check" /></SelectItemIndicator></SelectItem>;
  return (
    <div className={className ? `entry ${className}` : "entry"} style={style}>
      {legend && <span className="legend" aria-hidden="true">{label}</span>}
      <Select items={options.map((o) => ({ value: o.value, label: o.label, disabled: o.disabled }))} value={value} disabled={disabled} onValueChange={(v) => v != null && onValueChange(v as T)}>
        <SelectTrigger className="slot-of picker" aria-label={label}>{now?.tone && <i className="chip-of" style={{ background: now.tone }} />}<SelectValue /><Glyph name="open" /></SelectTrigger>
        <SelectContent className="sheet list" sideOffset={6}><Marker />{groups.map((g) => (g ? <SelectGroup key={g}><SelectGroupLabel className="legend">{g}</SelectGroupLabel>{options.filter((o) => o.group === g).map(row)}</SelectGroup> : options.filter((o) => !o.group).map(row)))}</SelectContent>
      </Select>
    </div>
  );
}

// ---- a panel, and a word about a key
export const Panel = ({ children, className, ...props }: ComponentProps<typeof PopoverContent>) => <PopoverContent sideOffset={8} {...props} className={`sheet panel ${className ?? ""}`}>{children}</PopoverContent>;
export const Hint = ({ word, shortcut, children }: { word: string; shortcut?: string; children: ComponentProps<typeof TooltipTrigger>["render"] }) => <Tooltip shortcut={shortcut}><TooltipTrigger render={children} /><TooltipContent className="sheet hint-of" sideOffset={8}>{word}{shortcut && <TooltipShortcut className="kbd" />}</TooltipContent></Tooltip>;
