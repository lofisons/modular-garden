// The browser scripts play the web edition. FACE=desktop plays the Kinu one.
export const desktop = process.env.FACE === "desktop";
export const html = desktop
  ? "dist-desktop/Modular-Garden-Desktop.html"
  : "dist/Modular-Garden.html";
/** Where the two faces name or build a control differently. */
export const by = (web, kinu) => (desktop ? kinu : web);
