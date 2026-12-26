import { tr } from "../language";
import {
  keyboard,
  knob,
  envelopePoints,
} from "../components/lofisounds/core/geometry";
import { note } from "../music";
const ink = "currentColor",
  paper = "var(--ground)",
  accent = "var(--tone)",
  blue = "var(--channel-1)",
  pink = "var(--channel-3)",
  green = "var(--channel-2)",
  peach = "var(--channel-4)";
function tag(x: number, y: number, value: string, sz = 15, color = ink) {
  return (
    <text
      x={x}
      y={y}
      fill={color}
      stroke="none"
      textAnchor="middle"
      style={{ fontSize: sz, fontFamily: "var(--mono)", fontWeight: 600 }}
    >
      {value}
    </text>
  );
}
function dial(v: number, sz = 71) {
  const {
    ticks,
    needle,
    ring: { c, r },
    shade,
    travel,
  } = knob(sz, v);
  return (
    <>
      <circle cx={c + 2} cy={c + 2} r={r} fill={ink} />
      <circle cx={c} cy={c} r={r} fill={paper} />
      <path d={shade} fill={blue} stroke="none" opacity={0.35} />
      {ticks.map(({ from, to, long }, i) => (
        <line
          key={i}
          x1={from[0]}
          y1={from[1]}
          x2={to[0]}
          y2={to[1]}
          strokeWidth={long ? 2 : 1}
        />
      ))}
      <path d={travel} strokeWidth={2} />
      <path d={"M" + needle.from + "L" + needle.to} strokeWidth={2.5} />
    </>
  );
}
function figure(id: string) {
  const times = (n: number, fn: (i: number) => React.ReactNode) =>
    Array.from({ length: n }, (_, i) => <g key={i}>{fn(i)}</g>);
  if (id === "bloom") {
    const k = keyboard(48, 2);
    return (
      <g transform="translate(15,9)">
        {k.whites.map((key, i) => (
          <g key={key}>
            <rect
              x={i * 38}
              width="38"
              height="104"
              fill={[48, 52, 55, 59, 62].includes(key) ? peach : paper}
            />
            {tag(19 + i * 38, 94, note(key), 13)}
          </g>
        ))}
        {k.blacks.map(({ pitch, at }) => (
          <rect
            key={pitch}
            x={at * 38 - 12}
            width="24"
            height="59"
            fill={ink}
          />
        ))}
      </g>
    );
  }
  if (id === "drums") {
    return (
      <g transform="translate(12,6)">
        {["BD", "SD", "HH"].map((row, i) => (
          <g key={row}>
            {tag(17, 42 + 32 * i, row)}
            {times(16, (j) => (
              <rect
                x={40 + 33.5 * j}
                y={23 + 32 * i}
                width="29.5"
                height="24"
                fill={
                  [
                    [0, 8],
                    [4, 12, 15],
                    [0, 4, 7, 10, 13],
                  ][i].includes(j)
                    ? [accent, pink, blue][i]
                    : paper
                }
              />
            ))}
          </g>
        ))}
        {times(16, (j) => tag(55 + 33.5 * j, 14, String(j + 1), 13))}
        <path d="M546 55V79 M555 55V79" strokeWidth={2} />
      </g>
    );
  }
  if (id === "growth" || id === "midi") {
    const values =
      id === "growth"
        ? [0.45, 0.28, 0.8, 0.05, 0.25, 0.18, 0.11]
        : [0.16, 0.3, 0.52, 0.69];
    const labels =
      id === "growth"
        ? ["DENS", tr("CAMBIO"), "MEM", tr("DERIVA"), "TENS", tr("PULSO"), tr("CICLO")]
        : ["CC 20", "CC 38", "CC 66", "CC 88"];
    const w = 600 / values.length;
    return values.map((v, i) => (
      <g key={i} transform={"translate(" + (w * (i + 0.5) - 36) + ",14)"}>
        {dial(v)}
        {tag(36, 93, labels[i], 14)}
        {id === "midi" && i < 3 && (
          <path
            d="M85 34h47l-9 -7m9 7l-9 7"
            stroke={i === 1 ? accent : ink}
            strokeWidth="2.4"
          />
        )}
        {id === "midi" && i === 2 && (
          <circle cx="36" cy="36" r="44" stroke={accent} strokeWidth="2.8" />
        )}
      </g>
    ));
  }
  if (id === "sound") {
    const pts = envelopePoints({
      attack: 0.88,
      decay: 0.85,
      sustain: 0.5,
      release: 0.8,
    }).map((q) => [45 + 535 * q.x, 88 - q.y * 78]);
    return (
      <>
        <path
          d={"M" + pts.join("L") + "Z"}
          fill={peach}
          fillOpacity={0.52}
          strokeWidth={2.5}
        />
        {pts.slice(1).map(([x, y], i) => (
          <g key={i}>
            <rect
              x={x - 6}
              y={y - 6}
              width="12"
              height="12"
              fill={i === 2 ? ink : paper}
              strokeWidth={2.4}
            />
            {tag(x, 112, "ADSR"[i], 17)}
          </g>
        ))}
      </>
    );
  }
  if (id === "ensemble") {
    return (
      <>
        <rect x="227" y="5" width="146" height="34" fill={ink} />
        {tag(300, 28, "BLOOM · C", 18, paper)}
        <path
          d="M300 39V56H72V74M300 56H528V74M224 56V74M376 56V74"
          strokeWidth="2"
        />
        {["PAD", tr("BAJO"), "LEAD", tr("AIRE")].map((name, i) => (
          <g key={i}>
            <rect x={10 + 152 * i} y="74" width="124" height="39" />
            <circle
              cx={28 + i * 152}
              cy="94"
              r="7"
              fill={[pink, green, blue, peach][i]}
            />
            {tag(86 + 152 * i, 99, name, 16)}
          </g>
        ))}
      </>
    );
  }
  if (id === "motion") {
    return (
      <>
        <rect x="12" y="7" width="245" height="106" />
        <path
          d="M12 86 C32 87 70 108 91 78 S120 20 139 65 S184 62 210 30"
          strokeWidth="2.8"
          stroke={accent}
        />
        <path d="M12 30 H257 M210 7V113" />
        <rect
          x="203"
          y="23"
          width="14"
          height="14"
          fill={paper}
          strokeWidth="2"
        />
        <path d="M271 60h47l-9 -7m9 7l-9 7" />
        {[tr("CORTE"), tr("ECO")].map((name, i) => (
          <g key={i} transform={"translate(" + (345 + i * 134) + ",16)"}>
            {dial(i === 0 ? 0.8 : 0.7)}
            {tag(36, 90, name)}
          </g>
        ))}
      </>
    );
  }
  if (id === "watch") {
    return [
      [14, 7, 196, 108],
      [286, 7, 108, 108],
      [476, 7, 61, 108],
    ].map(([x, y, w, h], i) => (
      <g key={i}>
        <rect x={x} y={y} width={w} height={h} />
        <circle cx={x + w / 2} cy="48" r="25" fill={[blue, pink, green][i]} />
        <circle cx={x + w / 2} cy="48" r="8" fill={paper} />
        {tag(x + w / 2, 99, ["16:9", "1:1", "9:16"][i])}
      </g>
    ));
  }
  if (id === "plates") {
    return (
      <>
        {[82, 518].map((x, i) => (
          <g key={x}>
            <circle cx={x} cy="61" r="54" fill={paper} />
            {times(56, (j) => {
              const t = (j / 56) * Math.PI * 2,
                far = 40 + 10 * Math.abs(Math.sin(t * 7 + i)),
                lit = j < [22, 39][i];
              return (
                <line
                  x1={x + 38 * Math.sin(t)}
                  y1={61 - 38 * Math.cos(t)}
                  x2={x + far * Math.sin(t)}
                  y2={61 - far * Math.cos(t)}
                  strokeWidth={1.8}
                  stroke={lit ? [accent, blue][i] : ink}
                  opacity={lit ? 1 : 0.35}
                />
              );
            })}
            <circle cx={x} cy="61" r="20" fill="none" />
            <circle cx={x} cy="61" r="5" fill="none" />
            {tag([165, 435][i], 68, "AB"[i], 20)}
          </g>
        ))}
        <path d="M200 61H400" strokeWidth={5} />
        {times(5, (i) => (
          <path d={"M" + (200 + 50 * i) + " 80v" + (i % 2 ? 6 : 10)} />
        ))}
        <rect x="246" y="42" width="26" height="38" fill={paper} />
        <path d="M259 46v30" stroke={accent} strokeWidth={2.5} />
      </>
    );
  }
  if (id === "harvest") {
    return (
      <>
        {times(110, (i) => {
          const a =
            43 *
            (0.3 + 0.7 * Math.abs(Math.cos(i * 0.7))) *
            (0.18 + 0.82 * Math.sin(i * 0.135) ** 2);
          return (
            <path
              d={"M" + (18 + i * 5.15) + " " + (61 - a) + "v" + 2 * a}
              strokeWidth={3}
              stroke={i > 63 ? accent : ink}
            />
          );
        })}
        <rect x="342" y="8" width="245" height="106" />
        <path d="M342 8l13 0 -13 13z M587 114h-13l13 -13z" fill={ink} />
      </>
    );
  }
  if (id === "roll") {
    return (
      <g transform="translate(13,8)">
        {times(17, (i) => (
          <path d={"M" + i * 35.8 + " 0v104"} opacity={i % 4 ? 0.28 : 1} />
        ))}
        {times(9, (i) => (
          <path d={"M0 " + i * 13 + "H573"} opacity={0.4} />
        ))}
        {[0, 7, 0, 4, 5, 0, 2, 4, 0, 1, 0, 4, 3, 0, 6, 5].map(
          (v, i) =>
            v > 0 && (
              <rect
                x={i * 35.8}
                y={v * 13}
                key={i}
                width={i % 3 ? 35 : 70}
                height="13"
                fill={v === 2 ? ink : blue}
              />
            ),
        )}
        <path d="M215 0v104" stroke={accent} strokeWidth="3" />
      </g>
    );
  }
  if (id === "record" || id === "harmony") {
    const four = id === "harmony",
      words = four ? ["Am7", "Fmaj7", "Cmaj7", "G7"] : ["C", "F"];
    return (
      <g transform="translate(17,0)">
        {times(17, (i) => (
          <path d={"M" + i * 35.3 + " 22v82"} opacity={i % 4 ? 0.23 : 1} />
        ))}
        {words.map((w, i) => (
          <g key={i}>
            <rect
              x={i * (four ? 141.2 : 317.7)}
              y="35"
              width={four ? 141 : 211}
              height="55"
              fill={[pink, blue, peach, green][i]}
            />
            {tag(
              i * (four ? 141.2 : 317.7) + (four ? 70 : 106),
              69,
              w,
              23,
              "var(--on, var(--ground))",
            )}
          </g>
        ))}
        {four
          ? ["VI", "IV", "I", "V"].map((w, i) => (
              <g key={i}>{tag(70 + i * 141, 20, w)}</g>
            ))
          : tag(264, 67, tr("PAUSA"), 15)}
      </g>
    );
  }
  return (
    <g transform="translate(12,0)">
      {["Luz", "Mesas", "La última taza"].map((name, i) => (
        <g key={name}>
          <rect
            x={[0, 144, 432][i]}
            y="6"
            width={[144, 288, 144][i]}
            height="32"
            fill={[blue, pink, peach][i]}
          />
          {tag([72, 288, 504][i], 28, name, 15, "var(--on, var(--ground))")}
        </g>
      ))}
      {times(8, (i) => (
        <path d={"M" + i * 72 + " 38v77"} opacity={0.45} />
      ))}
      {times(32, (i) => (
        <rect
          x={i * 18}
          y={51 + [8, 0, 0, 16][Math.floor(i / 4) % 4]}
          width="16"
          height="11"
          fill={blue}
        />
      ))}
      {times(16, (i) => (
        <rect
          x={144 + i * 18}
          y={88 + (i % 2) * 10}
          width="16"
          height="10"
          fill={accent}
        />
      ))}
    </g>
  );
}
export function Diagram({ name }: { name: string }) {
  return (
    <svg
      className="diagram"
      viewBox="0 0 600 122"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      {figure(name)}
    </svg>
  );
}
