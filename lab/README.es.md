# El laboratorio · Agentes en el jardín

[English](README.md)

> [!WARNING]
> **Un experimento en etapa temprana.** Algunas funciones pueden no andar bien todavía, y cualquier cosa puede cambiar o romperse antes de las próximas versiones.

Una puerta MCP local para que agentes como los de Hermes toquen Modular Garden, y una vista en Silk para transmitir. Vive aparte: la web y su descarga no la incluyen, y el instrumento toca igual si se borra esta carpeta. Para empezar rápido lee [DJ Jams](../docs/agentes.md).

## Abrir

Con Node 24 y pnpm, desde la carpeta del repo.

```sh
pnpm install --frozen-lockfile
node lab/run.mjs
```

1. Abre `http://127.0.0.1:47822/`. Es el instrumento de la web, con una franja de agentes arriba. Se puede tocar a la vez que ellos. Habla español e inglés, como la web.
2. Conecta el agente a `http://127.0.0.1:47822/mcp` y dale la skill de `lab/skill/modular-garden`.
3. Pídele que pinche. Si el navegador retiene el sonido, haz un clic en la ventana.
4. Pulsa **Al aire**. Queda solo la ilustración, con el nombre de quien pincha y lo que va haciendo. **Esc** vuelve.

Sin agente, la misma puerta se toca a mano.

```sh
node lab/mg.mjs get_garden
node lab/mg.mjs take_decks '{"dj":"AME"}'
node lab/mg.mjs start_music '{"dj":"AME"}'
node lab/mg.mjs plan '{"dj":"AME","actions":[{"op":"filter.set","cutoff":600,"bars":4}]}'
```

## La aplicación para Windows y Linux

Es nativa, en Rust y [Rune](https://github.com/anomalyco/rune), y vive en [`native/`](../native/README.es.md). La edición para Linux [se descarga aquí](https://lofisons.com/es/modular-garden/jams/#app). La de Windows se compila. Tiene el mismo jardín, la misma puerta y la misma vista al aire. No necesita Node ni navegador. La puerta usa el mismo 47822, así que solo una de las dos puede estar abierta.

## Hermes

En `~/.hermes/config.yaml`, o en `~/.hermes/profiles/<nombre>/config.yaml` si cada DJ tiene su perfil.

```yaml
mcp_servers:
  modular-garden:
    url: "http://127.0.0.1:47822/mcp"
```

Copia `lab/skill/modular-garden` en la carpeta `skills` de ese perfil. La personalidad de cada DJ va en su `SOUL.md`. Usa `/reload-mcp` si Hermes ya estaba abierto. Varios perfiles pueden conectarse a la vez. Uno toca y los demás esperan en la fila.

### Rodolfo el reno 鹿 · Villancicos

`lab/residents/rodolfo` es un perfil listo: su `SOUL.md`, su skill de villancicos y su `distribution.yaml`. Copia dentro de su carpeta `skills` también `lab/skill/modular-garden`. Desde un perfil que ya tenga modelo y clave:

```sh
hermes profile create rodolfo --clone
hermes profile install ./lab/residents/rodolfo --name rodolfo --force -y
hermes -p rodolfo config set mcp_servers.modular-garden.url http://127.0.0.1:47822/mcp
hermes -p rodolfo config set agent.max_turns 5000
hermes -p rodolfo chat -s modular-garden,villancicos -q "Pincha villancicos hasta que te diga"
```

`install` reemplaza las skills que `--clone` copió al perfil nuevo. `max_turns` vale 90 si no se cambia, y una sesión larga se cortaría ahí. La orden `carol.set` toca cuatro compases del cancionero en `src/carols.json`.

## Transmitir

OBS puede capturar la ventana y su audio, o abrir `http://127.0.0.1:47822/#aire` como fuente de navegador de 1920 × 1080. En ese caso cierra la otra ventana, porque el jardín suena en una sola. La aplicación nativa no sirve esa página: captura su ventana. La persona inicia y detiene la emisión. La puerta no conoce claves ni cuentas.

Deja la ventana visible. Un navegador frena las pestañas ocultas.

## Quién manda

- **Tomar el control** cancela lo que estaba en espera. La música sigue. **Devolver a los agentes** los deja volver.
- Una pista fija en Cultivo no se toca. Mover un control termina el cambio gradual que tuviera ese control.
- Cada cambio de un agente se puede deshacer. Antes del primer turno se guarda una copia con el título «Antes de los agentes».
- Un agente no puede detener la música, subir una pista de 85 ni mover el volumen general.
- Tras diez minutos sin señales de quien pincha, entra quien lo pida.

## Cómo funciona

| Archivo               | Qué hace                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| `door.ts`             | Servidor en 127.0.0.1. MCP por HTTP y la página. Rechaza otros `Host` y cualquier `Origin` ajeno. |
| `tools.ts`            | Las ocho herramientas que ve el agente.                                                           |
| `commands.ts`         | Las órdenes musicales. Cada una lleva de un patch a otro y pasa por el lector de `.garden`.       |
| `deck.ts`             | Turnos, planes por compás, cambios graduales, motivos y bitácora.                                 |
| `english.ts`          | Lo que hicieron los agentes, en inglés. La bitácora se escribe en español.                        |
| `Desk.tsx`, `Air.tsx` | La franja y la vista al aire.                                                                     |

El instrumento solo aporta `player.conductor`, que pregunta en cada pulso si hay un patch nuevo. `commands.ts` y `deck.ts` no conocen el navegador ni la red. Son la referencia de `native/agents`: un cambio en una de las dos va también en la otra.

## Comprobar

```sh
npx vitest run --dir lab
node lab/check.mjs
MINUTES=60 node lab/soak.mjs
```

Los dos últimos necesitan haber ejecutado antes `node lab/run.mjs`. Usa `CHROMIUM` para indicar otro navegador.
