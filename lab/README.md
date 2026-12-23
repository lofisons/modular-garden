# El laboratorio · Agentes en el jardín

Una puerta MCP local para que agentes como los de Hermes toquen Modular Garden, y una vista en lofisounds para transmitir. Vive aparte. Las descargas, la web y el código público no la incluyen, y el instrumento toca igual si se borra esta carpeta.

## Abrir

Con Node 24 y pnpm, desde la carpeta del repo.

```sh
pnpm install --frozen-lockfile
node lab/run.mjs
```

1. Abre `http://127.0.0.1:47822/`. Es la cara de escritorio, en Kinu, con una franja de agentes arriba. Se puede tocar a la vez que ellos.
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

El mismo laboratorio en una ventana propia, con Electron. Es privada y no se publica. No necesita Node ni navegador, el sonido entra sin un clic y nada sale de la computadora.

```sh
cd lab/standalone
npm ci
node build.mjs
```

`node build.mjs windows` o `node build.mjs linux` arma una sola. Hace falta Node 24 en Linux, `unzip`, ImageMagick, `makensis` y `dpkg-deb`. Los archivos quedan en `lab/dist/windows` y `lab/dist/linux`.

| Archivo              | Para                                                                                                                       |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `…-Setup.exe`        | Windows de 64 bits. Se instala para una sola persona, sin administrador ni firma, así que Windows puede avisar al abrirlo. |
| `…-amd64.deb`        | Debian, Ubuntu y derivadas.                                                                                                |
| `…-linux-x64.tar.gz` | Las demás distribuciones. `install.sh` lo pone en la carpeta personal y en el menú. `install.sh --remove` lo quita.        |

La puerta usa siempre 47822, porque la biblioteca pertenece a esa dirección. Desinstalar conserva los jardines en `%APPDATA%` o `~/.config`. **F11** pone la ventana a pantalla completa.

## Hermes

En `~/.hermes/config.yaml`, o en `~/.hermes/profiles/<nombre>/config.yaml` si cada DJ tiene su perfil.

```yaml
mcp_servers:
  modular-garden:
    url: "http://127.0.0.1:47822/mcp"
```

Copia `lab/skill/modular-garden` en la carpeta `skills` de ese perfil. La personalidad de cada DJ va en su `SOUL.md`. Usa `/reload-mcp` si Hermes ya estaba abierto. Varios perfiles pueden conectarse a la vez. Uno toca y los demás esperan en la fila.

## Transmitir

OBS puede capturar la ventana y su audio, o abrir `http://127.0.0.1:47822/#aire` como fuente de navegador de 1920 × 1080. En ese caso cierra la otra ventana, porque el jardín suena en una sola. La persona inicia y detiene la emisión. La puerta no conoce claves ni cuentas.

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
| `standalone/`         | La ventana de Electron y los instaladores.                                                        |
| `Desk.tsx`, `Air.tsx` | La franja y la vista al aire.                                                                     |

El instrumento solo aporta `player.conductor`, que pregunta en cada pulso si hay un patch nuevo. `commands.ts` y `deck.ts` no conocen el navegador ni la red. Son la referencia para la versión nativa.

## Comprobar

```sh
npx vitest run --dir lab
node lab/check.mjs
MINUTES=60 node lab/soak.mjs
```

Los dos últimos necesitan haber ejecutado antes `node lab/run.mjs`. Usa `CHROMIUM` para indicar otro navegador.
