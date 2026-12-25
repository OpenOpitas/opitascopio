/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Lo primero que ve quien abre el enlace: cómo dejar la app en su teléfono, con los mismos dibujos y palabras
   que va a encontrar en él. En un computador muestra el código QR para seguir en el teléfono.
   Los nombres de los botones salen de las guías de Apple y de Google para Latinoamérica, de diciembre
   de 2026. */
Opitascopio.guiaInstalar = (() => {
  const A = Opitascopio.app, { $, raiz, ic, aj, guardarAj, avisar, P, E, ir } = A;
  const In = Opitascopio.instalar, Cr = Opitascopio.creditos;
  const UA = navigator.userAgent;
  // ?como=iphone, android… muestra cada caso sin tener ese teléfono
  const forzado = new URLSearchParams(location.search).get('como');

  const esApple = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
  const esAndroid = /Android/.test(UA);
  /** Dentro de otra app, como Instagram, no se puede instalar. En otros navegadores cambia dónde está todo:
      es más claro llevar a la persona a Safari o a Chrome, que además son los probados. */
  const AJENOS_APPLE = /FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|YaBrowser/;
  const AJENOS_ANDROID = /; wv\)|FBAN|FBAV|Instagram|SamsungBrowser|Firefox|OPR\/|EdgA|MiuiBrowser|HuaweiBrowser/;
  const enOtra = esApple ? !/Safari\//.test(UA) || AJENOS_APPLE.test(UA) : AJENOS_ANDROID.test(UA);

  function caso() {
    if (forzado) return forzado;
    if (In.instalada() || In.recienInstalada) return 'instalada';
    if (esApple) return enOtra ? 'iphone-otra' : /CriOS/.test(UA) ? 'iphone-chrome' : 'iphone';
    if (esAndroid) return enOtra ? 'android-otra' : 'android';
    return 'computador';
  }

  /* ---------- pasos de cada teléfono ---------- */

  const COMPARTIR = ['comp', 'Toca Compartir',
    'Es este dibujo. Suele estar abajo; si no lo ves, toca primero el menú que está junto a la dirección'];
  const FINAL = ['si', 'Toca «Agregar», arriba', 'Si aparece «Abrir como app web», déjalo activado'];
  const PASOS = {
    iphone: [COMPARTIR,
      ['cuadroMas', 'Baja y toca «Agregar a Inicio»',
        'En algunos teléfonos dice «Añadir a pantalla de inicio»'], FINAL],
    'iphone-chrome': [['comp', 'Toca Compartir', 'Está arriba, a la derecha de la dirección'],
      ['cuadroMas', 'Baja y toca «Agregar a la pantalla principal»', ''], ['si', 'Toca «Agregar»', '']],
    'iphone-otra': [
      ['puntos', 'Abre el menú de esta ventana', 'Tres puntos o el dibujo de compartir, en una esquina'],
      ['ir', 'Toca «Abrir en Safari»', 'Si no aparece, copia el enlace aquí abajo y pégalo en Safari']],
    android: [['puntos', 'Toca los tres puntos', 'Arriba a la derecha, junto a la dirección'],
      ['cuadroMas', 'Toca «Instalar y crear acceso directo»',
        'En algunos teléfonos dice «Agregar a la pantalla principal»'],
      ['si', 'Toca «Instalar»', '']],
    'android-otra': [['ir', 'Primero ábrela en Chrome', 'Aquí no se puede instalar bien. Toca el botón de abajo']],
  };

  const CUADRO_MAS = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10a3 3 0 013 3v10'
    + 'a3 3 0 01-3 3H7a3 3 0 01-3-3V7a3 3 0 013-3zM12 8.500v7M8.500 12h7"/></svg>';
  const dibujo = n => `<span class="dibujo">${n === 'cuadroMas' ? CUADRO_MAS : ic(n)}</span>`;
  const paso = ([icono, titulo, nota]) => `<li>${dibujo(icono)}<span><b>${titulo}</b>
    ${nota ? `<small>${nota}</small>` : ''}</span></li>`;
  const lista = quien => `<ol class="guiaPasos">${PASOS[quien].map(paso).join('')}</ol>`;

  const direccion = () => location.origin + location.pathname.replace(/index\.html$/, '');
  const boton = (accion, texto, clase = 'b') => (
    `<button class="${clase}" data-a="${accion}">${texto}</button>`);

  function contenido(quien) {
    if (quien === 'instalada') {
      return {
        titulo: 'Ya está en tu teléfono',
        texto: 'Cierra esta página y ábrela con este icono, desde tu pantalla de inicio.',
      };
    }
    if (quien === 'computador') {
      const codigo = Opitascopio.qr.qrEnSvg(direccion(), 'Código QR para abrir Opitascopio en el teléfono');
      return {
        titulo: 'Sigue en tu celular',
        texto: 'Abre la cámara del celular, apúntale a este código y toca el enlace que aparece.',
        cuerpo: `<div class="guiaQR">${codigo}</div>`,
      };
    }
    if (quien === 'android' && In.conBoton) {
      return {
        titulo: 'Instala Opitascopio',
        texto: 'Toca el botón y acepta. Queda como cualquier otra app.',
        principal: boton('instalarYa', 'Instalar'),
      };
    }
    const botones = {
      'iphone-otra': boton('copiarE', 'Copiar el enlace'),
      'android-otra': boton('abrirC', 'Abrir en Chrome'),
    };
    const cortos = quien.endsWith('otra');
    return {
      titulo: 'Instala Opitascopio',
      texto: cortos ? 'Falta un paso antes de instalarla:' : 'Son tres toques:',
      cuerpo: lista(quien), principal: botones[quien] ?? '',
    };
  }

  const PROMESA = 'Gratis y sin cuenta. Después funciona sin internet, y tus láminas no salen '
    + 'de tu teléfono.';
  const cierre = quien => (quien === 'computador' ? 'Ver la demostración aquí' : 'Usarla sin instalar');

  /** ¿Conviene empezar por aquí? Si la persona dice que no, no se insiste: queda en Ajustes. */
  const toca = () => In.deBolsillo && !In.instalada() && !aj.sinInstalar;

  P.instalar = {
    n: 'Instalar',
    notas: [
      ['Sin tienda ni cuenta', 'Se abre un enlace y la app queda en la pantalla de inicio.'],
      ['Reconoce el teléfono',
        'Muestra solo los pasos de ese teléfono, con los nombres que la persona va a ver.'],
      ['Desde un computador', 'Enseña un código QR para seguir en el celular.']],
    ver() {
      const quien = caso(), c = contenido(quien), ya = quien === 'instalada';
      // quien llega por primera vez en un computador no necesita ver el laboratorio
      document.body.classList.toggle('invitado', quien === 'computador' && toca());
      const icono = $('link[rel=icon]').href; // en un solo HTML el dibujo va adentro
      raiz.innerHTML = `<div class="cu comoInstalar">
        <img src="${icono}" width="84" height="84" alt="Icono de ${Cr.nombre}">
        <h1>${c.titulo}</h1><p>${c.texto}</p>${c.cuerpo ?? ''}
        ${ya ? '' : `<p class="dim pq">${PROMESA}</p>`}</div>
        <div class="pie">${c.principal ?? ''}${ya ? '' : boton('sinInstalar', cierre(quien), 'b t')}</div>`;
      Object.assign(E.acc, {
        instalarYa: () => In.pedir(),
        abrirC: () => {
          const sin = direccion().replace(/^https?:\/\//, '');
          location.href = `intent://${sin}#Intent;scheme=https;package=com.android.chrome;end`;
        },
        copiarE: async () => {
          const bien = await navigator.clipboard?.writeText(direccion()).then(() => true, () => false);
          avisar(bien ? 'Enlace copiado. Pégalo en Safari' : direccion());
        },
        sinInstalar: () => {
          document.body.classList.remove('invitado');
          aj.sinInstalar = true;
          guardarAj();
          ir(aj.modo ? 'laminas' : 'bienvenida');
          if (Opitascopio.espacio?.enSafariSinInstalar()) {
            avisar('Safari borra lo guardado si pasas una semana sin abrirla. Instálala cuando puedas');
          }
        },
      });
    },
  };

  /** Si cambia algo mientras se mira la guía (Android ya deja instalar, o terminó), se vuelve a dibujar. */
  In.alCambiar = () => E.actual === 'instalar' && P.instalar.ver();

  return { toca, caso };
})();
