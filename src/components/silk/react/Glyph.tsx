import { GLYPHS, type GlyphName } from "../core/glyphs.ts";

/** A sign inside a drawing of one's own, on its 20 by 20 grid. */
export const GlyphInk = ({ name }: { name: GlyphName }) => {
  const { line, fine, solid } = GLYPHS[name];
  return <g className="glyph-ink">{solid && <path className="solid-of" d={solid} />}{line && <path d={line} />}{fine && <path className="fine-of" d={fine} />}</g>;
};
export const Glyph = ({ name }: { name: GlyphName }) => <svg viewBox="0 0 20 20" aria-hidden="true"><GlyphInk name={name} /></svg>;
