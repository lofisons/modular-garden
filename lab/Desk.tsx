import { tr } from "../src/language";
import { told } from "./english";
import { useEffect, useReducer, useRef, useState } from "react";
import { Key } from "../src/components/silk/react";
import { examples, seedByName } from "../src/examples";
import { loadBank } from "../src/bank";
import { browse, take, type Sleeve } from "../src/crate";
import { listBooks, loadBook, putBook } from "../src/files";
import { named, palettes } from "../src/palettes";
import { usePrint } from "../src/Prints";
import type { GardenSession } from "../src/useGarden";
import { Air } from "./Air";
import { Deck, type Host } from "./deck";
import { connect, type Line } from "./line";

/** By the name of their scheme, once: "nord" and its light are two of Silk's. */
const inks = [
  ...new Set(palettes.map((p) => p.id.replace(/-(dark|light)$/, ""))),
].filter((n) => n !== "nochebuena");
const wave = new Float32Array(2048);

/** The shelf over the instrument: who is playing, what comes, and the way out. */
export function Desk({ garden }: { garden: GardenSession }) {
  const g = useRef(garden);
  g.current = garden;
  const ink = usePrint();
  const choose = useRef(ink.choose);
  choose.current = ink.choose;
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [air, broadcast] = useState(() => location.hash === "#aire");
  const [line, listen] = useState<Line>({ state: "connecting" });
  const [copied, copy] = useState(false);
  const crate = useRef<Sleeve[]>([]);
  useEffect(() => {
    // Discs come and go in Platos while the desk stays here.
    const look = () =>
      void browse().then(
        (all) => (crate.current = all.filter((s) => s.mine)),
        () => {},
      );
    look();
    const every = setInterval(look, 5000);
    return () => clearInterval(every);
  }, []);
  const [deck] = useState(() => {
    const host: Host = {
      book: () => g.current.latest.current,
      adopt: (book, undoable) => g.current.adopt(book, undoable),
      playing: () => garden.player.timer !== undefined,
      song: () => g.current.scene >= 0,
      position: () => garden.player.position(),
      start: () => {
        if (garden.player.timer === undefined) g.current.toggle();
      },
      audio: () => {
        const s = garden.player.ctx?.state;
        return !s ? "off" : s === "running" ? "running" : "waiting for a click";
      },
      level: () => {
        const scope = garden.player.engine?.scope;
        if (!scope) return undefined;
        scope.getFloatTimeDomainData(wave);
        let sum = 0;
        for (const x of wave) sum += x * x;
        return Math.max(-80, 10 * Math.log10(sum / wave.length + 1e-9));
      },
      palettes: () => inks,
      palette: (text) => {
        const [name, mode] = text.split(":");
        const palette = named(name, mode);
        if (palette) choose.current({ palette, accent: "propio" });
      },
      seed: async (name) => {
        const known =
          seedByName(name.toLowerCase()) ??
          examples.find((b) => b.title.toLowerCase() === name.toLowerCase());
        if (known) return known;
        const entry = (await listBooks()).find(
          (b) => b.title.toLowerCase() === name.toLowerCase(),
        );
        if (!entry)
          throw Error(
            `No garden called ${name}. There is cafe, marea, anden and: ${
              (await listBooks())
                .slice(0, 20)
                .map((b) => b.title)
                .join(", ") || "nothing saved yet"
            }`,
          );
        return loadBook(entry.id);
      },
      crate: () => crate.current.map((s) => s.name),
      disc: async (name) => {
        crate.current = (await browse()).filter((s) => s.mine);
        const low = name.toLowerCase(),
          sleeve = crate.current.find((s) => s.name.toLowerCase() === low);
        if (!sleeve)
          throw Error(
            `No disc called ${name}. In the crate: ${
              crate.current
                .slice(0, 40)
                .map((s) => s.name)
                .join(", ") || "only the factory loops"
            }`,
          );
        return take(sleeve.id);
      },
      save: (book) => putBook(book),
      back: (book) =>
        putBook({ ...book, title: "Antes de los agentes" }, "before-agents"),
      changed: () => refresh(),
    };
    return new Deck(host);
  });
  useEffect(() => {
    const { player } = garden;
    player.conductor = (step) => deck.beat(step);
    return () => {
      player.conductor = undefined;
    };
  }, [deck, garden.player]);
  useEffect(() => {
    if (!garden.running) deck.restarted();
  }, [deck, garden.running]);
  useEffect(() => deck.see(), [deck, garden.book]);
  const replaced = line.state === "replaced";
  useEffect(() => {
    // Two windows with the same garden would play on top of each other.
    if (replaced && g.current.running) g.current.toggle();
  }, [replaced]);
  const phone = useRef<ReturnType<typeof connect> | undefined>(undefined);
  useEffect(() => {
    phone.current = connect(async (name, args) => {
      await loadBank();
      return deck.call(name, args);
    }, listen);
    return () => phone.current?.close();
  }, [deck]);
  useEffect(() => {
    const change = () => broadcast(location.hash === "#aire");
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  function show(on: boolean) {
    broadcast(on);
    history.replaceState(null, "", on ? "#aire" : location.pathname);
  }
  const { onAir, queue, open } = deck;
  const bar = deck.bar();
  return (
    <section className="agents" aria-label={tr("Agentes")}>
      <div className="agents-line">
        <span className="agents-lamp" data-on={(open && !!onAir) || undefined} />
        <b className="agents-who">
          {!open
            ? tr("El jardín es tuyo")
            : onAir
              ? onAir.dj
              : tr("Nadie en los platos")}
        </b>
        {queue.length > 0 && (
          <span>
            {tr("En la fila")} · {queue.map((q) => q.dj).join(", ")}
          </span>
        )}
        <span className="agents-push" />
        {onAir && open && (
          <Key onClick={() => deck.dismiss()}>{tr("Bajar de los platos")}</Key>
        )}
        <Key pressed={!open} onClick={() => deck.lend(!open)}>
          {open ? tr("Tomar el control") : tr("Devolver a los agentes")}
        </Key>
        <Key voice="primary" onClick={() => show(true)}>
          {tr("Al aire")}
        </Key>
      </div>
      <div className="agents-line">
        {line.state === "open" ? (
          <>
            <span>
              {tr("Puerta MCP")} <code>{line.url}</code>
            </span>
            <Key
              size="compact"
              onClick={() =>
                void navigator.clipboard.writeText(line.url).then(() => {
                  copy(true);
                  setTimeout(() => copy(false), 1600);
                })
              }
            >
              {copied ? tr("Copiado") : tr("Copiar")}
            </Key>
          </>
        ) : replaced ? (
          <>
            <span role="status">{tr("Los agentes tocan en otra ventana.")}</span>
            <Key size="compact" onClick={() => phone.current?.take()}>
              {tr("Usar esta")}
            </Key>
          </>
        ) : (
          <span role="status">{tr("Buscando la puerta de los agentes.")}</span>
        )}
      </div>
      {(deck.plans.length > 0 || deck.log.length > 0) && (
        <div className="agents-lists">
          <ol aria-label={tr("Lo que viene")}>
            {deck.plans.slice(0, 4).map((p) => (
              <li key={p.id}>
                <b>{String(p.bar + 1).padStart(3, "0")}</b>
                <span>
                  {p.actions.map((a) => a.op).join(" · ")}
                  {garden.running && " · " + told(`en ${p.bar - bar} comp.`)}
                </span>
              </li>
            ))}
            {!deck.plans.length && <li>{tr("Sin cambios en espera")}</li>}
          </ol>
          <ol aria-label={tr("Lo que pasó")}>
            {deck.log
              .slice(-4)
              .reverse()
              .map((e, i) => (
                <li key={e.at + "-" + i} data-failed={e.failed || undefined}>
                  <b>{String(e.bar + 1).padStart(3, "0")}</b>
                  <span>
                    {e.dj} · {told((e.failed ? "no se hizo · " : "") + e.say)}
                  </span>
                </li>
              ))}
          </ol>
        </div>
      )}
      {air && (
        <Air
          garden={garden}
          deck={deck}
          print={ink.print}
          close={() => show(false)}
        />
      )}
    </section>
  );
}
