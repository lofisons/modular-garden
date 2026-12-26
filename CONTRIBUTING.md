# Contribuir · Contributing

[English below](#in-english)

Gracias por cuidar el jardín. Puedes escribir en español o en inglés.

**Ideas y fallas.** Abre un [issue](https://github.com/lofisons/modular-garden/issues). Cuenta qué hiciste, qué esperabas y qué sonó. Un `.garden` ayuda mucho, si no lleva audio ajeno.

**Cambios.** Antes de algo grande, abre un issue. Lee [la brújula](README.md#nuestra-brújula) y [CLAUDE.md](CLAUDE.md), que explica dónde vive cada cosa y cómo comprobarla, para personas y para agentes. Necesitas Node 24 y pnpm. La aplicación de escritorio necesita además Rust.

```sh
pnpm install --frozen-lockfile
pnpm test && pnpm test:ui && pnpm test:agents
pnpm build && pnpm build:web && pnpm test:browser
```

- Un cambio en la música va en `src/` y en `native/`. `cargo test`, `node native/compare.mjs` y `node native/parity.mjs` comparan los dos.
- Todo está en español y en inglés. Los textos de la web pasan por `tr()` y su inglés va en `src/english.json`. El de la ventana y los agentes, en `native/english.json`. Las lecciones y los documentos tienen su pareja `.en`.
- `src/components/silk/` y `native/app/silk*/` son copias. No se editan aquí.
- No añadas GitHub Actions. Las pruebas se corren a mano.
- Suma al [historial](CHANGELOG.md) lo que alguien notaría al tocar.
- Comparte solo sonidos que puedas ceder.

El código es MIT y `native/app` es GPL-3.0. Lo que aportas queda bajo la misma licencia que la carpeta donde vive.

## In English

Thanks for tending the garden. Write in English or Spanish.

**Ideas and faults.** Open an [issue](https://github.com/lofisons/modular-garden/issues). Say what you did, what you expected and what you heard. A `.garden` helps a lot, if it holds nobody else's audio.

**Changes.** Before something large, open an issue. Read [the compass](README.en.md#our-compass) and [CLAUDE.md](CLAUDE.md), in Spanish, which says where each thing lives and how to check it, for people and for agents. You need Node 24 and pnpm, and Rust for the desktop app. Run the checks above.

- A change in the music goes in `src/` and in `native/`. `cargo test`, `node native/compare.mjs` and `node native/parity.mjs` compare the two.
- Everything is in Spanish and in English. The web's texts go through `tr()`, with their English in `src/english.json`. The window's and the agents' is in `native/english.json`. Lessons and documents have their `.en` pair. If you only write one of the two languages, say so and we will add the other.
- `src/components/silk/` and `native/app/silk*/` are copies and are not edited here.
- Do not add GitHub Actions. Checks are run by hand.
- Add to the [changelog](CHANGELOG.en.md) what someone would notice while playing.
- Share only sounds you may give away.

The code is MIT and `native/app` is GPL-3.0. What you contribute falls under the license of the folder it lives in.
