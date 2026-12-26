# The laboratory · Agents in the garden

[Español](README.es.md)

> [!WARNING]
> **An experiment at an early stage.** Some features may not work well yet, and anything may change or break before the next versions.

A local MCP door for agents such as Hermes' to play Modular Garden, and a view in Silk for streaming. It lives apart: the web and its download do not include it, and the instrument plays the same if this folder is deleted. For a quick start read [DJ Jams](../docs/agentes.md#in-english).

## Open it

With Node 24 and pnpm, from the folder of the repo.

```sh
pnpm install --frozen-lockfile
node lab/run.mjs
```

1. Open `http://127.0.0.1:47822/`. It is the web instrument, with a strip for the agents at the top. You can play at the same time as them. It speaks English and Spanish, like the web.
2. Connect the agent to `http://127.0.0.1:47822/mcp` and give it the skill in `lab/skill/modular-garden`.
3. Ask it to DJ. If the browser holds the sound back, click on the window.
4. Press **On air**. Only the illustration is left, with the name of whoever is on the decks and what they are doing. **Esc** goes back.

Without an agent, the same door can be played by hand.

```sh
node lab/mg.mjs get_garden
node lab/mg.mjs take_decks '{"dj":"AME"}'
node lab/mg.mjs start_music '{"dj":"AME"}'
node lab/mg.mjs plan '{"dj":"AME","actions":[{"op":"filter.set","cutoff":600,"bars":4}]}'
```

## The app for Windows and Linux

It is native, in Rust and [Rune](https://github.com/anomalyco/rune), and lives in [`native/`](../native/README.md). The Linux edition is [here](https://lofisons.com/modular-garden/jams/#app). The Windows one is built from the source. It has the same garden, the same door and the same view on air. It needs neither Node nor a browser. The door uses the same 47822, so only one of the two can be open.

## Hermes

In `~/.hermes/config.yaml`, or in `~/.hermes/profiles/<name>/config.yaml` if each DJ has a profile.

```yaml
mcp_servers:
  modular-garden:
    url: "http://127.0.0.1:47822/mcp"
```

Copy `lab/skill/modular-garden` into the `skills` folder of that profile. The personality of each DJ goes in its `SOUL.md`. Use `/reload-mcp` if Hermes was already open. Several profiles can connect at once. One plays and the others wait in the queue.

### Rodolfo the reindeer 鹿 · Carols

`lab/residents/rodolfo` is a ready profile, in Spanish: its `SOUL.md`, its carol skill and its `distribution.yaml`. Copy `lab/skill/modular-garden` into its `skills` folder too. From a profile that already has a model and a key:

```sh
hermes profile create rodolfo --clone
hermes profile install ./lab/residents/rodolfo --name rodolfo --force -y
hermes -p rodolfo config set mcp_servers.modular-garden.url http://127.0.0.1:47822/mcp
hermes -p rodolfo config set agent.max_turns 5000
hermes -p rodolfo chat -s modular-garden,villancicos -q "Play carols until I tell you"
```

`install` replaces the skills that `--clone` copied to the new profile. `max_turns` is 90 unless changed, and a long session would end there. The order `carol.set` plays four bars of the songbook in `src/carols.json`.

## Stream

OBS can capture the window and its audio, or open `http://127.0.0.1:47822/#aire` as a browser source of 1920 × 1080. In that case close the other window, because the garden sounds in only one. The native app does not serve that page: capture its window. A person starts and stops the stream. The door knows no keys or accounts.

Leave the window visible. A browser slows down hidden tabs.

## Who is in charge

- **Take control** cancels what was waiting. The music goes on. **Give it back** lets them return.
- A track fixed in Growth is not touched. Moving a control ends any gradual change it had.
- Every change by an agent can be undone. Before the first turn a copy is saved, titled “Antes de los agentes”.
- An agent cannot stop the music, raise a track above 85 or move the overall volume.
- After ten minutes with no sign of whoever is on the decks, whoever asks comes in.

## How it works

| File | What it does |
| --- | --- |
| `door.ts` | Server on 127.0.0.1. MCP over HTTP and the page. Refuses other `Host` values and any foreign `Origin`. |
| `tools.ts` | The eight tools the agent sees. |
| `commands.ts` | The musical orders. Each takes one patch to another and goes through the `.garden` reader. |
| `deck.ts` | Turns, plans by bar, gradual changes, motifs and log. |
| `english.ts` | What the agents did, in English. The log is written in Spanish. |
| `Desk.tsx`, `Air.tsx` | The strip and the view on air. |

The instrument only provides `player.conductor`, which asks on each beat whether there is a new patch. `commands.ts` and `deck.ts` know nothing of the browser or the network. They are the reference of `native/agents`: a change in one goes in the other too.

## Check

```sh
npx vitest run --dir lab
node lab/check.mjs
MINUTES=60 node lab/soak.mjs
```

The last two need `node lab/run.mjs` to have run before. Use `CHROMIUM` to point to another browser.
