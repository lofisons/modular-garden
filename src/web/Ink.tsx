import { tr } from "../language";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  SchemePicker,
  SchemeSummary,
  CustomSchemeEditor,
} from "../components/lofisounds/react/ui/scheme";
import { Button } from "../components/lofisounds/react/ui/keys";
import {
  SCHEME_KEY,
  type SchemeChoice,
  type Paint,
  readChoice,
  loadChoice,
  paint,
  paintOf,
  customReads,
  withMode,
  withCustom,
} from "../components/lofisounds/core/schemes";

const personal = "mg-ink";
function readPersonal(): SchemeChoice | undefined {
  try {
    const chosen = localStorage.getItem(personal);
    if (chosen) return readChoice(JSON.parse(chosen));
    const mode = localStorage.getItem("mg-theme");
    if (
      !localStorage.getItem(SCHEME_KEY) &&
      (mode === "dark" || mode === "light")
    )
      return readChoice({ scheme: "lofisons", mode });
  } catch {
    /* A portable HTML can have no origin storage. */
  }
}

function videoColors({ tokens }: Paint) {
  if (!tokens) return;
  return [
    tokens.background,
    tokens.foreground,
    tokens["band-orange"],
    tokens["band-sky"],
    tokens["band-lilac"],
    tokens["band-green"],
    tokens.peach,
  ];
}

// The site's setting is the starting point. A garden-specific change stays
// local to this instrument, including on the same origin as other apps.
export function useInk() {
  const [chosen, override] = useState(readPersonal);
  const [shared, site] = useState(() => loadChoice());
  const [media] = useState(() => matchMedia("(prefers-color-scheme: dark)"));
  const [system, setSystem] = useState(media.matches);
  const current = chosen ?? shared;
  const appearance = useMemo(() => paintOf(current, system), [current, system]);
  const colors = useMemo(() => videoColors(appearance), [appearance]);
  useEffect(() => {
    const changed = () => setSystem(media.matches);
    const storage = (e: StorageEvent) => {
      if (!e.key || e.key === SCHEME_KEY) site(loadChoice());
      if (!e.key || e.key === personal) override(readPersonal());
    };
    media.addEventListener("change", changed);
    window.addEventListener("storage", storage);
    return () => {
      media.removeEventListener("change", changed);
      window.removeEventListener("storage", storage);
    };
  }, [media]);
  useLayoutEffect(() => {
    const root = document.documentElement;
    paint(root, appearance);
    root.toggleAttribute("data-palette", !!appearance.tokens);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute(
        "content",
        getComputedStyle(document.body).backgroundColor,
      );
    window.dispatchEvent(new Event("garden:paint"));
  }, [appearance]);
  function set(choice?: SchemeChoice) {
    override(choice);
    try {
      if (choice) localStorage.setItem(personal, JSON.stringify(choice));
      else {
        localStorage.removeItem("mg-theme");
        localStorage.removeItem(personal);
      }
    } catch {
      /* A preference can also last just this visit. */
    }
  }
  return {
    current,
    set,
    colors,
    dark: appearance.dark,
    flip: () => set(withMode(current, appearance.dark ? "light" : "dark")),
  };
}

export function Inks({ ink }: { ink: ReturnType<typeof useInk> }) {
  const [open, show] = useState(false);
  return (
    <div className="inkChoice">
      <SchemeSummary value={ink.current} onOpen={() => show(true)} />
      {open && (
        <Picker
          current={ink.current}
          close={() => show(false)}
          save={ink.set}
        />
      )}
    </div>
  );
}
function Picker({
  current,
  close,
  save,
}: {
  current: SchemeChoice;
  close: () => void;
  save: (choice?: SchemeChoice) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, choose] = useState(current);
  const [custom, edit] = useState(false);
  const ok =
    value.scheme !== "custom" ||
    !value.custom ||
    customReads(value.custom).reads;
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={tr("Tinta del jardín")}
      className="inkPicker"
      onCancel={(e) => {
        e.preventDefault();
        if (custom) edit(false);
        else close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="caption">
        <b>{custom ? tr("Tinta propia") : tr("Tinta del jardín")}</b>
        <Button onClick={() => (custom ? edit(false) : close())}>
          {custom ? tr("← Volver") : tr("Cerrar")}
        </Button>
      </div>
      <p>
        {custom ? (
          <>
            {tr("Elige")} <strong>paper</strong> {tr("para el fondo,")} <strong>ink</strong>{" "}
            {tr("para las líneas y")} <strong>accent</strong> {tr("para lo que suena.")}
          </>
        ) : (
          <>
            {tr("Usa")}{" "}
            <strong>{value.custom ? "edit your own" : "make your own"}</strong>{" "}
            {tr("para mezclar tus tintas.")} <strong>{tr("Invernadero")}</strong> {tr("usa la misma hasta que elijas otra allí.")}
          </>
        )}
      </p>
      {custom ? (
        <CustomSchemeEditor value={value} onValueChange={choose} />
      ) : (
        <SchemePicker
          value={value}
          onValueChange={choose}
          onEditCustom={() => {
            choose(withCustom(value, {}));
            edit(true);
          }}
        />
      )}
      {!ok && (
        <p role="alert">
          {tr("Separa más los tonos del papel y la tinta para que se lea el texto.")}
        </p>
      )}
      <div className="line">
        <Button
          onClick={() => {
            save();
            close();
          }}
        >
          {tr("Seguir a lofisons")}
        </Button>
        <Button
          variant="primary"
          disabled={!ok}
          onClick={() => {
            save(value);
            close();
          }}
        >
          {tr("Usar en el jardín")}
        </Button>
      </div>
    </dialog>
  );
}
