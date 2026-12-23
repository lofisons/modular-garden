import { tr } from "./language";
import { useState, useEffect, useRef } from "react";
import { Button } from "#face";
import { type PanelProps } from "./kit";
import {
  knobs,
  buttons,
  isKnob,
  type Target,
  type Binding,
  currentCC,
  changeCC,
  Pickup,
} from "./midi";

const storeKey = "mg-hands";
function restore() {
  try {
    const list: Binding[] = JSON.parse(localStorage.getItem(storeKey) ?? "[]");
    return list
      .filter(
        (b) =>
          [...knobs, ...buttons].includes(b.target) &&
          typeof b.device === "string" &&
          Number.isInteger(b.cc) &&
          Number.isInteger(b.channel),
      )
      .slice(0, 80);
  } catch {
    return [];
  }
}
function describe(b: Binding) {
  return (
    b.device +
    " · " +
    (b.channel + 1) +
    " · " +
    (b.note ? "Nota " : "CC ") +
    b.cc
  );
}
export function Hands(props: PanelProps & { locked: boolean }) {
  const { player } = props;
  const [access, connect] = useState<MIDIAccess>();
  const [count, total] = useState(0);
  const [feedback, report] = useState("");
  const [expanded, expand] = useState(false);
  const [target, pick] = useState<Target>("Corte");
  const [waiting, learn] = useState(false);
  const [bindings, set] = useState<Binding[]>(restore);
  const recent = useRef(props),
    state = useRef({ waiting, target, bindings });
  recent.current = props;
  state.current = { waiting, target, bindings };
  const pickups = useRef(new Map<Binding, Pickup>());
  const held = useRef(new Set<string>());
  const commitTimer = useRef(0);
  function release() {
    player.input?.reset();
    player.engine?.releaseAll();
    held.current.clear();
    pickups.current.clear();
  }
  async function toggle() {
    if (access) {
      release();
      connect(undefined);
      expand(false);
      learn(false);
      return;
    }
    if (!navigator.requestMIDIAccess) {
      recent.current.say(
        tr("Web MIDI no está disponible. Usa un navegador compatible con HTTPS."),
      );
      return;
    }
    try {
      player.start();
      connect(await navigator.requestMIDIAccess());
    } catch {
      recent.current.say(
        tr("No se pudo abrir MIDI. Revisa el permiso del navegador."),
      );
    }
  }
  useEffect(() => {
    try {
      localStorage.setItem(storeKey, JSON.stringify(bindings));
    } catch {
      /* Session-only mapping. */
    }
  }, [bindings]);
  useEffect(() => {
    if (!access) return;
    const attached = new Set<MIDIInput>();
    const deferred = new Map<string, number>();
    let pedal = false;
    function onMessage(device: string, data: Uint8Array) {
      if (data.length !== 3) return;
      const [cmd, cc, v] = data,
        op = cmd & 240,
        channel = cmd & 15;
      const note = op === 128 || op === 144;
      if (op !== 176 && !note) return;
      const down = note ? op === 144 && v > 0 : v >= 64;
      const id = device + "/" + channel + "/" + op.toString(16) + "/" + cc;
      const noteId = device + "/" + channel + "/key/" + cc;
      const { target, bindings, waiting } = state.current;
      const { change, toggle, locked, begin, end } = recent.current;
      const sink = player.input;
      if (!note && (cc === 120 || cc === 123)) {
        release();
        deferred.clear();
        pedal = false;
        return;
      }
      if (locked) return;
      if (!note && cc === 64) {
        pedal = down;
        sink?.pedal?.(down);
        if (!pedal) {
          for (const [key, n] of deferred) {
            if (sink) sink.up(key, n);
            else player.engine?.release(n);
          }
          deferred.clear();
        }
        return;
      }
      const matches = (b: Binding) =>
        b.channel === channel &&
        b.device === device &&
        b.note === note &&
        b.cc === cc;
      if (waiting) {
        if (note && !down) return;
        if (isKnob(target) && note) {
          report(tr("Mueve una perilla que envíe CC."));
          return;
        }
        const binding = { channel, device, cc, note, target };
        const next = [
          ...bindings.filter(
            (b) => !matches(b) && (b.device !== device || b.target !== target),
          ),
          binding,
        ].slice(-80);
        state.current = { waiting: false, target, bindings: next };
        learn(false);
        set(next);
        pickups.current.clear();
        report(describe(binding) + " → " + target);
        return;
      }
      const binding = bindings.find(matches);
      if (binding) {
        const name = binding.target;
        if (isKnob(name)) {
          const pickup = pickups.current.get(binding) ?? new Pickup();
          pickups.current.set(binding, pickup);
          const current = currentCC(player.patch, name, sink);
          if (!pickup.read(v, current)) {
            report(
              name + tr(" · acerca el control a ") + Math.round(current * 127),
            );
            return;
          }
          const patch = changeCC(player.patch, name, v, sink);
          if (patch) {
            if (!commitTimer.current) begin();
            change(patch);
            clearTimeout(commitTimer.current);
            commitTimer.current = window.setTimeout(() => {
              end();
              commitTimer.current = 0;
            }, 240);
            pickup.remember(currentCC(player.patch, name, sink));
          } else if (name !== "Pista") {
            const steps = name === "Voicing" ? 8 : 2;
            pickup.remember(Math.round((v / 127) * steps) / steps);
          }
          report(name + " · " + v);
          return;
        }
        const key = note ? noteId : id;
        if (down && held.current.has(key)) return;
        if (down) held.current.add(key);
        else held.current.delete(key);
        if (name === "Transporte") {
          if (down) toggle();
        } else if (name === "Hold" || name === "Soltar") {
          if (down) sink?.action?.(name);
        } else sink?.modifier?.(key, name, down);
        return;
      }
      if (!note) return;
      if (down) {
        deferred.delete(noteId);
        if (sink) sink.down(noteId, cc, v / 127);
        else player.start().play(cc, v / 127);
      } else if (pedal && !sink?.pedal) deferred.set(noteId, cc);
      else if (sink) sink.up(noteId, cc);
      else player.engine?.release(cc);
    }
    function bind() {
      release();
      deferred.clear();
      pedal = false;
      for (const input of attached) input.onmidimessage = null;
      attached.clear();
      for (const input of access!.inputs.values()) {
        if (input.state === "disconnected") continue;
        attached.add(input);
        input.onmidimessage = (e) => {
          if (e.data) onMessage(input.id, e.data);
        };
      }
      total(attached.size);
    }
    bind();
    access.onstatechange = (e) => {
      if (
        e.port?.type === "input" &&
        (e.port.state === "disconnected" || !attached.has(e.port as MIDIInput))
      )
        bind();
    };
    return () => {
      if (commitTimer.current) {
        clearTimeout(commitTimer.current);
        commitTimer.current = 0;
        recent.current.end();
      }
      access.onstatechange = null;
      for (const input of attached) input.onmidimessage = null;
    };
  }, [access, player]);
  return (
    <>
      <Button aria-pressed={!!access} onClick={toggle}>
        {!access ? "MIDI" : count ? "MIDI · " + count : tr("MIDI · esperando")}
      </Button>
      {access && (
        <Button
          aria-pressed={expanded}
          onClick={() => {
            expand(!expanded);
            learn(false);
          }}
        >
          {tr("Mapear")}
        </Button>
      )}
      {access && expanded && (
        <div className="ka-rack hands">
          <div className="line">
            <b>MIDI Learn</b>
            <label>
              {tr("Destino")}
              <select
                className="ka-select"
                value={target}
                onChange={(e) => {
                  pick(e.target.value as Target);
                  learn(false);
                }}
              >
                <optgroup label={tr("Perilla CC")}>
                  {knobs.map((t) => (
                    <option key={t} value={t}>
                      {tr(t)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={tr("Botón o nota")}>
                  {buttons.map((t) => (
                    <option key={t} value={t}>
                      {tr(t)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <Button
              aria-pressed={waiting}
              onClick={() => {
                release();
                learn(!waiting);
              }}
            >
              {waiting ? tr("Cancelar") : tr("Aprender")}
            </Button>
            <span role="status">
              {waiting
                ? isKnob(target)
                  ? tr("Mueve una perilla.")
                  : tr("Pulsa una tecla o botón.")
                : feedback || tr("El mapa queda en este navegador.")}
            </span>
          </div>
          {bindings.length > 0 && (
            <div className="line">
              {bindings.map((b, i) => (
                <Button
                  key={i}
                  title={describe(b)}
                  aria-label={tr("Quitar mapa ") + tr(b.target)}
                  onClick={() => {
                    release();
                    set(bindings.filter((item) => item !== b));
                  }}
                >
                  {tr(b.target)} · {b.note ? "N" : "CC"}
                  {b.cc} ×
                </Button>
              ))}
            </div>
          )}
          <p>
            {tr("Los modificadores funcionan en Bloom. Pista selecciona la voz de Jardín. CC64 sostiene. Mueve cada perilla hasta cruzar el valor en pantalla.")}
          </p>
        </div>
      )}
    </>
  );
}
