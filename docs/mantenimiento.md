# Mantenimiento

Para quienes administran el repositorio.

## Quién aparece al publicar

La plataforma muestra la cuenta que sube el código y la que crea cada versión, aunque los commits no lleven nombres. El repositorio oficial se publica con la cuenta [OpenOpitas](https://github.com/OpenOpitas).

Cada copia del repositorio firma con la identidad de git de ese equipo. Para firmar como la comunidad:

```
git config user.name "OpenOpitas"
git config user.email "372616580+OpenOpitas@users.noreply.github.com"
git config credential.https://github.com.username "OpenOpitas"
```

Ese correo es el que GitHub da para no mostrar el verdadero. Las tres órdenes valen solo para esta carpeta: no cambian la cuenta de otros proyectos.

## Publicar por primera vez

1. Con la cuenta OpenOpitas, crear un repositorio vacío llamado `opitascopio`, sin README ni licencia: ya están aquí.
2. Conectar y subir:

   ```
   git remote add origin https://github.com/OpenOpitas/opitascopio.git
   git push -u origin main --follow-tags
   ```

3. En **Settings → General**, activar Issues y Discussions.
4. En **Settings → Code security**, activar **Private vulnerability reporting**: es el canal que prometen [SECURITY.md](../SECURITY.md) y el [código de conducta](../CODE_OF_CONDUCT.md).
5. En **Settings → Rules**, proteger `main`: que nadie pueda borrarla ni reescribir su historia. Cuando haya más manos, conviene exigir además pull request y pruebas en verde.
6. En **Issues → Labels**, crear `microscopio`, `error` e `idea`: las usan los formularios.
7. Crear la primera versión; hasta entonces, el enlace a «Versiones» del README estará vacío.
8. Agregar temas al repositorio: `histology`, `microscopy`, `slide-scanner`, `education`, `open-science`.

### Copias en otras plataformas

GitLab y Codeberg aceptan el mismo repositorio. Se agrega cada una como otro destino:

```
git remote add codeberg https://codeberg.org/openopitas/opitascopio.git
git push codeberg main --tags
```

Conviene que haya un solo lugar oficial para reportes y propuestas, y decirlo en la descripción de las copias.

## Usarlo sin computador

La carpeta `src/` es una página web completa. Servida por `https`, la cámara funciona directamente en el teléfono, sin código QR ni aviso de seguridad. El flujo **Página web** (`.github/workflows/pagina.yml`) la publica en GitHub Pages, y solo corre cuando alguien lo pide a mano: antes hay que elegir **Settings → Pages → GitHub Actions**.

En esa forma las grabaciones se quedan en el teléfono y la persona las comparte desde **Ajustes**. Para pedirle una prueba a alguien, se le manda la dirección terminada en `?probar`: pregunta si acepta grabar antes de empezar.

GitHub Pages exige que el repositorio sea público, salvo con un plan de pago. Cada publicación lleva su propio sello en `src/sw.js`; así los teléfonos notan que hay una versión nueva y la ofrecen en la pantalla principal y en **Ajustes**. Si se publica en otro sitio, hay que cambiar ese sello a mano. El mismo código sale junto a la versión, en **Ajustes**, para saber qué tiene cada teléfono.

## Cómo se instala

Quien va a usarla no tiene que saber qué es GitHub. Todo apunta a un solo enlace, el de `pagina` en `src/app/creditos.js`, y la pantalla guía según el teléfono. Los nombres de los botones están en `src/app/guia-instalar.js`; Apple y Google los cambian de vez en cuando, así que conviene revisarlos en sus guías con cada versión.

`docs/imagenes/instalar.png` es una captura de `src/hoja.html`. Si cambia la dirección o la hoja, hay que volver a tomarla.

## Sacar una versión

1. Cambiar el número en `package.json`, `src/app/creditos.js` y `CITATION.cff`. De ahí lo toma también `src/sw.js`. Las pruebas avisan si no coinciden.
2. Anotar los cambios en `CHANGELOG.md`.
3. `npm test`, y las comprobaciones de [pruebas.md](pruebas.md) que correspondan.
4. `npm run paquete` deja los `.zip` en `paquetes/`. El que incluye Node.js solo se puede armar en Windows.
5. Probar el `.zip` extraído en otra carpeta, y de verdad con un teléfono.
6. Crear la versión en GitHub, con una etiqueta como `v1.1.0`. Al publicarla, el flujo **Paquetes** arma los `.zip` y los adjunta solo, junto con la hoja del código QR. Si no arranca, se corre a mano en **Actions → Paquetes**, con esa etiqueta.
7. Correr a mano el flujo **Página web**: es lo que actualiza la app en los teléfonos.

## Agregar personas

Una fila en `AUTORES.md` y una línea en `personas`, en `src/app/creditos.js`: esa es la que aparece en la app, en **Acerca de**.

## Software de otros

El código no usa ninguna dependencia. El paquete para Windows incluye `node.exe`, de [Node.js](https://nodejs.org), con su propia licencia en `node/LICENSE.txt`.
