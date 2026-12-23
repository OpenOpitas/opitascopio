# Seguridad · Security

## Avisar de un problema

No abras un reporte público. Usa **Security → Report a vulnerability** en el repositorio de GitHub: solo lo ven quienes mantienen el proyecto. Cuenta qué pasa, cómo repetirlo y qué podría causar.

Se corrige la última versión publicada.

## Qué cuida el programa

- El servidor atiende **solo en la red local** e intenta dejar fuera las redes privadas virtuales, que reconoce por el nombre de su conexión. Sin `--telefono` ni `--red`, atiende solo en el mismo equipo.
- Solo acepta grabaciones de quien tenga el código que genera cada computador, y nunca reemplaza lo ya guardado.
- Las grabaciones solo se pueden leer desde ese mismo computador, y no desde una página ajena abierta en él.
- El certificado y su clave se crean en cada equipo, en `src/.local/`, y no se comparten. **No subas esa carpeta.**
- No hay cuentas, analítica ni peticiones a internet.

## Lo que conviene saber

- El certificado es propio, así que el navegador avisa. En una red que no controlas, alguien podría hacerse pasar por tu computador: úsalo en una red de confianza.
- Las láminas pueden mostrar datos de personas. Ver [docs/privacidad.md](docs/privacidad.md).

---

## Reporting a problem

Please do not open a public issue. Use **Security → Report a vulnerability** on GitHub: only the maintainers can see it. Tell us what happens, how to reproduce it and what it could cause. The latest released version is the one that gets fixed.

The server only listens on the local network, only accepts recordings from whoever has the code generated on that computer, and only lets that same computer read them back. The certificate and its key are created on each machine in `src/.local/` and must never be shared. Use it on a network you trust.
