/* Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0 */
/* Qué decir en cada momento. Un solo aviso a la vez, por prioridad:
     1 peligro   2 no se puede seguir   3 lugar perdido   4 luz y lentes   5 foco   6 velocidad   7 dirección   8 confirmación
   Cada aviso: {id, nivel, tipo, ic, b, m, acc: [[acción, texto]], voz} */
Opitascopio.ayudas = (() => {
  const { plural } = Opitascopio.app, DIR = ['a la derecha', 'abajo a la derecha', 'hacia abajo', 'abajo a la izquierda', 'a la izquierda', 'arriba a la izquierda', 'hacia arriba', 'arriba a la derecha'];
  const seco = M => M >= 40 && M < 100;

  function foco(s, c) {
    const f = s.foco, M = c.M, en = f.sinPrisa || 0, falta = f.faltan.length && f.faltan.length < 9 ? plural(f.faltan.length, 'zona pendiente', 'zonas pendientes') : '';
    if (f.fase === 'espera') return { id: 'espera', tipo: '', ic: 'foco', b: 'Espera un momento', m: 'La cámara está enfocando' };
    if (f.fase === 'auto') return { id: 'auto', tipo: '', ic: 'foco', b: 'Enfocando sola', m: c.cap.enfoque === 'controlable' ? 'Pruebo siete posiciones del lente. No toques nada' : 'Le pedí al teléfono que busque otra vez. No toques nada' };
    if (f.fase === 'macro') return { id: 'macro', nivel: 5, tipo: 'ojo', ic: 'micro', b: 'Hace falta el macrométrico', m: `No alcanzo a enfocar con el lente ni con el micrométrico. Con ${M}× es seguro: mira la lámina de lado y gira la perilla grande despacio, hasta ver formas`, voz: 'No alcanzo a enfocar. Gira la perilla grande despacio, mirando la lámina de lado.' };
    if (f.fase === 'volver') return { id: 'volver', nivel: 1, tipo: 'peligro', ic: 'alto', b: 'No uses el macrométrico aquí', m: M === 100 ? 'El 100× casi toca la lámina y podría romperla. Baja la platina, limpia el aceite, enfoca con 10× y vuelve' : 'El 40× casi toca la lámina y podría romperla. Pasa al 10×, enfoca ahí y regresa girando el revólver', acc: [['volvi', 'Ya volví'], ['revisa', 'Con 10× sí enfoca']], voz: 'No uses la perilla grande con este objetivo. Vuelve al diez, enfoca ahí y regresa.' };
    if (f.fase === 'rescate') return c.sospecha ? { id: 'sospecha', tipo: 'ojo', ic: 'busca', b: 'Esto no es cosa de girar', m: 'Con 10× se ve y aquí no. Revisemos la lámina y el objetivo', acc: [['revisa', 'Qué revisar'], ['acepta', 'Guardar así'], ['salta', 'Dejar el hueco']] } : { id: 'rescate', tipo: 'ojo', ic: 'foco', b: 'Esta zona no enfoca', m: 'Puede ser un pliegue, una burbuja del montaje o tejido grueso', acc: [['acepta', 'Guardar así y marcarla'], ['salta', 'Dejar el hueco']] };
    // micrométrico: la persona gira y la app dice si mejora
    const g = f.girando && Math.abs(f.sube) > .02;
    if (g && f.sube > 0) return { id: 'fsube', tipo: '', ic: 'foco', b: 'Vas bien, sigue igual', m: falta || 'La imagen se está aclarando' };
    if (g && f.sube < 0 && f.picoG > f.guia + .06) return { id: 'fbaja', tipo: 'ojo', ic: 'cambio', b: M >= 40 ? 'Ahora hacia el otro lado' : 'Te pasaste, regresa un poco', m: falta || 'La imagen se está perdiendo' };
    if (en > 9) return { id: 'fotro', tipo: 'ojo', ic: 'cambio', b: 'Prueba hacia el otro lado', m: 'Muy despacio, con la perilla pequeña', acc: [['muestra', 'Muéstrame'], ...(M >= 40 ? [['revisa', 'Nada lo aclara']] : [])] };
    const lado = f.lado ? ' El lente llegó a su tope' : '';
    return { id: 'micro', tipo: 'ojo', ic: 'foco', b: M >= 40 ? 'Gira un poco la perilla pequeña' : 'Reenfoca con la perilla pequeña', m: falta ? falta + '. Junto lo nítido de cada plano' : `Hacia cualquier lado, te digo si mejora.${lado}`, voz: 'Gira un poco la perilla pequeña.' };
  }

  /** Por qué no se pudo guardar una foto. En todos los casos la app espera: no se toma otra hasta resolverlo. */
  const SIN_GUARDAR = {
    lleno: {
      b: 'No queda espacio en el teléfono',
      m: 'Libera un poco y toca el botón. La última foto sigue aquí y las demás están guardadas',
      acc: [['reintenta', 'Ya liberé espacio']],
    },
    ventana: {
      b: 'Esta lámina está abierta en otra ventana',
      m: 'Allí hay fotos más nuevas. Cierra la otra y abre lo más reciente: la última foto de aquí no se guardará',
      acc: [['recarga', 'Abrir lo más reciente']],
    },
    memoria: {
      b: 'El teléfono se quedó sin memoria',
      m: 'Cierra otras apps. Las fotos anteriores están guardadas: repite solo la última',
      acc: [['reintenta', 'Seguir']],
    },
    fallo: {
      b: 'No pude guardar la última foto',
      m: 'Sigue aquí, en la memoria. No cierres la app hasta que se guarde',
      acc: [['reintenta', 'Guardarla ahora']],
    },
  };

  /** s: salida del motor. c: contexto {M, cap, guiado, modo, brujula, fotos, seg perdido, sinEspacio, auto, retoma...}. */
  function elegir(s, c) {
    const L = [], pon = (nivel, a) => L.push({ nivel, ...a }), vel = c.vel;
    if (c.sinEspacio) pon(2, { id: 'guardar-' + c.sinEspacio, tipo: 'mal', ic: 'alto', ...SIN_GUARDAR[c.sinEspacio] });
    if (s.pregunta) pon(3, { id: 'pregunta', tipo: 'ojo', ic: 'ayuda', b: '¿Es el mismo corte de antes?', m: 'Se parece mucho, pero dos cortes seguidos casi no se distinguen. Tú sabes si cambiaste', acc: [['mismo', 'Sí, el mismo'], ['otroCorte', 'No, es otro'], ...(c.seriados == null ? [['soloUno', 'Solo hay un corte']] : [])] });
    else if (s.bloqueo === 'telefono') pon(3, { id: 'telefono', tipo: 'mal', ic: 'tel', b: 'El teléfono se movió', m: `Se ve un borde negro. Córrelo ${ladoBorde(s.senales.borde)} hasta que desaparezca`, acc: c.real ? [['encuadrar', 'Volver a encuadrar']] : null });
    else if (s.estado === 'perdido') {
      const t = c.perdido; pon(3, { id: 'perdido' + (t > 9 ? 2 : 1), tipo: 'mal', ic: 'busca', b: c.retoma ? 'Busca una zona conocida' : 'Perdí el lugar', m: c.confirma ? 'Creo reconocerlo. Mueve un poco para confirmar' : c.retoma ? 'Monta la lámina y muévela hasta que la reconozca' : 'Vuelve despacio hacia lo último que capturaste. Tus fotos están a salvo', acc: t > 9 ? [['fragmento', 'Empezar un fragmento aquí'], ['cambioObj', 'Cambié de objetivo'], ['otraLam', 'Es otra lámina']] : t > 4 ? [['dondeEstaba', 'Ver dónde estaba']] : null });
    } else if (s.estado === 'vidrio') pon(3, { id: 'vidrio', tipo: 'ojo', ic: 'busca', b: 'Aquí solo hay vidrio', m: 'Sin tejido a la vista no puedo seguirte. Regresa, o busca otro pedazo', acc: c.perdido > 8 ? [['nadaMas', 'No hay más tejido']] : null });
    if (s.bloqueo === 'mota' || s.bloqueo === 'burbuja') { const g = s.bloqueo === 'burbuja'; pon(4, { id: s.bloqueo, tipo: 'ojo', ic: 'ojo', b: g && c.M === 100 ? '¿Una burbuja en el aceite?' : g ? 'Una mancha grande no se mueve' : 'Hay una mota en un lente', m: g && c.M === 100 ? 'Gira el revólver un poco a cada lado, sin pasar el 40×. Si sigue, limpia y pon otra gota' : 'No se mueve con la lámina. Gira el ocular: si gira con él, está ahí', acc: [['limpie', 'Ya limpié'], ['sigueAsi', 'Seguir así']] }); }
    if (s.bloqueo === 'parpadeo') pon(4, { id: 'parpadeo', tipo: 'ojo', ic: 'luz', b: 'La luz parpadea', m: 'Sube el brillo de la lámpara o usa otra. Las bandas quedarían en las fotos', acc: [['sigueParp', 'Seguir así']] });
    if (s.bloqueo === 'oscuro') pon(4, { id: 'oscuro', tipo: 'ojo', ic: 'luz', b: 'Está muy oscuro', m: 'Sube la lámpara o abre el diafragma' });
    if (s.senales?.saturado > .3 && !s.bloqueo) pon(4, { id: 'quemado', tipo: 'ojo', ic: 'luz', b: 'Demasiada luz', m: 'Baja la lámpara. No muevas el condensador' });
    if (c.luzCambio) pon(4, { id: 'luz', tipo: '', ic: 'luz', b: 'Cambió la luz', m: 'Ya la compensé. No hace falta que hagas nada' });
    if (s.senales?.lento) pon(6, { id: 'lento', tipo: 'ojo', ic: 'calor', b: 'El teléfono va lento', m: 'Quizá esté caliente. Mueve más despacio o haz una pausa', acc: [['pausa', 'Pausar']] });
    if (s.estado === 'siguiendo' && !s.bloqueo) {
      const completo = ['completo', 'con_huecos'].includes(s.plan.estado) && !c.forzado, ff = s.foco?.fase;
      if (vel > 1500) pon(6, { id: 'vel', tipo: 'ojo', ic: 'ojo', b: 'Ve más lento', m: 'Así puedo tomar la foto' });
      if ((s.lugar || ff === 'volver' || ff === 'macro') && !s.foco?.listo && ff && ff !== 'ok' && vel < 300) { const a = foco(s, c); pon(a.nivel || 5, a); }
      else if (!c.enIsla && !s.lugar) pon(7, c.hay < .13 ? { id: 'sintejido', tipo: '', ic: 'busca', b: c.hay < .04 ? 'Solo veo vidrio' : 'Trae más tejido al marco', m: c.hay < .04 ? 'Mira la lámina sin microscopio y lleva el tejido hacia la luz' : 'Para empezar necesito ver un poco más', acc: c.quieto > 5 ? [['hayTejido', 'Sí hay tejido aquí']] : null } : { id: 'primera', tipo: '', ic: 'cam', b: 'Quédate quieto', m: 'Voy a tomar la primera foto' });
      else if (completo) pon(7, { id: 'fin', tipo: 'bien', ic: 'si', b: s.plan.estado === 'completo' ? 'Este pedazo está completo' : 'Terminaste este pedazo', m: s.plan.dejados ? `Dejaste ${plural(s.plan.dejados, 'hueco', 'huecos')}. ¿Hay más tejido en la lámina?` : '¿Hay más tejido en la lámina? Muévela para buscarlo', acc: [['revisar', 'No, revisar']] });
      else if (!s.plan.objetivo && s.plan.abiertos?.length && !s.lugar) pon(7, { id: 'otroF', tipo: 'bien', ic: 'cambio', b: 'Este pedazo está completo', m: `Al otro fragmento le ${s.plan.abiertos.length === 1 ? 'falta 1 hueco' : `faltan ${s.plan.abiertos.length} huecos`}. Vuelve a él o termina aquí`, acc: [['otroFrag', 'Ver a cuál volver'], ['revisar', 'Terminar']] });
      else if (s.lugar && s.foco?.listo) pon(7, c.auto ? { id: 'quieto', tipo: '', ic: 'cam', b: 'Ahí, quieto', m: 'Tomando la foto' } : { id: 'toca', tipo: 'bien', ic: 'cam', b: 'Listo y nítido', m: 'Toca el botón para tomar la foto' });
      else if (c.esperaMov) pon(7, { id: 'quitada', tipo: '', ic: 'desh', b: 'Foto quitada', m: 'Muévete, o toca el botón para repetirla aquí' });
      else if (!c.guiado && !c.forzado) pon(7, { id: 'libre', tipo: '', ic: 'mano', b: 'Muévete a donde quieras', m: 'Las líneas amarillas muestran por dónde sigue el tejido' });
      else if (s.ir) { const o = s.plan.objetivo, dx = s.ir.x - s.pos.x, dy = s.ir.y - s.pos.y, n = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8, d = Math.hypot(o.x - s.pos.x, o.y - s.pos.y); const lento = s.sinAvance > 8; pon(7, d < 70 && !lento ? { id: 'casi', tipo: '', ic: 'cam', b: 'Casi, un poco más', m: 'Encaja el marco en el hueco punteado' } : { id: 'dir' + n, tipo: '', ic: 'flecha', giro: n * 45, acc: lento ? [['tope', 'La platina no llega más allá'], ['alreves', 'Va al revés']] : null, b: s.aleja ? 'Te alejas del hueco' : c.forzado ? 'Vamos a repetir una foto' : 'Lleva el marco al hueco', m: c.brujula ? c.brujula(dx, dy) : `Está ${DIR[n]} en la imagen`, voz: c.brujula ? c.brujula(dx, dy) : `Sigue ${DIR[n]}` }); }
    }
    if (s.estado !== 'siguiendo' && s.foco && ['macro', 'volver'].includes(s.foco.fase)) { const a = foco(s, c); pon(a.nivel === 1 ? 1 : 2.5, a); } else if (s.estado === 'perdido' && s.foco?.fase === 'micro' && (s.medida?.n ?? 1) < .3) pon(2.5, { ...foco(s, c), m: 'Está borroso: primero recupera la imagen, luego busco el lugar' });
    return L.sort((a, b) => a.nivel - b.nivel)[0] || { id: 'nada', nivel: 9, tipo: '', ic: 'mano', b: 'Sigue explorando', m: 'Mueve la lámina despacio' };
  }
  const ladoBorde = b => !b ? 'un poco' : [Math.abs(b.x) > .02 ? (b.x > 0 ? 'hacia la izquierda' : 'hacia la derecha') : '', Math.abs(b.y) > .02 ? (b.y > 0 ? 'hacia arriba' : 'hacia abajo') : ''].filter(Boolean).join(' y ') || 'un poco';

  /** Evita el parpadeo de mensajes: cada uno dura lo necesario para leerse, salvo que llegue algo más urgente. */
  class Cola {
    constructor() { this.a = null; this.t = -9; }
    poner(n, t) { const a = this.a; if (a && a.id === n.id) { const cambia = a.b !== n.b || a.m !== n.m || JSON.stringify(a.acc) !== JSON.stringify(n.acc); if (!cambia || t - this.t < .35) return null; this.a = n; this.t = t; return { ...n, mismo: true }; } const min = !a ? 0 : a.nivel <= 3 ? .6 : a.id.startsWith('dir') || a.id === 'quieto' || a.id === 'casi' ? .35 : 1.1; if (a && n.nivel >= a.nivel && t - this.t < min) return null; this.a = n; this.t = t; return n; }
  }
  /* Animaciones breves de «Muéstrame». */
  const DEMO = {
    micro: '<svg viewBox="0 0 300 74" aria-hidden="true"><circle cx="70" cy="37" r="27" fill="#40308c"/><circle cx="70" cy="37" r="13" fill="#d92f6c"/><g><animateTransform attributeName="transform" type="rotate" values="-22 70 37;22 70 37;-22 70 37" dur="2.6s" repeatCount="indefinite"/><path d="M70 12v12" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g><path d="M110 22c10 8 10 22 0 30" fill="none" stroke="#1b1433" stroke-width="3"/><text x="132" y="33" font-size="15" font-weight="700" fill="#1b1433">La pequeña, en el centro</text><text x="132" y="53" font-size="13" fill="#5f5875">Un poquito y espera</text></svg>',
  };
  const HTML_MUESTRA = () => `<div class="demo">${DEMO.micro}</div><p style="margin:14px 0">Gira la perilla <b>pequeña</b> un poquito, suelta y mira la barra. Si baja, gira al otro lado. La perilla <b>grande</b> solo con 4× o 10×.</p><button class="b" data-a="cierraH" style="width:100%">Entendido</button>`, HTML_REVISAR = M => `<ol class="lista">${REVISAR(M).map(q => `<li><b>${q[0]}</b>${q[1]}</li>`).join('')}</ol><button class="b" data-a="arreglado" style="width:100%">Ya lo revisé, probar otra vez</button>`;
  const REVISAR = M => [['¿El cubreobjetos mira hacia arriba?', 'Con la lámina al revés, el 10× enfoca pero el 40× no llega'], ...(seco(M) ? [['¿El 40× tiene aceite?', 'Se ve velado y girar no lo arregla. Límpialo con papel para lentes'], ['¿Hay dos cubreobjetos o uno muy grueso?', 'El 40× necesita unos 0,17 mm']] : [['¿Hay aceite entre el objetivo y la lámina?', 'El 100× no enfoca en seco'], ['¿La punta tiene polvo o aceite viejo?', 'Límpiala con papel para lentes']]), ['¿El revólver encajó del todo?', 'Debe sentirse un clic']];
  return { elegir, Cola, DEMO, HTML_MUESTRA, HTML_REVISAR, DIR };
})();
