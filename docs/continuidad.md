# Para que el proyecto dure

Qué hacer para que Opitascopio siga funcionando dentro de años, aunque cambien las personas, los teléfonos o las plataformas. No hace falta saber programar para la primera mitad.

## Si usas la app

**Saber qué versión tienes.** Está debajo de «Mis láminas». En **Ajustes**, arriba a la derecha, sale además el código exacto, por ejemplo `1.1.2 (39cdaea)`. Dilo cuando reportes un problema.

**Actualizarla.** Ábrela con internet. Si hay una versión nueva, el aviso sale solo en «Mis láminas»: toca **Actualizar**. También puedes ir a **Ajustes → Buscar versión nueva**. Tus láminas se conservan.

**Si no se actualiza,** sobre todo si tienes la 1.1.1 o una anterior:

1. Cierra la app del todo: súbela desde abajo y deslízala hacia afuera.
2. Ábrela con internet, espera unos diez segundos, ciérrala igual y ábrela otra vez.
3. Mira la versión debajo de «Mis láminas».

No borres la app para arreglarlo: en un iPhone se borran también las láminas. Si no queda otra salida, primero usa **Ajustes → Copiar todo**, revisa el fichero con **Comprobar una copia** y, ya con la app nueva, **Recuperar una copia**.

**No perder láminas.** Solo están en tu teléfono. Guarda una copia de vez en cuando, y siempre antes de cambiar de teléfono.

## Si mantienes el proyecto

### Lo que no puede depender de una sola persona

- [ ] La cuenta OpenOpitas tiene verificación en dos pasos y sus códigos de recuperación están guardados fuera del teléfono de una sola persona.
- [ ] El correo de esa cuenta sigue activo y al menos dos personas saben cómo recuperarlo.
- [ ] Al menos dos personas pueden publicar. Se agregan en **Settings → Collaborators**.
- [ ] Hay una copia completa fuera de GitHub: `git clone --mirror https://github.com/OpenOpitas/opitascopio.git`.

### Publicar un cambio

El detalle está en [mantenimiento.md](mantenimiento.md). En corto:

1. Cambiar, correr `npm test` y subir a `main`.
2. **Actions → Página web → Run workflow.** Sin este paso, los teléfonos no reciben nada.
3. Comprobar en un teléfono que la versión y su código cambiaron, y que se puede escanear, unir y exportar.
4. Si cambia lo que ve la persona, subir el número de versión y crear una versión en GitHub.

**Si una publicación salió mal:** revertir el cambio con `git revert`, subirlo y correr otra vez **Página web**. Los teléfonos recibirán la corrección como una versión más.

**No volver atrás de la 1.2.0.** Desde esa versión las láminas se guardan de otra forma, y una anterior no las sabe abrir. No se pierden, pero no se verían hasta poner otra vez una versión nueva. Si algo falla, conviene corregir hacia adelante. Antes de cambiar otra vez lo que se guarda: `npm run test:navegador` y `node src/pruebas/actualizar.mjs <versión anterior>/src`.

### Qué puede dejar de funcionar

| Qué cambia | Cómo se nota | Dónde se arregla |
|---|---|---|
| Apple o Google renombran los botones para instalar | La gente no encuentra «Agregar a Inicio» | `src/app/guia-instalar.js` |
| El iPhone cambia las reglas para compartir | «Compartir o guardar» muestra un error | `src/app/entregar.js` |
| Safari o Chrome cambian el acceso a la cámara | «No pude abrir la cámara» | `src/app/camara.js`, `microscopio-real.js` |
| GitHub retira una acción o una versión de Node.js | Un flujo sale en rojo en **Actions** | `.github/workflows/` |
| GitHub Pages deja de ser gratuito o de existir | El enlace no abre | Ver «Cambiar de sitio» |
| El formato de lo guardado en el teléfono | Láminas viejas que no abren | `src/app/almacen.js` y `copias.js`: toda versión nueva debe leer las anteriores |
| Un navegador deja de permitir obreros o comprimir | Unir tarda más, o no sale «Lámina completa» | `src/app/obreros.js`, `exportar.js`: hay salida para los dos casos |

**Dos veces al año, o cuando salga un iOS o Android nuevo:** instalarla desde cero en un iPhone y un Android, escanear una lámina real, unirla, exportarla, cortar internet y volver a abrirla. Anotar el resultado en [pruebas.md](pruebas.md).

### Cambiar de sitio

La app es una carpeta, `src/`, y funciona en cualquier alojamiento con `https`. No usa bases de datos ni servicios de nadie.

1. Copiar `src/` al sitio nuevo y poner un texto distinto en `SELLO`, en `src/sw.js`, cada vez que se publique.
2. Cambiar `pagina` y `enlace` en `src/app/creditos.js`, los enlaces de los README y la imagen de la hoja con el código QR.
3. **Avisar antes a quienes la usan:** las láminas están atadas a la dirección. En el sitio nuevo la app empieza vacía, y hay que pasar una copia de seguridad de una a otra.

Por eso conviene no cambiar de dirección sin necesidad. Un dominio propio desde temprano evita este problema.

### Sin GitHub y sin internet

Cada copia del repositorio lo tiene todo: código, pruebas, simulador y documentos. Con [Node.js](https://nodejs.org) se puede usar y desarrollar sin conexión: `npm start` abre el simulador y `npm run telefono` la sirve a un teléfono en la misma Wi-Fi. No hay dependencias que descargar.

### Pasarle el proyecto a alguien más

1. Leer, en orden: [README](../README.md), [cómo funciona](como-funciona.md), [guía técnica](../AGENTS.md) y [pruebas](pruebas.md).
2. Correr `npm test` y `npm start`, y hacer un escaneo simulado completo.
3. Hacer un cambio pequeño y publicarlo con alguien que ya lo haya hecho.
4. Repasar juntos la lista de «Lo que no puede depender de una sola persona».

La licencia Apache 2.0 permite que cualquiera continúe el proyecto, conservando los créditos de [NOTICE](../NOTICE), aunque OpenOpitas dejara de existir.
