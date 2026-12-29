import { language, speak, tr } from "../language";
import { useState, type ReactNode } from "react";
import { useInk, Inks } from "./Ink";
import { examples } from "../examples";
import { Manual, Exercise } from "../Manual";
import { patchName, patchNamed } from "../PatchNames";
import { looks } from "../carols";
import { Greenhouse } from "../Greenhouse";
import { Hands } from "../Hands";
import {
  Glyph,
  Key,
  Panel,
  Picker,
  Popover,
  PopoverTrigger,
  type GlyphName,
} from "../components/silk/react";
import { range, Turn } from "./parts";
import { GardenPanel } from "./Bloom";
import { Instrument } from "./Instrument";
import { Sound } from "./Sound";
import { Drums } from "./Drums";
import { Turntables } from "./Turntables";
import { Cultivate } from "./Cultivate";
import { Session } from "./Session";
import { notes, presets, scales, type Patch } from "../music";

import { guides, useGarden, views } from "../useGarden";
import "../components/silk/fonts/fonts.css";
import "../components/silk/silk.css";
import "./app.css";

const glyphs: Record<(typeof views)[number], [GlyphName, short: string]> = {
  "Bloom en vivo": ["keys", "Bloom"],
  Jardín: ["roll", "Jardín"],
  Ritmo: ["drum", "Ritmo"],
  Platos: ["disc", "Platos"],
  "Panel de sonido": ["knob", "Sonido"],
  Cultivo: ["spark", "Cultivo"],
  Sesión: ["song", "Sesión"],
};
const roots = notes.map((_, i) => i);
const modes = Object.keys(scales) as Patch["scale"][];
const tempos = range(48, 180);
const lengths = range(1, 32);
/** The gardens, and then the looks: they change the sound and leave the notes. */
function patchOptions(p: Patch, preset?: string) {
  const known = patchName(p, preset);
  return [
    ...(known ? [] : [{ value: "", label: tr("Personalizado"), disabled: true }]),
    ...presets.map((x) => ({
      value: x.name,
      label: tr(x.name),
      group: tr("Jardines"),
    })),
    ...looks.map((l) => ({
      value: l.title,
      label: tr(l.title),
      note: tr(l.about),
      group: tr("Sonidos cálidos"),
    })),
  ];
}

type Above = (garden: ReturnType<typeof useGarden>) => ReactNode;
/** The instrument. `above` is a strip that who embeds it puts over the panels. */
export function App({ above }: { above?: Above }) {
  const garden = useGarden();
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
  } = garden;
  const ink = useInk();
  const [, redraw] = useState(language);
  const other = language() === "es" ? "en" : "es";
  const props = {
    locked: scene >= 0,
    p,
    player,
    tick: index,
    change,
    toggle,
    begin,
    end,
    say,
  };
  const [more, reveal] = useState(false);
  const locked = scene >= 0;
  const bloom = page === "Bloom en vivo";
  if (!ready) return <main className="opening">{tr("Abriendo jardín…")}</main>;
  return (
    <main className="garden" data-stage={stage || undefined}>
      <header className="topbar">
        <h1 className="app-name">Modular Garden</h1>
        <nav className="pages-of" aria-label={tr("Paneles")}>
          {views.map((n) => (
            <button
              key={n}
              type="button"
              aria-label={tr(n)}
              title={tr(n)}
              aria-pressed={n === page}
              onClick={() => go(n)}
            >
              <Glyph name={glyphs[n][0]} />
              <span aria-hidden="true">{tr(glyphs[n][1])}</span>
            </button>
          ))}
        </nav>
        <div className="tools-row">
          <Key
            voice="quiet"
            icon="book"
            aria-label={tr("Manual")}
            title="Manual · ?"
            onClick={() => read(true)}
          />
          <Key
            voice="quiet"
            icon="screen"
            aria-label={tr("Invernadero")}
            title={tr("Invernadero")}
            onClick={() => screen(true)}
          />
          <Inks ink={ink} />
          <Key
            voice="quiet"
            lang={other}
            aria-label={other === "en" ? "English" : "Español"}
            title={other === "en" ? "English" : "Español"}
            onClick={() => {
              speak(other);
              say("");
              redraw(other);
            }}
          >
            {other.toUpperCase()}
          </Key>
          <Popover>
            <PopoverTrigger
              render={<Key voice="quiet" disabled={!!busy} icon="save" />}
              aria-label={tr("Guardar WAV")}
              title={tr("Guardar WAV")}
            />
            <Panel className="wav-of" align="end">
              <Turn
                label={tr("Compases para exportar")}
                options={lengths}
                value={bars}
                write
                width={150}
                set={setBars}
              />
              <Key voice="primary" onClick={save} disabled={!!busy}>
                {busy || "↓ WAV"}
              </Key>
            </Panel>
          </Popover>
        </div>
      </header>
      <div className="news-of">
      {above?.(garden)}
      {!locked && page !== "Platos" && p.decks?.mix && p.decks.mix !== "garden" && (
        <div className="notice-of">
          <b>{p.decks.mix === "pads" ? tr("Platos + Pads") : tr("Solo platos")}</b>
          {p.decks.mix === "decks" && page === "Ritmo" && (
            <Key onClick={() => change({ decks: { ...p.decks!, mix: "pads" } })}>{tr("+ Pads")}</Key>
          )}
          <Key onClick={() => change({ decks: { ...p.decks!, mix: "garden" } })}>{tr("+ Jardín")}</Key>
        </div>
      )}
      {paused && (
        <div className="notice-of" role="status">
          {tr("El audio está en pausa. Revisa la salida de sonido y el permiso del navegador.")}
          <Key onClick={() => player.resume()}>{tr("Reactivar audio")}</Key>
        </div>
      )}
      {incoming && (
        <div className="notice-of">
          <b>
            {(examples.includes(incoming)
                  ? tr("Ejemplo · ")
                  : tr("Semilla compartida · ")) + incoming.title}
          </b>
          <span>{tr("Se abrirá una copia. Puedes deshacer el cambio.")}</span>
          {examples.includes(incoming) && (
            <Key
              voice="primary"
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
                say(tr("Tocando · ") + example.title);
              }}
            >
              {tr("Abrir y tocar")}
            </Key>
          )}
          <Key
            onClick={() => {
              open(incoming);
              closeIncoming();
            }}
          >
            {tr("Abrir semilla")}
          </Key>
          <Key onClick={closeIncoming}>{tr("Conservar sesión")}</Key>
        </div>
      )}
      {exercise !== undefined && (
        <Exercise
          key={"lesson-" + exercise}
          index={exercise}
          read={() => read(true)}
          close={() => practice(undefined)}
        />
      )}
      {scene >= 0 && (
        <div className="notice-of">
          <b>{tr("CANCIÓN ·")} {book.scenes[scene]?.title}</b>
          <span>{tr("Detén la canción para volver a editar tu sesión.")}</span>
        </div>
      )}
      {p.print && (
        <div className="notice-of">
          {tr("Cosecha ·")} {p.print.events.length} {tr("notas · el patrón queda en pausa")}
          {page !== "Jardín" && (
            <Key onClick={() => go("Jardín")}>{tr("Editar en piano roll")}</Key>
          )}
          <Key onClick={() => change({ print: undefined })}>
            {tr("Volver al patrón")}
          </Key>
        </div>
      )}
      </div>
      <div key={epoch} className="desk" inert={locked && page !== "Sesión"}>
        {page === "Bloom en vivo" ? (
          <Instrument {...props} recordDock={stage ? recordDock : null} />
        ) : page === "Jardín" ? (
          <GardenPanel {...props} />
        ) : page === "Ritmo" ? (
          <Drums {...props} />
        ) : page === "Platos" ? (
          <Turntables {...props} openDrums={() => go("Ritmo")} />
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
      <footer className="deck" data-more={more || undefined}>
        <div className="deck-main">
          <Key
            className="play-of"
            voice="primary"
            size="roomy"
            icon={running ? "stop" : "play"}
            onClick={toggle}
          >
            {running ? tr("Detener") : tr("Tocar")}
          </Key>
          {stage && (
            <>
              <div ref={dock} className="recordDock" />
              <Key onClick={() => focusKeys(false)}>{tr("← Volver")}</Key>
            </>
          )}
          <Turn
            label={tr("RAÍZ")}
            disabled={locked}
            options={roots}
            value={p.root}
            format={(n) => notes[n]}
            begin={begin}
            end={end}
            set={(root) => change({ root })}
          />
          <Turn
            label={tr("ESCALA")}
            disabled={locked}
            options={modes}
            value={p.scale}
            format={(n) => tr(n)}
            begin={begin}
            end={end}
            set={(scale) => change({ scale })}
          />
          <Turn
            label="BPM"
            disabled={locked}
            options={tempos}
            value={p.bpm}
            write
            width={64}
            begin={begin}
            end={end}
            set={(bpm) => change({ bpm })}
          />
          <Key
            voice="quiet"
            icon="undo"
            aria-label={tr("Deshacer")}
            title={tr("Deshacer · Ctrl Z")}
            disabled={!history.length || locked}
            onClick={() => undo()}
          />
          <Key
            className="more-key"
            voice="quiet"
            icon="dots"
            aria-label={tr("Más controles")}
            aria-expanded={more}
            onClick={() => reveal(!more)}
          />
        </div>
        <div className="deck-more">
          <Key
            voice="quiet"
            icon="redo"
            aria-label={tr("Rehacer")}
            title={tr("Rehacer · Ctrl Mayús Z")}
            disabled={!redo.length || locked}
            onClick={() => undo(true)}
          />
          <Picker
            className="patch-pick"
            label="Patch"
            legend={false}
            disabled={locked}
            value={patchName(p, patchPreset?.name)}
            options={patchOptions(p, patchPreset?.name)}
            onValueChange={(name) => {
              seal();
              const next = patchNamed(name, p);
              if (next) {
                edit({ patch: next });
                restart((n) => n + 1);
              }
            }}
          />
          {bloom && !locked && !stage && (
            <Key
              title={tr("Reunir las teclas, los acordes y la grabación")}
              onClick={() => {
                focusKeys(true);
                reveal(false);
              }}
            >
              {tr("Enfocar")}
            </Key>
          )}
          <Hands {...props} />
        </div>
        <div className="deck-end">
          <output className="count" aria-label={tr("Compás y paso")}>
            {String(Math.floor(Math.max(0, index) / 16) + 1).padStart(3, "0")}·
            {String((Math.max(0, index) % 16) + 1).padStart(2, "0")}
          </output>
          <span
            role="status"
            className="says"
            data-idle={!status || undefined}
          >
            <span key={status}>{status || tr(guides[page])}</span>
          </span>
        </div>
      </footer>
    </main>
  );
}
