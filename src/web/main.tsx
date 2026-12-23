import { useInk, Inks } from "./Ink";
import { examples } from "../examples";
import { Manual, Exercise } from "../Manual";
import { PatchNames, patchName, patchNamed } from "../Christmas";
import { Greenhouse } from "../Greenhouse";
import { Hands } from "../Hands";
import { createRoot } from "react-dom/client";
import { Button } from "../components/lofisounds/react/ui/keys";
import { GardenPanel } from "./Bloom";
import { Instrument } from "./Instrument";
import { Sound } from "./Sound";
import { Drums } from "./Drums";
import { Cultivate } from "./Cultivate";
import { Session } from "./Session";
import { notes, scales, type Patch } from "../music";
import { release } from "../project";
import { guides, useGarden, views, winter } from "../useGarden";
import "@fontsource/dela-gothic-one/latin.css";
import "@fontsource-variable/geist-mono";
import "@fontsource-variable/geist";
import "../styles/theme-plain.css";
import "../styles/scale.css";
import "../styles/colors.css";
import "../components/lofisounds/lofisounds.css";
import "../components/lofisounds/ui.css";
import "./style.css";
import "./web.css";
import "./manual.css";
import "../print.css";

function App() {
  const {
    arrange,
    bars,
    begin,
    book,
    busy,
    change,
    closeIncoming,
    cue,
    dock,
    edit,
    end,
    epoch,
    exercise,
    festive,
    focusKeys,
    go,
    guide,
    history,
    incoming,
    index,
    open,
    p,
    page,
    patchPreset,
    paused,
    player,
    practice,
    queued,
    read,
    ready,
    recordDock,
    redo,
    running,
    save,
    say,
    scene,
    screen,
    setBars,
    stage,
    startSong,
    status,
    toggle,
    undo,
    watch,
    restart,
    run,
    seal,
    tick,
  } = useGarden();
  const ink = useInk();
  const { dark } = ink;
  const props = {
    locked: scene >= 0,
    p,
    player,
    dark,
    tick: index,
    change,
    toggle,
    begin,
    end,
    say,
  };
  if (!ready) return <main>Abriendo jardín…</main>;
  return (
    <main className={stage ? "onStage" : undefined}>
      <header>
        <div className="title">
          <h1>Modular Garden</h1>
        </div>
        <div className="brand">
          モジュラーガーデン <b>lofisons</b>
        </div>
        <div className="actions">
          <Button onClick={() => read(true)} title="Manual · ?">
            Manual
          </Button>
          <Button onClick={() => screen(true)}>Invernadero</Button>
          <Button onClick={ink.flip}>
            {ink.colors
              ? dark
                ? "Claro"
                : "Oscuro"
              : dark
                ? "Papel"
                : "Ultramar"}
          </Button>
          <select
            aria-label="Compases para exportar"
            value={bars}
            onChange={(e) => setBars(+e.target.value)}
          >
            {Array.from({ length: 32 }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1} comp.
              </option>
            ))}
          </select>
          <Button onClick={save} disabled={!!busy}>
            {busy || "↓ WAV"}
          </Button>
        </div>
      </header>
      {paused && (
        <div className="line banner" role="status">
          El audio está en pausa. Revisa la salida de sonido y el permiso del
          navegador.
          <Button onClick={() => player.resume()}>Reactivar audio</Button>
        </div>
      )}
      {incoming && (
        <div className="line banner">
          <b>
            {incoming === winter
              ? "❄ Modo Navidad"
              : (examples.includes(incoming)
                  ? "Ejemplo · "
                  : "Semilla compartida · ") + incoming.title}
          </b>
          <span>Se abrirá una copia. Puedes deshacer el cambio.</span>
          {incoming === winter && (
            <Button
              variant="primary"
              onClick={() => {
                closeIncoming();
                festive();
              }}
            >
              Tocar villancicos
            </Button>
          )}
          {examples.includes(incoming) && (
            <Button
              variant="primary"
              onClick={() => {
                const example = incoming;
                open(example);
                go(
                  example === examples[0]
                    ? "Sesión"
                    : example === examples[1]
                      ? "Cultivo"
                      : "Ritmo",
                );
                closeIncoming();
                if (example.scenes.length) startSong(example);
                else {
                  player.run(tick);
                  run(true);
                }
                say("Tocando · " + example.title);
              }}
            >
              Abrir y tocar
            </Button>
          )}
          <Button
            onClick={() => {
              open(incoming);
              closeIncoming();
            }}
          >
            Abrir semilla
          </Button>
          <Button onClick={closeIncoming}>Conservar sesión</Button>
        </div>
      )}
      <div className="bar transportBar">
        <Button variant="primary" size="lg" onClick={toggle}>
          {running ? "■ Detener" : "▶ Tocar"}
        </Button>
        {page === "Bloom en vivo" && scene < 0 && (
          <Button
            aria-pressed={stage}
            className="stageSwitch"
            title="Reunir las teclas, los acordes y la grabación"
            onClick={() => {
              focusKeys(!stage);
              window.scrollTo(0, 0);
            }}
          >
            {stage ? "← Volver" : "Enfocar"}
          </Button>
        )}
        {stage && <div ref={dock} className="recordDock" />}
        <label>
          PATCH
          <select
            aria-label="Patch"
            disabled={scene >= 0}
            value={patchName(p, patchPreset?.name)}
            onChange={(e) => {
              seal();
              const next = patchNamed(e.target.value, p);
              if (next) {
                edit({ patch: next });
                restart((n) => n + 1);
              }
            }}
          >
            <PatchNames p={p} preset={patchPreset?.name} />
          </select>
        </label>
        <label>
          RAÍZ
          <select
            disabled={scene >= 0}
            value={p.root}
            onChange={(e) => change({ root: +e.target.value })}
          >
            {notes.map((n, i) => (
              <option key={n} value={i}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          ESCALA
          <select
            disabled={scene >= 0}
            value={p.scale}
            onChange={(e) =>
              change({ scale: e.target.value as Patch["scale"] })
            }
          >
            {Object.keys(scales).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="bpm">
          BPM
          <input
            type="number"
            key={p.bpm}
            defaultValue={p.bpm}
            min="48"
            max="180"
            disabled={scene >= 0}
            onBlur={(e) => {
              const bpm = Math.min(
                180,
                Math.max(48, Math.round(+e.target.value || p.bpm)),
              );
              e.target.value = String(bpm);
              if (bpm !== p.bpm) change({ bpm });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
        </label>
        <Button
          title="Deshacer · Ctrl Z"
          disabled={!history.length || scene >= 0}
          onClick={() => undo()}
        >
          ↶ Deshacer
        </Button>
        <Button
          aria-label="Rehacer"
          title="Rehacer · Ctrl Mayús Z"
          disabled={!redo.length || scene >= 0}
          onClick={() => undo(true)}
        >
          ↷
        </Button>
        <Hands {...props} />
        {stage && <b className="stageLogo">Bloom</b>}
        <div className="count">
          {String(Math.floor(Math.max(0, index) / 16) + 1).padStart(3, "0")} ·{" "}
          {String((Math.max(0, index) % 16) + 1).padStart(2, "0")}
        </div>
      </div>
      <nav className="pages" aria-label="Paneles">
        {views.map((n) => (
          <button key={n} aria-pressed={n === page} onClick={() => go(n)}>
            {n}
          </button>
        ))}
      </nav>
      {exercise !== undefined && (
        <Exercise
          key={"lesson-" + exercise}
          index={exercise}
          read={() => read(true)}
          close={() => practice(undefined)}
        />
      )}
      {scene >= 0 && (
        <div className="line banner">
          <b>CANCIÓN · {book.scenes[scene]?.title}</b>
          <span>Detén la canción para volver a editar tu sesión.</span>
        </div>
      )}
      {p.print && (
        <div className="line banner">
          Cosecha · {p.print.events.length} notas · el patrón queda en pausa
          {page !== "Jardín" && (
            <Button onClick={() => go("Jardín")}>Editar en piano roll</Button>
          )}
          <Button onClick={() => change({ print: undefined })}>
            Volver al patrón
          </Button>
        </div>
      )}
      <div key={epoch} inert={scene >= 0 && page !== "Sesión"}>
        {page === "Bloom en vivo" ? (
          <Instrument {...props} recordDock={stage ? recordDock : null} />
        ) : page === "Jardín" ? (
          <GardenPanel {...props} />
        ) : page === "Ritmo" ? (
          <Drums {...props} />
        ) : page === "Panel de sonido" ? (
          <Sound {...props} openDrums={() => go("Ritmo")} />
        ) : page === "Cultivo" ? (
          <Cultivate {...props} />
        ) : (
          <Session
            {...props}
            book={book}
            edit={edit}
            open={open}
            festive={festive}
            cue={cue}
            queued={queued}
            scene={scene}
            arrange={() => arrange()}
            bars={bars}
            setBars={setBars}
          />
        )}
      </div>
      {guide && (
        <Manual
          panel={page}
          exercise={exercise}
          onClose={() => read(false)}
          visit={(view, index) => {
            read(false);
            practice(view === "Invernadero" ? undefined : index);
            if (view === "Invernadero") screen(true);
            else {
              const target = views.find((x) => x === view);
              if (target) go(target);
              window.scrollTo(0, 0);
            }
          }}
        />
      )}
      {watch && (
        <Greenhouse
          {...props}
          paused={paused}
          close={() => screen(false)}
          book={book}
          scene={scene}
          running={running}
          arrange={arrange}
        />
      )}
      <footer>
        <span role="status">{status || guides[page]}</span>
        <Inks ink={ink} />
        <b>WEB / {release}</b>
      </footer>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

if (import.meta.env.MODE === "web" && "serviceWorker" in navigator) {
  // Only the published instrument has a cache. Portable HTML is already complete.
  navigator.serviceWorker.register("./garden-worker.js").catch(() => {});
}
