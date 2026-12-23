/* The garden in a window of its own, with the door for agents inside. */
import { app, BrowserWindow, dialog, session, shell } from "electron";
import { fileURLToPath } from "node:url";
import { openDoor } from "./door/door.js";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
// The library of gardens belongs to this address, so the port never moves.
const port = 47822;

// Agents play for hours, often behind the window of OBS.
for (const name of [
  "disable-background-timer-throttling",
  "disable-renderer-backgrounding",
  "disable-backgrounding-occluded-windows",
  // Nothing leaves this computer, not even to look for updates.
  "disable-component-update",
  "disable-background-networking",
])
  app.commandLine.appendSwitch(name);
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

let win;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  void app.whenReady().then(start);
}

async function start() {
  // On Linux, Chromium fetches a dictionary for the spell checker by itself.
  const own = session.defaultSession;
  own.setSpellCheckerDictionaryDownloadURL(`http://127.0.0.1:${port}/none/`);
  own.setSpellCheckerLanguages([]);
  own.setSpellCheckerEnabled(false);
  let door;
  try {
    door = await openDoor(at("app"), port, 0);
  } catch (e) {
    dialog.showErrorBox(
      "Modular Garden",
      e.code === "EADDRINUSE"
        ? `Otro programa usa el puerto ${port}. Ciérralo y vuelve a abrir Modular Garden.`
        : "No se pudo abrir el jardín.\n\n" + e.message,
    );
    app.quit();
    return;
  }
  const origin = new URL(door.page).origin;
  const allowed = [
    "midi",
    "fullscreen",
    "clipboard-sanitized-write",
    "screen-wake-lock",
  ];
  const ours = (url) => URL.canParse(url) && new URL(url).origin === origin;
  own.setPermissionRequestHandler((contents, permission, done) =>
    done(ours(contents.getURL()) && allowed.includes(permission)),
  );
  own.setPermissionCheckHandler(
    (_, permission, from) => ours(from) && allowed.includes(permission),
  );
  win = new BrowserWindow({
    title: "Modular Garden",
    width: 1360,
    height: 860,
    minWidth: 360,
    minHeight: 480,
    backgroundColor: "#0e0e0e",
    icon: at("garden.png"),
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      // It would fetch dictionaries. The garden never calls out.
      spellcheck: false,
    },
  });
  win.setMenu(null);
  win.webContents.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown" || input.key !== "F11") return;
    e.preventDefault();
    win.setFullScreen(!win.isFullScreen());
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!ours(url)) e.preventDefault();
  });
  // The session was saved on its last change. Come back to it.
  win.webContents.on("render-process-gone", (_, { reason }) => {
    if (reason !== "clean-exit") win.reload();
  });
  await win.loadURL(door.page);
}
