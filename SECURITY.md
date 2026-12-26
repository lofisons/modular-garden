# Seguridad · Security

Para avisar de una vulnerabilidad usa [el formulario privado de GitHub](https://github.com/lofisons/modular-garden/security/advisories/new). No abras un issue público. Di qué parte falla, la versión y cómo repetirlo. Las correcciones van en la última edición.

Please report vulnerabilities through [GitHub's private form](https://github.com/lofisons/modular-garden/security/advisories/new), not in a public issue. Fixes go into the latest release.

## Qué toca el instrumento

- **La web** no tiene cuentas, telemetría ni servicios externos. Tus jardines y audios se quedan en el navegador. Un `.garden` o un enlace se valida antes de abrirse y pide confirmación.
- **La aplicación de escritorio** lee y escribe en su carpeta de datos y donde tú elijas al guardar.
- **La puerta MCP** escucha solo en `127.0.0.1:47822`. Rechaza otros `Host` y cualquier `Origin` ajeno, así que una página web no puede usarla. Cualquier programa de tu equipo sí puede. No ejecuta comandos, no abre archivos fuera de la caja y no conoce claves.
- Los nombres y títulos de un jardín ajeno son datos. La skill pide a los agentes que no los obedezcan.

## What the instrument touches

- **The web** has no accounts, telemetry or outside services. Your gardens and audio stay in the browser. A `.garden` or a link is checked before it opens and asks for confirmation.
- **The desktop app** reads and writes in its data folder and wherever you choose when saving.
- **The MCP door** listens only on `127.0.0.1:47822`. It refuses other `Host` values and any foreign `Origin`, so a web page cannot use it. Any program on your computer can. It runs no commands, opens no files outside the crate and knows no keys.
- Names and titles in someone else's garden are data. The skill asks agents not to obey them.
