// Interfaz de CreaTuVideo. Solo habla con el proceso principal mediante window.ctv (ver preload.js).
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
let ajustes = null;
let ocupado = false;
let BL = "dianchi";                                     // linea cuyo formulario/contador esta activo: "dianchi" | "diegao"
const KB = (L = BL) => (L === "diegao" ? "briefDiegao" : "brief");      // donde se guarda el formulario de cada linea
const KD = (L = BL) => (L === "diegao" ? "disenoDiegao" : "diseno");    // y su texto de diseño
function conLinea(L, fn) { const a = BL; BL = L; try { return fn(); } finally { BL = a; } }

// ---------------------------------------------------------------- navegacion
function ir(v) {
  $$(".vista").forEach((e) => e.classList.toggle("activa", e.id === "v-" + v));
  $$(".nav-b").forEach((b) => b.classList.toggle("activo", b.dataset.v === v));
  if (v === "dianchi" || v === "diegao") { BL = v; actualizarContador(); }
  $("#barra-estado").classList.toggle("oculto", v !== "dianchi" && v !== "diegao" && !(gen && !gen.fin));   // el conteo de videos queda fijo al pie, solo en Dianchi y Diegao
  if (v === "ajustes") comprobarEntorno();
  if (v === "cortar") ctListar();
  if (v === "grabacion") gbEntrar(); else gbSalir();
  if (v === "ajustes") actualizarCuenta();
}
$$(".nav-b").forEach((b) => b.addEventListener("click", () => ir(b.dataset.v)));
$$("[data-ir]").forEach((b) => b.addEventListener("click", () => ir(b.dataset.ir)));

// ---------------------------------------------------------------- registro
const logEl = $("#log");
function escribir(t) { logEl.textContent += t + "\n"; if (logEl.textContent.length > 120000) logEl.textContent = logEl.textContent.slice(-80000); logEl.scrollTop = logEl.scrollHeight; }
// progreso de la generacion: el motor imprime "CTV_PROGRESO <modo> <i> <n> <slug>" al empezar cada video
let gen = null;
const FASES_TXT = { guiones: "Escribiendo los guiones con ChatGPT", preparar: "Preparando voz, tiempos y cortes", verificar: "Verificando tiempos", descargar: "Descargando imágenes y clips", hoja: "Preparando hoja de contacto", render: "Creando los videos" };
function lineaProgreso(l) {
  const m = l.match(/^CTV_PROGRESO (\w+) (\d+) (\d+) (\S+)/); if (!m) return false;
  if (!gen) gen = { plan: 1, render: 0 };
  Object.assign(gen, { modo: m[1], i: Number(m[2]), n: Number(m[3]), slug: m[4], fin: false });
  if (gen.modo === "render") gen.render = Math.max(gen.render, gen.i - 1);
  pintarProgreso(); return true;
}
function pintarProgreso() {
  const el = $("#brief-contador"); if (!el || !gen || !gen.n) return;
  const orden = gen.plan > 1 ? (gen.fases || ["verificar", "descargar", "render"]).indexOf(gen.modo) : 0, fi = Math.max(0, orden);
  const hechasFase = gen.fin && !gen.detenido ? gen.n : gen.i - 1;
  const pct = Math.min(100, Math.round(((fi * gen.n + hechasFase) / (gen.plan * gen.n)) * 100));
  const term = gen.modo === "render" ? (gen.fin && !gen.detenido ? gen.n : gen.render) : (gen.plan > 1 || gen.fin ? gen.render : 0);
  const faltan = Math.max(0, gen.n - term);
  el.className = "contador fijo progreso";
  el.innerHTML = "";
  const f1 = document.createElement("div"); f1.className = "prog-fila";
  const a = document.createElement("span"); a.innerHTML = (gen.fin ? "✔ " : "") + "<b></b>"; a.querySelector("b").textContent = (gen.fin && gen.modo === "render" ? "Listo: videos generados" : (FASES_TXT[gen.modo] || "Procesando") + (gen.plan > 1 ? " (fase " + (fi + 1) + " de " + gen.plan + ")" : ""));
  const b = document.createElement("span"); b.textContent = gen.fin ? "Terminado" : "Video " + Math.min(gen.i, gen.n) + " de " + gen.n + " · " + gen.slug;
  if (gen.detenido) { a.innerHTML = "<b>Proceso detenido</b>"; b.textContent = "Se canceló lo que faltaba"; }
  f1.appendChild(a); f1.appendChild(b);
  if (!gen.fin) { const d = document.createElement("button"); d.type = "button"; d.className = "peligro mini-b"; d.textContent = "■ Detener"; d.addEventListener("click", detener); f1.appendChild(d); }
  const bar = document.createElement("div"); bar.className = "prog-barra"; bar.innerHTML = "<i></i>"; bar.firstChild.style.width = pct + "%";
  const f2 = document.createElement("div"); f2.className = "prog-fila chico"; f2.textContent = "Generados: " + term + " de " + gen.n + " · Faltan: " + faltan + " · " + pct + " %";
  el.appendChild(f1); el.appendChild(bar); el.appendChild(f2);
}
window.ctv.onLog((t) => {
  for (const l of String(t).split(/\r?\n/)) { const m = l.match(/^OK (.+(?:infografia|animtexto|subtitulado)_.+\.mp4)\s*$/); if (m) ifVideoListo(m[1]); }
  const limpias = String(t).split(/\r?\n/).filter((l) => !lineaProgreso(l) && !lineaGuion(l));
  if (limpias.length) escribir(limpias.join("\n"));
  if (forzandoUpd && $("#modal-upd-estado")) { const u = limpias.filter((l) => /Descargando|Actualizado|Reiniciando|Aviso/.test(l)).pop(); if (u) $("#modal-upd-estado").textContent = u; }
});
window.ctv.onBusy((b) => {
  ocupado = b;
  bloqueoActualizar(b);
  if (!b && gen) { if (gen.plan === 1) { gen.fin = true; gen.detenido = detenido; pintarProgreso(); gen = null; } }
  if (!b) detenido = false;
  $("#ind-busy").classList.toggle("oculto", !b);
  $("#b-cancel").disabled = !b;
  $$("[data-run], .run-pr, #b-upd-ir").forEach((x) => { if (b) x.disabled = true; else if (x.id !== "b-upd-ir") x.disabled = false; });
});
$("#b-limpiar").addEventListener("click", () => (logEl.textContent = ""));
$("#b-cancel").addEventListener("click", () => window.ctv.cancel());

// ---------------------------------------------------------------- iconos (SVG en linea)
const ICO = {
  auto: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  carpeta: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  guion: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
  eventos: '<svg viewBox="0 0 24 24"><path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/></svg>',
  imagen: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 9"/></svg>',
  video: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/></svg>',
  resultados: '<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0-4-4m4 4 4-4M5 19h14"/></svg>',
  diseno: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.6-.2-1-.6-1.4-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2H17a4 4 0 0 0 4-4c0-4-4-7.3-9-7.3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7" r="1"/></svg>',
  generar: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m10 8.5 5 3.5-5 3.5z"/></svg>',
  aviso: '<svg viewBox="0 0 24 24"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/></svg>',
  dianchi: '<svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="6"/><path d="M12 15v6M9 21h6M9.5 7a3 3 0 0 1 2-1.5"/></svg>',
  inicio: '<svg viewBox="0 0 24 24"><path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></svg>',
  grabacion: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="13" height="12" rx="2"/><path d="m15 10 6-3v10l-6-3"/><circle cx="8.5" cy="12" r="2.2"/></svg>',
  cortar: '<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/></svg>',
  claude: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/></svg>',
  ajustes: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>',
  subtitulado: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 14h4M13 14h4M7 17h2M11 17h6"/></svg>',
  personalizados: '<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="12" rx="2"/><path d="m3 8 3-4h4L7 8m3 0 3-4h4l-3 4m3 0 3-4"/><path d="m10 13 4 2-4 2z"/></svg>',
  animtexto: '<svg viewBox="0 0 24 24"><path d="M4 6V4h12v2M10 4v12M7 16h6"/><path d="M16 12h4M18 12v8M16 20h4"/><path d="m19 4 .5 1.2L20.7 5.7l-1.2.5L19 7.4l-.5-1.2-1.2-.5 1.2-.5z"/></svg>',
  infografia: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 17v-4M12 17V8M17 17v-6"/><path d="m15 5.5.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z"/></svg>',
  precio: '<svg viewBox="0 0 24 24"><path d="M3 10v4a1 1 0 0 0 1 1h3l11 5V4L7 9H4a1 1 0 0 0-1 1z"/><path d="M7 15l1.4 4.2a1 1 0 0 0 1 .8h1a1 1 0 0 0 1-1.2L10.5 16.5M21 9.5v5"/></svg>',
  diegao: '<svg viewBox="0 0 24 24"><path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11.2V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.8M22 9v6"/></svg>',
  clienta: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  duena: '<svg viewBox="0 0 24 24"><path d="M3 9 5 4h14l2 5"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v8h14v-8M10 20v-4h4v4"/></svg>',
};
function pintarIconos() {
  $$("[data-ico]").forEach((e) => { e.classList.add("ico"); e.innerHTML = ICO[e.dataset.ico] || ""; });
  const orden = ["guion", "eventos", "imagen", "video", "resultados", "diseno", "generar"];
  $$("#pasos-dianchi li").forEach((li, i) => { if (li.querySelector(".ico")) return; const s = document.createElement("span"); s.className = "ico"; s.innerHTML = ICO[orden[i]]; li.prepend(s); });
  const ordenD = ["guion", "eventos", "imagen", "video", "resultados", "diseno", "generar"];
  $$("#pasos-diegao li").forEach((li, i) => { if (li.querySelector(".ico")) return; const s = document.createElement("span"); s.className = "ico"; s.innerHTML = ICO[ordenD[i]]; li.prepend(s); });
}

// ---------------------------------------------------------------- listas de videos del lote
const listas = { dianchi: [], diegao: [] };
async function cargarLista(linea, forzar) {
  const cont = $("#lista-" + linea); if (!cont) return;
  if (listas[linea].length && !forzar) return;
  cont.innerHTML = '<span class="chico">Cargando lista… (la primera vez puede tardar mientras se prepara Python)</span>';
  const r = await window.ctv.listar(linea);
  if (r.error) { cont.innerHTML = '<span class="chico">' + r.error + "</span>"; return; }
  listas[linea] = r.items;
  cont.innerHTML = "";
  for (const it of r.items) {
    const d = document.createElement("label");
    d.className = "item";
    d.innerHTML = '<input type="checkbox" value="' + it.slug + '" checked /><div><b></b><span></span></div>';
    $("b", d).textContent = it.titulo; $("span", d).textContent = it.rubro + " · " + it.slug;
    cont.appendChild(d);
  }
}
$$("[data-acc]").forEach((b) => b.addEventListener("click", () => {
  const l = b.dataset.l;
  if (b.dataset.acc === "recargar") return cargarLista(l, true);
  $$("#lista-" + l + " input").forEach((c) => (c.checked = b.dataset.acc === "seleccionar"));
}));
$$("[data-run]").forEach((b) => b.addEventListener("click", async () => {
  if (!(await exigirUltimaVersion())) return;
  const [linea, modo] = b.dataset.run.split(":");
  const slugs = $$("#lista-" + linea + " input:checked").map((c) => c.value);
  gen = { plan: 1, render: 0 };
  const r = await window.ctv.run({ linea, modo, slugs });
  if (r && r.error) escribir("⚠ " + r.error);
}));
const DIR_RESULTADOS = { "dianchi/resultado": "dianchiResultado", "diegao/resultado": "diegaoResultado", "precios/resultado": "preciosResultado", "infografias/resultado": "infografiasResultado", "animtexto/resultado": "animtextoResultado", "subtitulado/resultado": "subtituladoResultado", "personalizados/videos-sin-edicion": "personalizadosSinEdicion", "personalizados/referencias": "personalizadosReferencias", "personalizados/exportados": "personalizadosExportados", "personalizados/temporales": "personalizadosTemporales", "por-cortar/resultado": "cortarResultado" };
// "Abrir resultados" abre la carpeta que el usuario eligio (si no eligio ninguna, la predeterminada dentro de la carpeta de trabajo)
$$("[data-abrir]").forEach((b) => b.addEventListener("click", () => window.ctv.openPath((ajustes && ajustes.dirs && ajustes.dirs[DIR_RESULTADOS[b.dataset.abrir]]) || b.dataset.abrir || (ajustes && ajustes.workspace) || "")));

// ---------------------------------------------------------------- formulario de Dianchi (replica de dianchi.creatulink.com)
const OPC = {
  idiomas: [["Español", "es-MX-JorgeNeural"], ["English", "en-US-GuyNeural"], ["Português", "pt-BR-AntonioNeural"], ["Deutsch", "de-DE-ConradNeural"]],
  rubros: ["Barbería", "Cabello", "Cejas", "Cosmetología", "Depilación", "Estética", "Maquillaje", "Masajes", "Micropigmentación", "Pestañas", "Pies", "Podología", "Uñas"],
  formatos: [
    ["Educar — Resuelve dudas", "educativo, informativo, explicación práctica, resolución de dudas"],
    ["Vender sin vender — Despierta interés", "deseo, objeciones, identificación, problema-solución sin venta directa"],
    ["Demostrar — Muestra lo que haces", "caso concreto, procedimiento, transformación observable, antes y después, comparativo, detrás de cámaras"],
    ["Posicionamiento — Muestra tu criterio", "opinión profesional, criterio, decisión experta, punto de vista"],
    ["Promo — Promociona tu servicio", "oferta directa, beneficio principal, motivo para actuar, llamado a la acción"],
    ["Storytelling — Cuenta una experiencia", "Storytelling"],
  ],
  tonos: [
    ["Cercano", "Como hablar con una amiga que entiende perfectamente"], ["Creativo", "Original y fuera de lo común"],
    ["Educativo", "Explica de forma clara, simple y fácil de entender"], ["Emocional", "Conecta con sentimientos y experiencias internas de la clienta"],
    ["Humorístico", "Divertido, relatable y exagerado"], ["Intelectual", "Analítico y basado en criterio"], ["Tranquilizador", "Reduce miedos y genera confianza"],
  ],
  tematicas: [
    ["Aspiraciones", "resultado deseado y estilo de vida que la clienta quiere alcanzar"],
    ["Experiencias", "situaciones, hábitos, pensamientos y cambios cotidianos relacionados con el servicio."],
    ["Frustraciones", "problemas reales, molestias y situaciones repetitivas que vive la clienta"],
    ["Higiene", "confianza, seguridad, protocolos y cuidado profesional"],
    ["Malas experiencias", "errores previos, expectativas incumplidas y consecuencias de decisiones incorrectas"],
    ["Objeciones", "dudas, barreras y razones por las que la clienta aún no toma acción"],
    ["Miedos", "miedos"], ["Procedimientos", "procedimientos"],
  ],
  ganchos: [
    ["Consejo experto — Recomienda como profesional", "recomendación directa basada en el criterio profesional, relacionada con el servicio o situación indicada."],
    ["Error — Muestra un error común", "señalar un error frecuente relacionado con el servicio y explicar brevemente qué conviene hacer o considerar en su lugar."],
    ["Problema — Habla de lo que le pasa", "iniciar desde una situación o dificultad concreta que la clienta reconoce, relacionada con el servicio."],
    ["Reencuadre — Cambia su forma de verlo", "presentar una perspectiva diferente sobre una creencia o situación relacionada con el servicio, de forma natural y concreta."],
    ["Revelación — Descubre algo que no sabía", "presentar un dato, posibilidad o detalle relevante que la audiencia podría desconocer, sin inventar secretos ni afirmar que nadie lo cuenta."],
    ["Verdad directa — Cuestiona una creencia", "comenzar con una afirmación clara que cuestione una creencia, hábito o expectativa común, sin exagerar ni generar incomodidad artificial."],
    ["Miedo — Responde a una preocupación", "iniciar desde un miedo o preocupación real de la clienta y anticipar que el contenido ayudará a entenderlo o resolverlo, sin alarmismo."],
    ["Si yo fuera tu especialista — Aconseja desde tu profesión", "el gancho debe iniciar obligatoriamente con “Si yo fuera tu [profesión del rubro]”, adaptando automáticamente la profesión según el rubro seleccionado. Continuar con una recomendación concreta y relacionada con el servicio."],
    ["Factor clave — Explica qué hace la diferencia", "destacar un factor importante que influye en el procedimiento, la elección del servicio o el resultado deseado, sin afirmar que es el único factor."],
    ["Comparación — Compara dos opciones", "contrastar dos servicios, resultados, decisiones o situaciones para ayudar a entender sus diferencias. Evitar presentar una opción como incorrecta si ambas pueden ser adecuadas."],
  ],
  ctas: [   // [etiqueta, descripcion, cta_tipo del motor, palabra con la que empieza la frase final]
    ["Que comente", "invitar a compartir una experiencia, duda u opinión relacionada con el guion.", "comentar", "Comenta"],
    ["Que me sigan", "invitar a seguir para conocer más contenido relacionado con el tema o servicio.", "seguir", "Sígueme"],
    ["Que comparta", "invitar a enviar el contenido a alguien a quien pueda resultarle útil.", "compartir", "Comparte"],
    ["Que dé like", "invitar a dar like por identificación, acuerdo o interés en el contenido.", "like", "Dale"],
    ["Que lo guarde", "invitar a guardar el contenido para consultarlo o recordarlo después.", "guardar", "Guarda"],
    ["Que escriba un mensaje", "invitar a enviar un mensaje privado con una palabra clave relacionada con el servicio para recibir información o agendar.", "mensaje", "Escríbeme"],
  ],
};
// temáticas de Diegao (para dueñas de salón); las de Dianchi (para clientas) están en OPC.tematicas
OPC.tematicasDuenas = [
  ["Finanzas", "dinero del salón: precios, costos, ganancia, ahorro, cobros y deudas"],
  ["Administración", "orden del negocio: control, registros, tiempos, inventario, agenda y organización diaria"],
  ["Estrategia", "rumbo del negocio: posicionamiento, oferta, crecimiento, decisiones y diferenciación"],
  ["Fidelización", "lograr que las clientas vuelvan: seguimiento, recompra, membresías y relación a largo plazo"],
  ["Atención al cliente", "cómo tratar y escuchar a la clienta, resolver quejas y dar una experiencia memorable"],
  ["Protocolos", "procesos y estándares del salón: pasos fijos de atención, higiene, cierre y puesta en marcha"],
  ["Estructura", "cómo se arma el negocio: roles, equipo, delegación, horarios y organización interna"],
  ["Espiritualidad", "propósito, fe, gratitud, energía y sentido de lo que hace la dueña con su negocio"],
  ["Mentalidad", "creencias, miedos, disciplina y hábitos mentales de la dueña como emprendedora"],
];
OPC.rubrosDuenas = ["Salones de belleza", "Peluquería", "Estéticas", "Clínicas", "Independientes", "Servicio a domicilio"];   // tipo de negocio de la dueña (Diegao)
const RUBROS_L = (L = BL) => (L === "diegao" ? OPC.rubrosDuenas : OPC.rubros);
const TEMAS = (L = BL) => (L === "diegao" ? OPC.tematicasDuenas : OPC.tematicas);
const BRIEF0 = { idioma: "Español", problemasAuto: true, rubros: [], formatos: [OPC.formatos[0][0]], tonos: ["Cercano"], tematicas: [], problemas: [], ganchos: [OPC.ganchos[0][0]], ctas: ["Que lo guarde"], ctaTexto: "", duracion: 25, variaciones: 1 };
// dimensiones que se combinan: [clave, singular, plural]
const DIMS = [["rubros", "rubro", "rubros"], ["formatos", "formato", "formatos"], ["ganchos", "gancho", "ganchos"], ["ctas", "acción", "acciones"]];
function brief() {                               // siempre el MISMO objeto, completando solo lo que falte
  const p = ajustes.presets;
  const kb = KB();
  if (!p[kb]) p[kb] = { ...BRIEF0, rubros: [], tematicas: [], formatos: [...BRIEF0.formatos], tonos: [...BRIEF0.tonos], ganchos: [...BRIEF0.ganchos], ctas: [...BRIEF0.ctas] };
  const b = p[kb];
  for (const [nuevo, viejo] of [["formatos", "formato"], ["tonos", "tono"], ["ganchos", "gancho"], ["ctas", "cta"]])   // version anterior: un solo valor
    if (!Array.isArray(b[nuevo]) && typeof b[viejo] === "string" && b[viejo]) b[nuevo] = [b[viejo]];
  if (!Array.isArray(b.problemas)) b.problemas = [];
  { const okR = RUBROS_L(); const vr = b.rubros.filter((x) => okR.includes(x)); if (vr.length !== b.rubros.length) b.rubros.splice(0, b.rubros.length, ...vr); }
  { const ok = TEMAS().map((x) => x[0]); const v = b.tematicas.filter((x) => ok.includes(x)); if (v.length !== b.tematicas.length) b.tematicas.splice(0, b.tematicas.length, ...v); }   // quita temáticas que ya no existen en la lista de esta línea
  if (typeof b.tema === "string" && b.tema.trim() && !b.problemas.includes(b.tema.trim())) { b.problemas.push(b.tema.trim()); b.tema = ""; }   // el antiguo "de qué hablar" pasa a ser un problema
  b.problemasAuto = !(b.problemas.length || b.tematicas.length);        // automatico = no elegiste ni escribiste ninguna temática
  if (!Array.isArray(b.problemas) && typeof b.tendencia === "string" && b.tendencia.trim()) b.problemas = [b.tendencia.trim()];
  for (const k of Object.keys(BRIEF0)) if (!(k in b)) b[k] = Array.isArray(BRIEF0[k]) ? [...BRIEF0[k]] : BRIEF0[k];
  return b;
}
let tGuardarBrief = null;
function guardarBrief() { clearTimeout(tGuardarBrief); tGuardarBrief = setTimeout(() => window.ctv.saveSettings(ajustes), 500); }
const problemasEf = (b) => (b.problemasAuto ? [] : b.problemas);
const ctaPersonal = (b) => !!String(b.ctaTexto || "").trim();                                           // frase final propia: reemplaza a las acciones de la lista
// Temática o problema a resolver: UNA sola opción. Vale elegir de la lista, escribir las tuyas o mezclar; cada una es un guion distinto. Si no hay ninguna, la app elige al azar.
const temasBrief = (b) => { const l = [...b.tematicas.map((x) => "T:" + x), ...b.problemas.map((x) => "P:" + x)]; return l.length ? l : [""]; };
const temaNombre = (k) => (k.startsWith("T:") ? k.slice(2) : ""), temaProblema = (k) => (k.startsWith("P:") ? k.slice(2) : "");
const totalVideos = () => { const b = brief(); let n = (Number(b.variaciones) || 1) * temasBrief(b).length; for (const [k] of DIMS) { if (k === "ctas" && ctaPersonal(b)) continue; if (!b[k].length) return 0; n *= b[k].length; } return n; };
function desgloseBrief() {
  const b = brief(), partes = DIMS.filter(([k]) => b[k].length > 1 && !(k === "ctas" && ctaPersonal(b))).map(([k, s, p]) => b[k].length + " " + p);
  if (temasBrief(b).length > 1) partes.push(temasBrief(b).length + " temáticas");
  if (Number(b.variaciones) > 1) partes.push(b.variaciones + " variaciones");
  return partes.length ? partes.join(" × ") : "una sola combinación";
}
const FALTA = () => { const b = brief(), f = DIMS.filter(([k]) => !b[k].length && !(k === "ctas" && ctaPersonal(b))).map(([k, s]) => s); return f.length ? "Elige al menos un valor en: " + f.join(", ") + "." : ""; };

function actualizarContador() {
  if (gen && !gen.fin) return;
  const b = brief(), el = $("#brief-contador"), n = totalVideos();
  el.className = "contador" + (n ? "" : " vacio");
  const pexels = BL === "dianchi";
  el.classList.toggle("clic", !n); el.title = n ? "" : "Ir al paso 1";
  if (!n) { el.innerHTML = '<span class="ico">' + ICO.aviso + "</span>"; el.appendChild(document.createTextNode("Falta completar el paso 1. " + FALTA().replace("Elige al menos un valor en: ", "Elige al menos uno en: ") + " Así se calcula cuántos videos se procesarán.")); return resumenDianchi(); }
  const min = n * 5;
  el.innerHTML = "Se procesarán <b>" + n + "</b> video" + (n === 1 ? "" : "s") + " — " + desgloseBrief()
    + "<br><span class='chico'>Tiempo estimado: unos " + (min >= 60 ? Math.floor(min / 60) + " h " + (min % 60) + " min" : min + " min") + " (≈ 5 min por video)." + (!pexels || ajustes.presets.rellenoLocal ? "" : " Descarga ≈ " + n * 80 + " solicitudes de Pexels (cupo: 20.000 al mes).") + "</span>"
    + (n > 16 ? "<br><span class='aviso-n'>⚠ Son muchos videos: conviene hacerlos en lotes de 16 o menos.</span>" : "");
  resumenDianchi();
}
let nCampo = 0;
function campo(num, titulo, ayuda, nodo, ancho) {
  if (num) num = ++nCampo;
  const d = document.createElement("div"); d.className = "campo" + (ancho ? " ancho" : "");
  const l = document.createElement("label"); l.className = "et"; l.textContent = (num ? num + ". " : "") + titulo.toUpperCase(); d.appendChild(l);
  if (ayuda) { const a = document.createElement("div"); a.className = "ayuda"; a.textContent = ayuda; d.appendChild(a); }
  d.appendChild(nodo); return d;
}
function selector(pares, valor, alCambiar) {
  const s = document.createElement("select");
  for (const p of pares) { const o = document.createElement("option"); o.value = p[0]; o.textContent = p[0]; s.appendChild(o); }
  s.value = valor; s.addEventListener("change", () => alCambiar(s.value)); return s;
}
function chipsMulti(lista, sel, alCambiar, titulo) {
  const cont = document.createElement("div"); cont.className = "chips-multi";
  const pintar = () => $$(".chip", cont).forEach((c) => c.classList.toggle("on", sel.includes(c.dataset.v)));
  for (const nom of lista) {
    const c = document.createElement("button"); c.type = "button"; c.className = "chip"; c.dataset.v = nom; c.textContent = nom;
    c.addEventListener("click", () => { const i = sel.indexOf(nom); if (i >= 0) sel.splice(i, 1); else sel.push(nom); pintar(); alCambiar(); });
    cont.appendChild(c);
  }
  pintar(); return { cont, todos: () => { sel.splice(0, sel.length, ...lista); pintar(); alCambiar(); }, ninguno: () => { sel.splice(0, sel.length); pintar(); alCambiar(); } };
}
function campoMulti(num, titulo, nombres, sel, cambio, plural) {
  const m = chipsMulti(nombres, sel, cambio);
  const f = campo(num, titulo, "", m.cont, true);
  for (const [txt, fn] of [["Todos", m.todos], ["Ninguno", m.ninguno]]) { const x = document.createElement("button"); x.className = "mini"; x.type = "button"; x.textContent = txt; x.addEventListener("click", fn); $("label", f).appendChild(x); }
  return f;
}
function pintarBrief() {
  const cont = $("#brief-" + BL); if (!cont || !ajustes) return;
  const b = brief(); cont.innerHTML = ""; nCampo = 0;
  const cambio = () => { guardarBrief(); actualizarContador(); };
  cont.appendChild(campo(1, "Idioma", "", selector(OPC.idiomas, b.idioma, (v) => { b.idioma = v; cambio(); })));
  const rb = chipsMulti(RUBROS_L(), b.rubros, cambio);
  const fr = campo(3, "Rubro (uno o varios)", "", rb.cont, true);
  for (const [txt, fn] of [["Todos", rb.todos], ["Ninguno", rb.ninguno]]) { const m = document.createElement("button"); m.className = "mini"; m.type = "button"; m.textContent = txt; m.addEventListener("click", fn); $("label", fr).appendChild(m); }
  cont.appendChild(fr);
  cont.appendChild(campoMulti(4, "Formato (uno o varios)", OPC.formatos.map((x) => x[0]), b.formatos, cambio));
  const tm = chipsMulti(TEMAS().map((x) => x[0]), b.tematicas, () => { pintarEt(); cambio(); });
  const pb = document.createElement("div"); pb.className = "problemas";
  const fila = document.createElement("div"); fila.className = "fila";
  const tn = document.createElement("input"); tn.placeholder = "…o escribe tu propia temática o problema y pulsa Enter";
  const ad = document.createElement("button"); ad.type = "button"; ad.textContent = "Agregar";
  const et = document.createElement("div"); et.className = "etiquetas";
  const nota = document.createElement("div"); nota.className = "chico";
  function pintarEt() {
    et.innerHTML = ""; b.problemas.forEach((p, i) => { const e = document.createElement("span"); e.className = "etiqueta"; e.appendChild(document.createTextNode(p)); const x = document.createElement("button"); x.type = "button"; x.title = "Quitar"; x.textContent = "×"; x.addEventListener("click", () => { b.problemas.splice(i, 1); pintarEt(); cambio(); }); e.appendChild(x); et.appendChild(e); });
    const n = b.tematicas.length + b.problemas.length;
    nota.textContent = n ? n + (n === 1 ? " temática elegida: un guion distinto por cada una." : " temáticas elegidas: un guion distinto por cada una.") : "Sin elegir ninguna: la app escoge temáticas del rubro al azar (automático).";
  }
  const agregar = () => { const v = tn.value.trim(); if (!v) return; if (!b.problemas.includes(v)) b.problemas.push(v); tn.value = ""; pintarEt(); cambio(); tn.focus(); };
  ad.addEventListener("click", agregar); tn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); agregar(); } });
  fila.appendChild(tn); fila.appendChild(ad); pb.appendChild(tm.cont); pb.appendChild(fila); pb.appendChild(et); pb.appendChild(nota); pintarEt();
  const ft = campo(6, "Temática o problema a resolver", "Elige de la lista, escribe las tuyas o mezcla las dos: cualquiera es válida. Cada una se convierte en un guion distinto.", pb, true);
  for (const [txt, fn] of [["Todas", tm.todos], ["Ninguna", () => { tm.ninguno(); b.problemas.splice(0); pintarEt(); cambio(); }]]) { const m = document.createElement("button"); m.className = "mini"; m.type = "button"; m.textContent = txt; m.addEventListener("click", fn); $("label", ft).appendChild(m); }
  cont.appendChild(ft);
  cont.appendChild(campoMulti(7, "Gancho (uno o varios)", OPC.ganchos.map((x) => x[0]), b.ganchos, cambio));
  cont.appendChild(campoMulti(8, "¿Qué quieres que haga el usuario? (una o varias)", OPC.ctas.map((x) => x[0]), b.ctas, cambio));
  { const ci = document.createElement("input"); ci.maxLength = 110; ci.placeholder = "Ej.: Reserva tu hora escribiéndome por WhatsApp"; ci.value = b.ctaTexto || "";
    ci.addEventListener("input", () => { b.ctaTexto = ci.value; cambio(); });
    cont.appendChild(campo("", "…o escribe tu propio llamado a la acción (opcional)", "Si lo escribes, esta frase cierra TODOS los videos y reemplaza a las acciones de la lista de arriba (no multiplica los videos). Déjalo vacío para usar las acciones elegidas.", ci, true)); }
  const rg = document.createElement("div"); rg.className = "rango";
  const ir_ = document.createElement("input"); ir_.type = "range"; ir_.min = 10; ir_.max = 30; ir_.value = b.duracion;
  const bd = document.createElement("span"); bd.className = "badge"; bd.textContent = b.duracion + " seg";
  ir_.addEventListener("input", () => { b.duracion = Number(ir_.value); bd.textContent = b.duracion + " seg"; guardarBrief(); });
  rg.appendChild(ir_); rg.appendChild(bd);
  cont.appendChild(campo("", "Duración", "Dianchi limita los videos a 30 segundos.", rg));
  const vs = selector([["1"], ["2"], ["3"], ["4"], ["5"]], String(b.variaciones), (v) => { b.variaciones = Number(v); cambio(); });
  cont.appendChild(campo("", "Variaciones por combinación", "Cuántos guiones distintos (otro ángulo) por cada combinación de lo que elegiste arriba.", vs));
  const td = $(BL === "diegao" ? "#txt-diseno-d" : "#txt-diseno"); if (td && document.activeElement !== td) td.value = ajustes.presets[KD()] || "";
  actualizarContador();
}
const disenoTexto = (L = BL) => ((ajustes && ajustes.presets[KD(L)]) || "").trim();
const NOM_L = { dianchi: "Dianchi", diegao: "Diegao" };
function textoBrief() {
  const L = BL, b = brief(), n = totalVideos();
  const busca = (lista, nombre) => lista.find((x) => x[0] === nombre) || [nombre, ""];
  const voz = OPC.idiomas.find((x) => x[0] === b.idioma)[1];
  const defs = (lista, sel) => sel.map((s) => "  · " + s + " → " + busca(lista, s)[1]).join("\n");
  // una entrada por cada combinacion de las dimensiones elegidas
  let combos = [[]];
  const listas = [b.rubros, temasBrief(b), b.formatos, b.ganchos, ctaPersonal(b) ? ["Personalizado"] : b.ctas];
  for (const l of listas) combos = combos.flatMap((c) => l.map((x) => [...c, x]));
  const lineas = [];
  for (const c of combos) for (let v = 1; v <= b.variaciones; v++) {
    const ct = busca(OPC.ctas, c[4]);
    lineas.push("- " + c[0] + " · " + (temaNombre(c[1]) || "(sin temática de la lista)") + " · formato " + c[2] + " · gancho " + c[3] + " · acción " + c[4] + (temaProblema(c[1]) ? " · problema/temática a resolver: «" + temaProblema(c[1]) + "»" : temaNombre(c[1]) ? " · problema concreto: deduce uno real y específico de esa temática y del rubro, distinto en cada guion" : " · temática a resolver: elígela tú al azar, propia del rubro y distinta en cada guion") + " (cta_tipo=\"" + ct[2] + "\", la frase final empieza con «" + ct[3] + "»)" + (b.variaciones > 1 ? " · variación " + v : ""));
  }
  const dg = L === "diegao";
  const intro = dg
    ? "Crea " + n + " guion" + (n === 1 ? "" : "es") + " nuevo" + (n === 1 ? "" : "s") + " para Diegao (videos de mentor PARA DUEÑAS de salón, hablándoles de tú a tú; no es para clientas) y agrégalos a la lista V de scripts/diegao_lote.py, con el mismo formato que los existentes (slug, buenas/malas, rubro, titulo, gancho, guion, burbuja, pasos, pasos_hasta). "
      + "Antes lee diegao/prompt/diegao_mentor.md y diegao/prompt/AJUSTES.md y no repitas los guiones que ya existen.\n\nOPCIONES (las mismas del formulario; cada guion usa UNA combinación de ellas):\n"
    : "Crea " + n + " guion" + (n === 1 ? "" : "es") + " nuevo" + (n === 1 ? "" : "s") + " para Dianchi (videos PARA CLIENTAS) y agrégalos a la lista RUBROS de scripts/dianchi_lote.py, con el mismo formato que los existentes (escenas con consultas de Pexels, collage, píldoras de pasos, globo de objeción, marcar). "
      + "Antes lee prompt/AJUSTES.md y prompt/rubros_hechos.md y no repitas lo ya hecho.\n\nOPCIONES (las mismas del formulario de Dianchi; cada guion usa UNO de cada combinación de ellas):\n";
  const cierre = dg
    ? "Al terminar: escribe SOLO los slugs nuevos (uno por línea, reemplazando el contenido) en diegao/prompt/lote_actual.txt — la app genera los videos de ese archivo — y ejecuta «diegao_lote.py … preparar» con ellos para comprobar tiempos y choques."
    : "Al terminar: agrega los slugs nuevos a prompt/rubros_hechos.md, escribe SOLO esos slugs nuevos (uno por línea, reemplazando el contenido) en prompt/lote_actual.txt — la app genera los videos de ese archivo — y ejecuta la verificación (dianchi_lote.py … verificar) para comprobar tiempos y choques.";
  return intro
    + "- Idioma: " + b.idioma + (b.idioma === "Español" ? "" : " (usa el parámetro voz=\"" + voz + "\" en cada entrada)") + "\n"
    + "- Rubros" + (dg ? " (tipo de salón de la dueña)" : "") + ": " + b.rubros.join(", ") + "\n"
    + (b.tematicas.length ? "- Temáticas:\n" + defs(TEMAS(), b.tematicas) + "\n" : "")
    + "- Formatos:\n" + defs(OPC.formatos, b.formatos) + "\n"
    + (b.problemasAuto ? "- Temática o problema a resolver: AUTOMÁTICO. Elige tú, al azar, un problema o tema concreto y real " + (dg ? "de una dueña de salón (administración, finanzas, agenda, precios, equipo…)" : "del rubro") + " para cada guion, sin repetir entre guiones" + (dg ? " ni con los que ya existen.\n" : " ni con prompt/rubros_hechos.md.\n") : b.problemas.length ? "- Problemas propios a resolver (cada guion trata UNO): " + b.problemas.map((p) => "«" + p + "»").join("; ") + "\n" : "")
    + "- Ganchos:\n" + defs(OPC.ganchos, b.ganchos) + "\n"
    + "- Acciones del usuario:\n" + defs(OPC.ctas, b.ctas) + "\n"
    + "- Duración objetivo: " + b.duracion + " segundos (máximo 30; unas 2,5 palabras por segundo).\n"
    + "- Variaciones por combinación: " + b.variaciones + (b.variaciones > 1 ? " (cada una con otro ángulo)" : "") + "\n\n"
    + "Genera una entrada por combinación (" + n + " en total), cada una con su propio gancho, formato y cta_tipo:\n" + (n <= 40 ? lineas.join("\n") : lineas.slice(0, 40).join("\n") + "\n… (y el resto de las combinaciones, hasta " + n + ")") + "\n\n"
    + (disenoTexto() ? "\n\nDISEÑO PERSONALIZADO (aplícalo a los videos de este lote): " + disenoTexto() + "\n\n" : "")
    + cierre;
}
// diseño: se guarda por linea y se manda a Claude (aplicar al motor / corregir lo ya generado)
for (const [L, sfx] of [["dianchi", ""], ["diegao", "-d"]]) {
  const nom = NOM_L[L], motor = "scripts/" + L + "_lote.py";
  $("#txt-diseno" + sfx).addEventListener("input", (e) => { ajustes.presets[KD(L)] = e.target.value; guardarBrief(); });
  $("#b-diseno-aplicar" + sfx).addEventListener("click", () => {
    const d = disenoTexto(L); if (!d) return escribir("Escribe primero cómo quieres el diseño.");
    enviarClaude(L, "Quiero PERSONALIZAR EL DISEÑO de los videos de " + nom + ". Esto es lo que pido:\n\n" + d + "\n\nAplícalo en el motor (" + motor + " y los archivos de estilo que use: colores, tipografías, titulares, globo de objeción, píldoras de pasos, collage, subtítulos) de forma que valga para los próximos videos. No borres ni sobrescribas los prompts existentes. Al terminar genera un video de prueba y dime qué cambiaste.");
  });
  $("#b-diseno-modificar" + sfx).addEventListener("click", () => {
    const d = disenoTexto(L); if (!d) return escribir("Escribe primero qué quieres cambiar del resultado.");
    enviarClaude(L, "Modifica el RESULTADO ya generado de " + nom + " (los videos de la carpeta de resultados) según esto:\n\n" + d + "\n\nAjusta el diseño en el motor y vuelve a renderizar solo los videos afectados, sin rehacer los guiones ni volver a descargar material. Conserva los originales (guarda los nuevos con otro nombre o versión) y dime qué cambió.");
  });
}
// ---------------------------------------------------------------- asistentes (Dianchi y Diegao)
const PASO = { dianchi: 1, diegao: 1 };
const TOTAL_PASOS = { dianchi: 7, diegao: 7 };
const SFX_NAV = { dianchi: "w", diegao: "wd" };
function irPasoWiz(L, n) {
  PASO[L] = Math.max(1, Math.min(TOTAL_PASOS[L], n));
  $$("#v-" + L + " .paso").forEach((p) => p.classList.remove("oculto"));         // todos los pasos se ven en una sola pantalla, como un historial
  const pasoEl = $("#v-" + L + ' .paso[data-p="' + PASO[L] + '"]'); if (pasoEl) pasoEl.scrollIntoView({ behavior: "smooth", block: "start" });
  $$("#pasos-" + L + " li").forEach((li) => { const k = Number(li.dataset.p); li.classList.toggle("act", k === PASO[L]); li.classList.toggle("hecho", k < PASO[L]); });
  $("#" + SFX_NAV[L] + "-atras").classList.toggle("oculto", PASO[L] === 1);
  $("#" + SFX_NAV[L] + "-sig").classList.toggle("oculto", PASO[L] === TOTAL_PASOS[L]);
  if (PASO[L] === TOTAL_PASOS[L]) resumenWiz(L);
}
const irPasoDianchi = (n) => irPasoWiz("dianchi", n);
// Estilo de los videos de Servicios y Negocios: «solo subtitulos» (por defecto) o diseño completo
const estiloVideo = () => (ajustes && ajustes.presets && ajustes.presets.estiloVideo) || "subtitulos";
for (const id of ["est-video", "est-video-d"]) $("#" + id).addEventListener("change", (ev) => { ajustes.presets.estiloVideo = ev.target.value; guardarAuto(); });
function resumenWiz(L) {
  const r = $("#resumen-" + L); if (!r || !ajustes) return;
  const p = ajustes.presets, d = ajustes.dirs, ev = p.eventos;
  const voz = (VOCES.find((v) => v[0] === p.voz) || [0, p.voz])[1];
  const si = (b) => (b ? "sí" : "no");
  const carpeta = (x) => x || "dentro de la carpeta de trabajo";
  const dis = (p[KD(L)] || "").trim();
  const total = conLinea(L, totalVideos), desg = conLinea(L, desgloseBrief);
  const guiones = ["Guiones", (total ? total + " video" + (total === 1 ? "" : "s") + " según el formulario (" + desg + ")" : "los del último lote creado con Claude") + (total && (ajustes.openaiKey || "").trim() ? " · se escriben con ChatGPT y el prompt de " + (L === "diegao" ? "Diegao" : "Dianchi") : "") + " · voz " + voz];
  const diseno = ["Diseño", dis ? dis.slice(0, 140) + (dis.length > 140 ? "…" : "") : "el de siempre (sin cambios; puedes escribir correcciones en el paso " + 6 + ")"];
  const filas = L === "diegao"
    ? [guiones, ["Imágenes", p.imagenesCollageDiegao ? "de la carpeta " + (d.diegaoImagenes || "(sin elegir: elige una en el paso 3)") : "automático (fotogramas de los videos)"],
      ["Videos", p.rellenoLocalDiegao === false ? "automático (se descargan de Pexels)" : "de la carpeta " + (d.diegaoFuente || "de videos del evento (la predeterminada)")], diseno, ["Resultados", carpeta(d.diegaoResultado)]]
    : [guiones,
      ["Eventos", "efectos " + si(p.efectos) + " · objeción " + si(ev.burbuja) + " · pasos " + si(ev.pasos) + " · collage " + si(ev.collage) + " · sonidos " + si(ev.sfx) + " · tarjeta final " + si(ev.cierre)],
      ["Imágenes", p.imagenesCollage ? "de la carpeta " + (d.imagenes || "(sin elegir: elige una en el paso 3)") : "automático (fotogramas de los videos descargados)"],
      ["Videos", p.rellenoLocal ? "de la carpeta " + (d.relleno || "(sin elegir: elige una en el paso 4)") : "automático (se descargan de Pexels)"],
      diseno, ["Resultados", carpeta(d.dianchiResultado)]];
  r.innerHTML = "";
  for (const [k, v] of filas) { const f = document.createElement("div"); f.innerHTML = "<b></b>: <span></span>"; $("b", f).textContent = k; $("span", f).textContent = v; r.appendChild(f); }
}
const resumenDianchi = () => { resumenWiz("dianchi"); resumenWiz("diegao"); };
$("#brief-contador").addEventListener("click", () => { if (!totalVideos()) irPasoWiz(BL, 1); });
for (const L of ["dianchi", "diegao"]) {
  $("#" + SFX_NAV[L] + "-sig").addEventListener("click", () => irPasoWiz(L, PASO[L] + 1));
  $("#" + SFX_NAV[L] + "-atras").addEventListener("click", () => irPasoWiz(L, PASO[L] - 1));
  $$("#pasos-" + L + " li").forEach((li) => li.addEventListener("click", () => irPasoWiz(L, Number(li.dataset.p))));
}
// "Generar todo": Dianchi = verificar -> descargar -> render; Diegao = preparar -> render
// Diegao: cada combinación del formulario (rubro × temática × formato × gancho × acción × problema) se convierte en un guion escrito por la API de ChatGPT con el prompt de Diegao
function pedidoLinea(L) {
  return conLinea(L, () => {
    const b = brief(), busca = (lista, nombre) => lista.find((x) => x[0] === nombre) || [nombre, ""];
    const custom = String(b.ctaTexto || "").trim();
    const listas = [b.rubros, temasBrief(b), b.formatos, b.ganchos, custom ? ["Personalizado"] : b.ctas];
    let combos = [[]]; for (const l of listas) combos = combos.flatMap((c) => l.map((x) => [...c, x]));
    const out = [];
    for (const c of combos) for (let v = 1; v <= (Number(b.variaciones) || 1); v++) {
      out.push({ rubro: c[0], tematica: temaNombre(c[1]), tematica_def: busca(TEMAS(), temaNombre(c[1]))[1], formato: c[2], formato_def: busca(OPC.formatos, c[2])[1], gancho: c[3], gancho_def: busca(OPC.ganchos, c[3])[1],
        accion: c[4], accion_def: custom ? custom : busca(OPC.ctas, c[4])[1], cta_tipo: custom ? "custom" : busca(OPC.ctas, c[4])[2], cta_ancla: custom ? custom.split(/\s+/)[0] : busca(OPC.ctas, c[4])[3], cta_custom: custom, problema: temaProblema(c[1]), variacion: v, variaciones: Number(b.variaciones) || 1, duracion: b.duracion });
    }
    return out;
  });
}
const pedidoDiegao = () => pedidoLinea("diegao");
async function prepararPedido(L) {
  if (!conLinea(L, totalVideos)) { escribir("⚠ " + (conLinea(L, FALTA) || "Elige al menos un valor en cada opción del paso 1.")); return false; }
  if (!(ajustes.openaiKey || "").trim()) { escribir("⚠ Falta la clave de OpenAI (ChatGPT): pégala en Ajustes → Clave de OpenAI para que se escriban los guiones."); return false; }
  if (L === "dianchi" && conLinea(L, brief).idioma !== "Español") { escribir("⚠ Por ahora los guiones con ChatGPT se escriben solo en español: cambia el idioma a Español en el paso 1."); return false; }
  ajustes.presets[L === "diegao" ? "diegaoPedido" : "dianchiPedido"] = pedidoLinea(L); await guardarAuto(); return true;
}
const prepararPedidoDiegao = () => prepararPedido("diegao");
for (const [id, L] of [["b-guiones-d", "diegao"], ["b-guiones-c", "dianchi"]]) $("#" + id).addEventListener("click", async () => {
  if (!(await exigirUltimaVersion())) return;
  if (!(await prepararPedido(L))) return;
  const clave = L === "diegao" ? "diegaoPedido" : "dianchiPedido";
  escribir("Escribiendo " + ajustes.presets[clave].length + " guion(es) con ChatGPT…");
  const r = await window.ctv.run({ linea: L, modo: "guiones", slugs: [] });
  escribir(r && r.ok ? "✔ Guiones escritos. Ahora sigue con los pasos de abajo, o pulsa «Generar videos» arriba." : "⚠ No se pudieron escribir los guiones" + (r && r.error ? ": " + r.error : ". Revisa el registro."));
});
async function generarTodo(L) {
  if (!(await exigirUltimaVersion())) return;
  let fases = L === "diegao" ? ["preparar", "render"] : ["verificar", "descargar", "render"];
  if ((ajustes.openaiKey || "").trim()) { if (!(await prepararPedido(L))) return; fases = ["guiones", ...fases]; }
  else escribir("Aviso: sin clave de OpenAI no se escriben guiones nuevos; se usan los del último lote creado con Claude (los ya generados no se repiten).");
  gen = { plan: fases.length, fases, render: 0 };
  for (const modo of fases) {
    const r = await window.ctv.run({ linea: L, modo, slugs: [] });   // sin slugs: el motor usa el ultimo lote creado con Claude
    if (!r || !r.ok) { if (detenido && gen) { gen.fin = true; gen.detenido = true; pintarProgreso(); gen = null; return escribir("■ Proceso detenido."); } gen = null; actualizarContador(); return escribir("⚠ Se detuvo en «" + modo + "»" + (r && r.error ? ": " + r.error : ". Revisa el registro.")); }
  }
  if (gen) { gen.fin = true; gen.modo = "render"; pintarProgreso(); gen = null; }
  escribir("✔ Videos de " + NOM_L[L] + " generados. Revisa la carpeta de resultados.");
}
$("#b-generar-todo").addEventListener("click", () => generarTodo("dianchi"));
$("#b-generar-todo-d").addEventListener("click", () => generarTodo("diegao"));

// ---------------------------------------------------------------- Claude Code
// Para que Claude no repita guiones: al pedir guiones/lotes de Dianchi o Diegao se le entrega la lista de los que YA existen
async function historialGuiones(linea) {
  if (linea !== "diegao" && linea !== "dianchi") return "";
  try {
    const r = await window.ctv.listar(linea), it = (r && r.items) || []; if (!it.length) return "";
    return "\n\nGUIONES QUE YA EXISTEN (" + it.length + "). NO los repitas ni escribas guiones parecidos (mismo tema, mismo gancho o las mismas ideas con otras palabras): cada guion nuevo debe tratar un problema distinto y llevar un gancho distinto.\n"
      + it.slice(-80).map((i) => "- " + i.slug + " · " + i.rubro + " · «" + i.titulo + "»" + (i.gancho ? " · gancho: " + i.gancho : "")).join("\n")
      + (linea === "diegao" ? "\n\nAl terminar, ejecuta «diegao_lote.py <ffmpeg> verificar»: compara todos los guiones y marca los repetidos; corrige cada uno que marque. Al generar, la app se detiene si algún guion nuevo se parece a otro." : "\n");
  } catch { return ""; }
}
async function enviarClaude(linea, texto) {
  if (!texto.trim()) return escribir("Escribe una instrucción primero.");
  if (/guion|lote/i.test(texto) && !/^(Quiero PERSONALIZAR|Modifica el RESULTADO|Quiero un PROMPT NUEVO)/.test(texto.trim())) texto += await historialGuiones(linea);
  const cs = await window.ctv.claudeStatus();
  if (cs.instalado && !cs.sesion) { ir("ajustes"); actualizarCuenta(); escribir("⚠ Primero inicia sesión en Claude con tu cuenta (Ajustes → Cuenta de Claude)."); return false; }
  const r = await window.ctv.openClaude({ linea, instruccion: texto });
  escribir(r.ok ? "Claude Code abierto en una ventana nueva." : "⚠ " + r.error);
  return !!r.ok;
}
// ---------------------------------------------------------------- Cortar: patrón de interrupción, tipos de plano y efectos cinematográficos
const CX_RITMOS = [["fijo", "Fijo: siempre cada X segundos"], ["variable", "Variable: entre X−1 y X+1 segundos"], ["acelerado", "Acelerado: empieza en X s y se acorta hacia el final"], ["contenido", "Por contenido: en cada frase o idea (X es el máximo)"]];
const CX_PLANOS = [["Primer plano", "close-up del rostro"], ["Plano medio", "de la cintura hacia arriba"], ["Plano general", "cuerpo entero o la escena completa"], ["Plano detalle", "manos, objeto o pizarra de cerca"], ["Plano americano", "de las rodillas hacia arriba"], ["Plano de apoyo", "público, entorno o la sala"], ["B-roll", "imágenes o videos de apoyo sobre la voz"]];
const CX_EFECTOS = [
  ["Zoom in suave", "push-in lento de 100 % a 108 % durante el plano, para dar vida a la imagen quieta"],
  ["Zoom out", "alejamiento lento de 110 % a 100 % durante el plano"],
  ["Punch-in", "zoom seco de 100 % a 115 % en 0,15 s al empezar el plano, para enfatizar una frase"],
  ["Paneo rápido", "desplazamiento lateral veloz con desenfoque de movimiento entre dos planos (whip pan)"],
  ["Flash blanco", "destello blanco de 2 a 3 fotogramas justo en el corte"],
  ["Glitch RGB", "separación de canales de color y ruido digital de unos 0,2 s en el corte"],
  ["Sacudida de cámara", "vibración corta (shake) al inicio del plano para dar impacto"],
  ["Fundido a negro", "caída rápida a negro de 0,2 s entre planos importantes"],
  ["Desenfoque de transición", "desenfoque que sube y baja alrededor del corte"],
  ["Cámara lenta", "velocidad al 50–70 % solo en planos de apoyo sin voz importante, o con el audio compensado"],
  ["Rampa de velocidad", "acelerar y frenar el video dentro de un mismo plano en momentos clave"],
  ["Congelar cuadro", "imagen congelada de 0,3 s para remarcar una palabra o idea"],
  ["Look cinematográfico", "gradación de color (sombras frías, luces cálidas), viñeta suave y grano fino en todo el clip"],
  ["Subtítulos dinámicos", "subtítulos palabra por palabra con la palabra clave resaltada"],
  ["Sonido whoosh", "sonido breve de transición o impacto en cada cambio de plano"],
];
const CX_PRESETS = {
  suave: { n: "Suave", d: "Cambio cada 6 s, pocos efectos. Para charlas tranquilas o contenido educativo.", cada: 6, ritmo: "fijo", planos: ["Plano medio", "Plano general"], efectos: ["Zoom in suave", "Fundido a negro"], intensidad: "sutil" },
  equilibrado: { n: "Equilibrado", d: "Cambio cada 4 s con zoom suave y sonido. Es el patrón de siempre.", cada: 4, ritmo: "fijo", planos: ["Plano medio", "Primer plano", "Plano general"], efectos: ["Zoom in suave", "Sonido whoosh"], intensidad: "media" },
  dinamico: { n: "Dinámico", d: "Cambio cada 3 s, variable, con punch-in, flash y sonido.", cada: 3, ritmo: "variable", planos: ["Primer plano", "Plano medio", "Plano general", "Plano detalle"], efectos: ["Punch-in", "Flash blanco", "Sonido whoosh", "Subtítulos dinámicos"], intensidad: "media" },
  viral: { n: "Viral / Intenso", d: "Cambio cada 2 s, acelerado, con glitch, sacudida y subtítulos. Para Reels y TikTok de alto ritmo.", cada: 2, ritmo: "acelerado", planos: ["Primer plano", "Plano medio", "Plano detalle", "Plano de apoyo", "B-roll"], efectos: ["Punch-in", "Glitch RGB", "Sacudida de cámara", "Flash blanco", "Rampa de velocidad", "Subtítulos dinámicos", "Sonido whoosh"], intensidad: "fuerte" },
  cine: { n: "Cinematográfico", d: "Cambio cada 5 s, variable, con paneos, desenfoques, cámara lenta y gradación de color.", cada: 5, ritmo: "variable", planos: ["Plano general", "Plano medio", "Primer plano", "Plano detalle", "Plano americano"], efectos: ["Zoom in suave", "Paneo rápido", "Desenfoque de transición", "Cámara lenta", "Fundido a negro", "Look cinematográfico"], intensidad: "sutil" },
};
const CX0 = { preset: "equilibrado", cada: 4, ritmo: "fijo", planos: [...CX_PRESETS.equilibrado.planos], efectos: [...CX_PRESETS.equilibrado.efectos], intensidad: "media", clipMin: 20, clipMax: 40 };
function cxp() { const p = ajustes.presets.cortar || (ajustes.presets.cortar = {}); for (const k of Object.keys(CX0)) if (p[k] === undefined) p[k] = Array.isArray(CX0[k]) ? [...CX0[k]] : CX0[k]; return p; }
const cxNum = (n) => String(n).replace(".", ",");
function cxEspecificacion() {
  const p = cxp(), X = p.cada;
  const ritmo = { fijo: "cambia de plano o de encuadre exactamente cada " + cxNum(X) + " segundos", variable: "cambia de plano en intervalos irregulares, entre " + cxNum(Math.max(1, X - 1)) + " y " + cxNum(X + 1) + " segundos (promedio " + cxNum(X) + " s), para que no se sienta mecánico", acelerado: "empieza cambiando cada " + cxNum(X) + " segundos y va acortando el intervalo hasta cerca de " + cxNum(Math.max(1, X / 2)) + " s hacia el final del clip", contenido: "cambia de plano en cada frase o idea nueva, con un máximo de " + cxNum(X) + " segundos sin cambio" }[p.ritmo];
  const L = ["PATRÓN DE INTERRUPCIÓN Y EFECTOS (estos valores mandan sobre los predeterminados de prompt/PROMPT_cortar.md):",
    "- Cambios de escena: " + ritmo + ". Nunca dejes un plano quieto más de " + cxNum(Math.max(X + 1, 2)) + " s.",
    "- Duración de cada clip: de " + p.clipMin + " a " + Math.max(p.clipMax, p.clipMin) + " segundos."];
  if (p.planos.length) L.push("- Tipos de plano que debes alternar (no repitas el mismo dos veces seguidas): " + p.planos.map((n) => n.toLowerCase() + " (" + CX_PLANOS.find((x) => x[0] === n)[1] + ")").join("; ") + ".");
  else L.push("- Tipos de plano: elige tú los más adecuados para cada momento.");
  if (p.efectos.length) L.push("- Efectos cinematográficos permitidos, con intensidad " + p.intensidad + " (" + { sutil: "discretos, casi imperceptibles", media: "claros pero elegantes", fuerte: "marcados y llamativos" }[p.intensidad] + "): " + p.efectos.map((n) => n + " = " + CX_EFECTOS.find((x) => x[0] === n)[1]).join("; ") + ". Reparte los efectos entre los cambios de plano según lo que se dice (énfasis, remate, transición); no repitas el mismo efecto dos veces seguidas ni uses efectos que no están en esta lista.");
  else L.push("- Efectos: ninguno; solo cortes limpios entre planos.");
  L.push("- SIN hook de mentor, SIN título gancho, SIN etiqueta de categoría y SIN hook de por-cortar/hook: aquí solo se cortan los silencios (y muletillas) y se aplica lo elegido arriba. Ignora esos pasos de prompt/PROMPT_cortar.md. El clip empieza directamente con el contenido.");
  L.push("Implementa los efectos con ffmpeg o con los scripts de scripts/ sin romper lo existente, y antes de dar los clips por listos revisa cuadros reales de cada uno para comprobar que los cambios y efectos se ven bien.");
  return L.join("\n");
}
let cxListo = false;
function construirCortar() {
  if (cxListo) return; cxListo = true;
  const pr = $("#cx-presets");
  for (const [k, v] of Object.entries(CX_PRESETS)) { const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.dataset.v = k; b.textContent = v.n; b.title = v.d; b.addEventListener("click", () => { const p = cxp(), s = CX_PRESETS[k]; Object.assign(p, { preset: k, cada: s.cada, ritmo: s.ritmo, intensidad: s.intensidad, planos: [...s.planos], efectos: [...s.efectos] }); guardarAuto(); }); pr.appendChild(b); }
  { const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.dataset.v = "personalizado"; b.textContent = "Personalizado"; b.title = "Tus propios valores"; b.addEventListener("click", () => { cxp().preset = "personalizado"; guardarAuto(); }); pr.appendChild(b); }
  const chips = (cont, lista, clave, ayuda) => { for (const [n, d] of lista) { const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.dataset.v = n; b.textContent = n; b.title = d; b.addEventListener("click", () => { const p = cxp(), i = p[clave].indexOf(n); if (i >= 0) p[clave].splice(i, 1); else p[clave].push(n); p.preset = "personalizado"; guardarAuto(); }); if (ayuda) b.addEventListener("mouseenter", () => { $(ayuda).textContent = n + ": " + d + "."; }); cont.appendChild(b); } };
  chips($("#cx-planos"), CX_PLANOS, "planos"); chips($("#cx-efectos"), CX_EFECTOS, "efectos", "#cx-efectos-d");
  for (const [v, n] of CX_RITMOS) { const o = document.createElement("option"); o.value = v; o.textContent = n; $("#cx-ritmo").appendChild(o); }
  for (const [v, n] of [["sutil", "Sutil (discretos)"], ["media", "Media (claros pero elegantes)"], ["fuerte", "Fuerte (marcados)"]]) { const o = document.createElement("option"); o.value = v; o.textContent = n; $("#cx-int").appendChild(o); }
  $("#cx-cada").addEventListener("input", (ev) => { const p = cxp(); p.cada = Number(ev.target.value); p.preset = "personalizado"; $("#cx-cada-v").textContent = cxNum(p.cada) + " s"; $("#cx-previa").textContent = cxEspecificacion(); });
  $("#cx-cada").addEventListener("change", () => guardarAuto());
  $("#cx-ritmo").addEventListener("change", (ev) => { const p = cxp(); p.ritmo = ev.target.value; p.preset = "personalizado"; guardarAuto(); });
  $("#cx-int").addEventListener("change", (ev) => { const p = cxp(); p.intensidad = ev.target.value; p.preset = "personalizado"; guardarAuto(); });
  for (const [id, k] of [["cx-min", "clipMin"], ["cx-max", "clipMax"]]) $("#" + id).addEventListener("change", (ev) => { const v = Math.max(5, Math.min(180, Number(ev.target.value) || CX0[k])); cxp()[k] = v; if (cxp().clipMax < cxp().clipMin) cxp().clipMax = cxp().clipMin; guardarAuto(); });
}
function pintarCortar() {
  construirCortar(); const p = cxp();
  $$("#cx-presets .chip").forEach((c) => c.classList.toggle("on", c.dataset.v === p.preset));
  $("#cx-presets-d").textContent = CX_PRESETS[p.preset] ? CX_PRESETS[p.preset].d : "Combina tus propios valores: cada cuánto cambia, qué planos y qué efectos.";
  $$("#cx-planos .chip").forEach((c) => c.classList.toggle("on", p.planos.includes(c.dataset.v)));
  $$("#cx-efectos .chip").forEach((c) => c.classList.toggle("on", p.efectos.includes(c.dataset.v)));
  $("#cx-cada").value = p.cada; $("#cx-cada-v").textContent = cxNum(p.cada) + " s"; $("#cx-ritmo").value = p.ritmo; $("#cx-int").value = p.intensidad;
  if (document.activeElement !== $("#cx-min")) $("#cx-min").value = p.clipMin;
  if (document.activeElement !== $("#cx-max")) $("#cx-max").value = p.clipMax;
  $("#cx-clip-v").textContent = p.clipMin + " a " + Math.max(p.clipMax, p.clipMin) + " s";
  $("#cx-previa").textContent = cxEspecificacion();
  pintarCtDestino();
}
// Videos a cortar (trabajo masivo): se arrastran o eligen uno o varios, se copian a la carpeta de entrada y se marcan los que se cortan.
let ctDatos = null; const ctSel = new Set();
const CT_EXT = /\.(mp4|mov|mkv|webm|avi|m4v)$/i;
// Claude Code corta en segundo plano: nadie puede contestarle, así que debe decidir solo con lo elegido en esta pantalla
const CT_AUTONOMO = ["MODO AUTÓNOMO (muy importante): trabajas en segundo plano y NADIE puede responderte. No hagas preguntas, no propongas un plan para que lo aprueben y no esperes confirmación: decide tú siguiendo estas instrucciones y las opciones de abajo, y termina el trabajo completo de todos los videos.",
  "- Si CLAUDE.md o PROMPT_cortar.md mencionan herramientas que no están en esta instalación (herramientas.ps1, modelo YOLO, crear_clips*.py, Whisper instalado), no pierdas tiempo buscándolas: hazlo directamente con ffmpeg/ffprobe y Python (rutas al final).",
  "- Transcripción: extrae primero el audio (ffmpeg -vn -ac 1 -ar 16000 a WAV en ./por-cortar/_operacion) y transcríbelo con «uv run --python 3.12 --with faster-whisper python script.py» (modelo small, compute_type int8, idioma es, word_timestamps=True). Guarda la transcripción en ./por-cortar/_operacion para no repetirla.",
  "- Silencios: córtalos usando los tiempos por palabra (pausas de más de 0,4 s) y quita muletillas evidentes.",
  "- Clips: elige los fragmentos con una idea completa que se entienda sola, con la duración indicada abajo.",
  "- Cambios de plano con una sola cámara: simúlalos con recortes y zoom (crop + scale) sobre la persona que habla, alternando los tipos de plano indicados abajo; salida vertical 1080x1920, 30 fps, H.264 yuv420p + AAC.",
  "- Escribe el avance en _progreso.txt en cada paso: la persona solo ve eso y tus mensajes.",
].join("\n");
let ctLeyendo = null, ctFirmaLista = "", ctFirmaProc = "";
function ctListar(forzar) {   // si ya hay una lectura en curso se reutiliza (el vigilante y los botones no se pisan)
  if (!ctLeyendo) ctLeyendo = ctLeer(forzar).finally(() => { ctLeyendo = null; });
  return ctLeyendo;
}
async function ctLeer(forzar) {
  if (!ajustes) return;
  ajustes.presets.lineaActiva = "personalizados"; await guardarAuto();   // el lister de Personalizados también lee las carpetas de Cortar
  let r = await window.ctv.listar("infografias");
  if (!(r && r.items && r.items.cortar)) { await new Promise((ok) => setTimeout(ok, 1500)); ajustes.presets.lineaActiva = "personalizados"; r = await window.ctv.listar("infografias"); }
  if (r && r.items && r.items.cortar) { ctDatos = r.items; $("#ct-estado").textContent = ""; }
  else if (r && r.items && r.items.sinEdicion) $("#ct-estado").textContent = "⚠ Pulsa «Actualizar ahora» (abajo a la izquierda) para poder ver los videos de esta sección.";
  else { const m = (r && r.error) || "sin respuesta"; $("#ct-estado").textContent = "⚠ No se pudo leer la carpeta de entrada. Detalle: " + m.slice(-300); }
  // solo se vuelve a dibujar lo que cambió: así los videos que estás mirando no se reinician cada 10 segundos
  const fl = JSON.stringify(ctDatos && [ctDatos.cortar, ctDatos.cortarResultado && ctDatos.cortarResultado.ruta]);
  if (forzar || fl !== ctFirmaLista) { ctFirmaLista = fl; pintarCtLista(); } else pintarCtDestino();
  pintarCtProceso(forzar);
}
// ---- Proceso: cada envío a Claude Code («tanda») queda anotado con sus videos y la app sigue su avance leyendo la carpeta de destino
const CT_HORAS = 4;   // sin terminar después de este tiempo: se da por abandonado (por ejemplo, se cerró la ventana)
const CT_QUIETO = 4;  // minutos sin ningún cambio en la carpeta del video: se avisa que Claude Code quizá espera una respuesta
const ctSub = (n) => n.replace(/\.[^.]+$/, "").replace(/[<>:"/\\|?*]/g, "_").replace(/[. ]+$/, "");
function ctTandas() { const p = cxp(); if (!Array.isArray(p.tandas)) p.tandas = []; return p.tandas; }
function ctEstadoVideo(t, v) {
  let info = ctDatos && ctDatos.cortarProgreso && ctDatos.cortarProgreso[t.dst] && ctDatos.cortarProgreso[t.dst][v.sub];
  // la subcarpeta puede venir de un intento anterior del mismo video: solo cuenta lo escrito después de este envío
  const desde = t.inicio - 5000, nuevo = (ms) => !ms || ms >= desde;
  if (info && info.mod !== undefined && info.mod < desde) info = null;
  else if (info) info = Object.assign({}, info, { clips: info.clips.filter((c) => nuevo(c.mod)), listo: info.listo && nuevo(info.listoMod), progreso: nuevo(info.progresoMod) ? info.progreso : "" });
  const clips = info ? info.clips : [], prog = info ? info.progreso : "", viejo = Date.now() - t.inicio > CT_HORAS * 3600e3;
  if ((info && info.canceladoMod && nuevo(info.canceladoMod) && !info.listo) || (t.cancelado && !(info && info.listo))) return { k: "cancelado", txt: "✖ Cancelado" + (clips.length ? " · " + clips.length + (clips.length === 1 ? " clip quedó hecho" : " clips quedaron hechos") : ""), clips, pct: 0 };
  if (info && info.listo) return { k: "listo", txt: "✔ Listo · " + clips.length + (clips.length === 1 ? " clip" : " clips"), clips, pct: 100 };
  const { pct, texto } = ctPorcentaje(prog);
  const L = t.fondo && ctDatos && ctDatos.cortarLogs ? ctDatos.cortarLogs[t.id] : null;   // envío en segundo plano: se sabe si el proceso sigue vivo
  if (L && L.fin) return { k: "error", txt: L.fin.error ? "⚠ Claude Code terminó con un error (míralo en «Lo que hace Claude»)." : "⚠ Claude Code terminó sin marcar este video como listo" + (clips.length ? " · " + clips.length + " clips" : "") + ".", clips, pct };
  if (L && !L.vivo && Date.now() - t.inicio > 30000) return { k: "error", txt: "⚠ Claude Code se detuvo antes de terminar." + (L.errores ? " " + L.errores.slice(-200) : ""), clips, pct };
  if (t.fondo && L && L.vivo) return info ? { k: "trabajando", txt: "▶ " + (texto || "Trabajando…") + (clips.length ? " · " + clips.length + (clips.length === 1 ? " clip listo" : " clips listos") : ""), clips, pct: Math.max(pct, 2) } : { k: "espera", txt: "⏳ En espera", clips, pct: 0 };
  if (/^ERROR/i.test(texto)) return { k: "error", txt: "⚠ " + texto, clips, pct };
  if (viejo) return { k: "error", txt: "⚠ Sin noticias desde hace más de " + CT_HORAS + " h (¿se cerró la ventana de Claude Code?)" + (clips.length ? " · " + clips.length + " clips" : ""), clips, pct };
  const quieto = (ms) => Date.now() - ms > CT_QUIETO * 60000, mins = (ms) => Math.round((Date.now() - ms) / 60000);
  const pista = " Revisa la ventana negra de Claude Code: si hay una pregunta, respóndela (elige «Sí»). Si está haciendo un paso largo, solo espera.";
  if (!info) {   // nadie empezó todavía: si es el primero de la tanda y ya pasó un rato, probablemente Claude espera un permiso
    const nadie = !t.videos.some((x) => { const o = ctDatos && ctDatos.cortarProgreso && ctDatos.cortarProgreso[t.dst] && ctDatos.cortarProgreso[t.dst][x.sub]; return o && !(o.mod < desde); });
    if (nadie && t.videos[0] === v && quieto(t.inicio)) return { k: "quieto", txt: "⏸ Aún no empieza (enviado hace " + mins(t.inicio) + " min)." + pista, clips, pct: 0 };
    return { k: "espera", txt: "⏳ En espera", clips, pct: 0 };
  }
  const base = (texto || "Trabajando…") + (clips.length ? " · " + clips.length + (clips.length === 1 ? " clip listo" : " clips listos") : "");
  if (info.mod && quieto(info.mod)) return { k: "quieto", txt: "⏸ " + base + " · sin cambios hace " + mins(info.mod) + " min." + pista, clips, pct: Math.max(pct, 2) };
  return { k: "trabajando", txt: "▶ " + base, clips, pct: Math.max(pct, 2) };
}
// «45% Exportando clip 2 de 5» → 45. Si Claude no puso el porcentaje, se estima por la etapa (misma escala que se le pide en la instrucción)
const CT_ETAPAS = [[/transcrib/i, 10], [/silencio|muletilla/i, 28], [/elig|selecci/i, 40], [/verific|revis/i, 97]];
function ctPorcentaje(linea) {
  let t = String(linea || "").trim(), m = t.match(/^\[?\s*(\d{1,3})\s*%\s*\]?\s*[-–·:]?\s*/);
  if (m) return { pct: Math.min(99, Number(m[1])), texto: t.slice(m[0].length) };
  const c = t.match(/clip\s+(\d+)\s+de\s+(\d+)/i);
  if (c && Number(c[2]) > 0) return { pct: Math.round(45 + 50 * (Number(c[1]) - 1) / Number(c[2])), texto: t };
  for (const [re, p] of CT_ETAPAS) if (re.test(t)) return { pct: p, texto: t };
  return { pct: t ? 5 : 0, texto: t };
}
const ctBarra = (pct) => '<div class="ct-barra"><i style="width:' + Math.max(0, Math.min(100, pct)) + '%"></i></div><span class="ct-pct">' + Math.round(pct) + "%</span>";
const ctPctTanda = (t) => Math.round(t.videos.reduce((s, v) => { const e = ctEstadoVideo(t, v); return s + e.pct; }, 0) / t.videos.length);
const ctTandaActiva = (t) => t.videos.some((v) => { const k = ctEstadoVideo(t, v).k; return k === "espera" || k === "trabajando" || k === "quieto"; });
function hace(ms) { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? "hace un momento" : m < 60 ? "hace " + m + " min" : "hace " + Math.floor(m / 60) + " h " + (m % 60) + " min"; }
function pintarCtProceso(forzar) {
  const cont = $("#ct-proceso"); if (!cont) return;
  const T = ctTandas(), activas = T.filter(ctTandaActiva).length;
  $("#ct-proceso-n").textContent = T.length ? "· " + (activas ? activas + (activas === 1 ? " corte en marcha" : " cortes en marcha") : "nada en marcha") : "";
  // si solo cambió el texto del avance, se actualiza en su sitio sin recargar los clips (no se corta el que estés viendo)
  const firma = JSON.stringify(T.map((t) => [t.id, t.videos.map((v) => ctEstadoVideo(t, v).clips.map((c) => c.nombre + c.mb))]));
  if (!forzar && firma === ctFirmaProc) {
    $$(".ct-hace", cont).forEach((e) => (e.textContent = hace(Number(e.dataset.t))));
    $$(".ct-vid", cont).forEach((f) => { const t = T.find((x) => x.id === f.dataset.t), v = t && t.videos[Number(f.dataset.i)]; if (!v) return; const e = ctEstadoVideo(t, v); f.className = "ct-vid ct-" + e.k; $(".ct-vid-e", f).textContent = e.txt; $(".ct-vid-p", f).innerHTML = ctBarra(e.pct); });
    $$(".ct-tanda", cont).forEach((c) => { const t = T.find((x) => x.id === c.dataset.t); if (t) { const a = ctTandaActiva(t); c.classList.toggle("activa", a); $(".ct-cancelar", c).classList.toggle("oculto", !a); $(".ct-tanda-p", c).innerHTML = ctBarra(ctPctTanda(t)); ctPintarLog(c, t); } });
    return;
  }
  ctFirmaProc = firma; cont.innerHTML = "";
  if (!T.length) { const v = document.createElement("div"); v.className = "pz-vacio"; v.textContent = "Todavía no enviaste ningún corte. Cuando pulses «Cortar con Claude Code» verás aquí el avance de cada video."; cont.appendChild(v); return; }
  for (const t of [...T].reverse()) {
    const c = document.createElement("div"); c.className = "ct-tanda" + (ctTandaActiva(t) ? " activa" : ""); c.dataset.t = t.id;
    const h = document.createElement("div"); h.className = "ct-tanda-h";
    h.innerHTML = '<b></b> · <span class="ct-hace"></span> · <span class="chico"></span><button class="mini peligro ct-cancelar" type="button">Cancelar</button>';
    $(".ct-cancelar", h).classList.toggle("oculto", !ctTandaActiva(t));
    $(".ct-cancelar", h).addEventListener("click", (ev) => ctCancelar(t, ev.currentTarget));
    $("b", h).textContent = t.videos.length + (t.videos.length === 1 ? " video" : " videos"); const hc = $(".ct-hace", h); hc.dataset.t = t.inicio; hc.textContent = hace(t.inicio); $(".chico", h).textContent = "destino: " + t.dst;
    c.appendChild(h);
    const tp = document.createElement("div"); tp.className = "ct-tanda-p ct-prog"; tp.innerHTML = ctBarra(ctPctTanda(t)); c.appendChild(tp);
    if (t.fondo) { const dl = document.createElement("details"); dl.className = "ct-log-caja"; dl.open = ctTandaActiva(t); dl.innerHTML = '<summary>Lo que hace Claude <span class="chico"></span></summary><pre class="ct-log"></pre>'; c.appendChild(dl); ctPintarLog(c, t); }
    for (const [i, v] of t.videos.entries()) {
      const e = ctEstadoVideo(t, v), f = document.createElement("div"); f.className = "ct-vid ct-" + e.k; f.dataset.t = t.id; f.dataset.i = i;
      f.innerHTML = '<div class="ct-vid-h"><span class="ct-vid-n"></span><span class="ct-vid-e"></span><button class="mini" type="button">Abrir carpeta</button></div>';
      $(".ct-vid-n", f).textContent = v.nombre; $(".ct-vid-e", f).textContent = e.txt;
      const vp = document.createElement("div"); vp.className = "ct-vid-p ct-prog"; vp.innerHTML = ctBarra(e.pct); f.appendChild(vp);
      $("button", f).addEventListener("click", () => window.ctv.openPath(t.dst + "\\" + v.sub));
      if (e.clips.length) {
        const g = document.createElement("div"); g.className = "ct-clips";
        for (const cl of e.clips) { const w = document.createElement("div"); w.className = "ct-clip"; const vid = document.createElement("video"); vid.controls = true; vid.preload = "metadata"; vid.src = urlArchivo(cl.ruta); const n = document.createElement("div"); n.className = "chico"; n.textContent = cl.nombre + " · " + cl.mb + " MB"; w.appendChild(vid); w.appendChild(n); g.appendChild(w); }
        f.appendChild(g);
      }
      c.appendChild(f);
    }
    cont.appendChild(c);
  }
}
// vigilante: mientras estés en esta sección y haya algo en marcha, se lee el avance cada 10 s
setInterval(() => { if (ajustes && $("#v-cortar").classList.contains("activa") && ctTandas().some(ctTandaActiva)) ctListar(); else if ($("#ct-proceso")) $$(".ct-hace").forEach((e) => (e.textContent = hace(Number(e.dataset.t)))); }, 10000);
// Registro en vivo de lo que hace Claude Code en un envío en segundo plano (se actualiza en su sitio y baja solo al final)
function ctPintarLog(c, t) {
  const pre = $(".ct-log", c); if (!pre) return;
  const L = ctDatos && ctDatos.cortarLogs ? ctDatos.cortarLogs[t.id] : null;
  const txt = !L ? "Arrancando Claude Code…" : (L.lineas.length ? (L.total > L.lineas.length ? "… (" + (L.total - L.lineas.length) + " pasos anteriores)\n" : "") + L.lineas.join("\n") : "Claude Code está leyendo las instrucciones…");
  const abajo = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 20;
  if (pre.textContent !== txt) { pre.textContent = txt; if (abajo) pre.scrollTop = pre.scrollHeight; }
  $("summary .chico", c).textContent = !L ? "" : L.vivo ? "· trabajando · último cambio " + hace(L.mod) : L.fin ? "· terminó" : "· detenido";
}
// Cancelar un envío: cierra su ventana de Claude Code (y el ffmpeg que estuviera corriendo) y lo marca como cancelado; los clips ya hechos se quedan
async function ctCancelar(t, btn) {
  const n = t.videos.length;
  if (!confirm("¿Cancelar este corte (" + n + (n === 1 ? " video" : " videos") + ")?\n\nSe cerrará su ventana de Claude Code y se detiene lo que esté haciendo. Los clips que ya estén terminados se quedan en la carpeta de destino.")) return;
  btn.disabled = true; btn.textContent = "Cancelando…";
  const p = cxp(); p.cancelar = { id: t.fondo ? t.id : "", inicio: t.inicio, dst: t.dst, subs: t.videos.map((v) => v.sub) };
  ajustes.presets.lineaActiva = "personalizados"; await guardarAuto();
  const r = await window.ctv.run({ linea: "infografias", modo: "cancelar", slugs: [] });
  delete p.cancelar;
  if (r && r.ok) { t.cancelado = true; $("#ct-claude-estado").textContent = "✖ Corte cancelado. Mira el registro de abajo para ver si se cerró la ventana."; }
  else { $("#ct-claude-estado").textContent = "⚠ No se pudo cancelar" + (r && r.error ? ": " + r.error : "; revisa el registro de abajo.") + " Puedes cerrar a mano la ventana negra de Claude Code."; btn.disabled = false; btn.textContent = "Cancelar"; }
  await guardarAuto(); await ctListar(true);
}
$("#b-ct-proc-ref").addEventListener("click", () => ctListar(true));
$("#b-ct-proc-limpiar").addEventListener("click", async () => { const p = cxp(); p.tandas = ctTandas().filter(ctTandaActiva); await guardarAuto(); pintarCtProceso(true); });
function ctContar() {
  const vids = ctDatos ? ctDatos.cortar.archivos.filter((a) => a.video) : [], n = vids.filter((a) => ctSel.has(a.nombre)).length;
  $("#ct-n").textContent = !ctDatos ? "" : vids.length ? "· " + vids.length + (vids.length === 1 ? " video" : " videos") + " · " + (n ? n + " para cortar" : "se cortarán todos") : "· carpeta vacía";
}
function pintarCtDestino() {
  if (!$("#ct-dest")) return;
  $("#ct-dest").value = ajustes.dirs.cortarResultado || (ctDatos && ctDatos.cortarResultado ? ctDatos.cortarResultado.ruta : "(carpeta predeterminada: por-cortar\\resultado dentro de la carpeta de trabajo)");
}
function pintarCtLista() {
  const lista = $("#ct-lista"); if (!lista) return; lista.innerHTML = ""; pintarCtDestino();
  if (!ctDatos) { ctContar(); return; }
  const d = ctDatos.cortar, vids = d.archivos.filter((a) => a.video);
  for (const n of [...ctSel]) if (!vids.some((a) => a.nombre === n)) ctSel.delete(n);
  if (!vids.length) { const v = document.createElement("div"); v.className = "pz-vacio"; v.textContent = "Todavía no hay videos: arrástralos al recuadro de arriba."; lista.appendChild(v); }
  for (const a of vids) {
    const f = document.createElement("div"); f.className = "pz-fila"; f.innerHTML = '<div class="pz-n"><b></b><span class="pz-mb"></span></div>';
    $("b", f).textContent = a.nombre; $(".pz-mb", f).textContent = a.mb + " MB";
    const v = document.createElement("video"); v.className = "pz-prev"; v.controls = true; v.preload = "metadata"; v.src = urlArchivo(d.ruta + "/" + a.nombre); f.insertBefore(v, f.firstChild);
    const lb = document.createElement("label"); lb.className = "pz-elegir"; const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = ctSel.has(a.nombre); f.classList.toggle("sel", cb.checked);
    cb.addEventListener("change", () => { if (cb.checked) ctSel.add(a.nombre); else ctSel.delete(a.nombre); f.classList.toggle("sel", cb.checked); ctContar(); });
    lb.appendChild(cb); lb.appendChild(document.createTextNode("Cortar este video")); $(".pz-n", f).appendChild(lb);
    lista.appendChild(f);
  }
  ctContar();
}
async function ctAgregar(rutas) {
  rutas = rutas.filter((r) => CT_EXT.test(r));
  const st = $("#ct-estado");
  if (!rutas.length) { st.textContent = "⚠ Eso no parece un video (MP4, MOV, MKV, WEBM)."; return; }
  st.textContent = "Copiando " + rutas.length + (rutas.length > 1 ? " videos" : " video") + " a la carpeta de entrada… (los videos grandes tardan un poco)";
  if (!(await exigirUltimaVersion())) { st.textContent = "⚠ Primero hay que actualizar a la última versión."; return; }
  pzp().pendiente = { destino: "cortar", archivos: rutas.map((r) => ({ ruta: r, descripcion: "" })) };
  ajustes.presets.lineaActiva = "personalizados"; await guardarAuto();
  const antes = new Set(ctDatos ? ctDatos.cortar.archivos.map((a) => a.nombre) : []);
  const r = await window.ctv.run({ linea: "infografias", modo: "agregar", slugs: [] });
  pzp().pendiente = null; await guardarAuto();
  if (!r || !r.ok) { st.textContent = "⚠ No se pudieron copiar" + (r && r.error ? ": " + r.error : ". Revisa el registro de abajo."); return; }
  await ctListar();
  if (ctDatos) for (const a of ctDatos.cortar.archivos) if (!antes.has(a.nombre) || rutas.some((x) => x.split(/[\\/]/).pop() === a.nombre)) ctSel.add(a.nombre);
  pintarCtLista(); st.textContent = "✔ " + rutas.length + (rutas.length > 1 ? " videos agregados y marcados para cortar." : " video agregado y marcado para cortar.");
}
const ctDrop = $("#ct-drop");
// sin esto, soltar un archivo fuera del recuadro abre el video en la ventana y la app desaparece
for (const ev of ["dragover", "drop"]) document.addEventListener(ev, (e) => { if (e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files")) e.preventDefault(); });
for (const ev of ["dragenter", "dragover"]) ctDrop.addEventListener(ev, (e) => { e.preventDefault(); ctDrop.classList.add("encima"); });
ctDrop.addEventListener("dragleave", (e) => { if (!ctDrop.contains(e.relatedTarget)) ctDrop.classList.remove("encima"); });
ctDrop.addEventListener("drop", (e) => {
  e.preventDefault(); ctDrop.classList.remove("encima");
  const fs = [...(e.dataTransfer.files || [])], rutas = fs.map((f) => (window.ctv.rutaArchivo ? window.ctv.rutaArchivo(f) : "") || f.path || "").filter(Boolean);
  if (fs.length && !rutas.length) { $("#ct-estado").textContent = "⚠ Para arrastrar videos hace falta el instalador nuevo de CreaTuVideo. Mientras tanto, pulsa el recuadro para elegirlos."; return; }
  ctAgregar(rutas);
});
const ctElegir = async () => { const r = await elegirVideos("Elegir uno o varios videos para cortar"); if (r.length) ctAgregar(r); };
ctDrop.addEventListener("click", ctElegir);
ctDrop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ctElegir(); } });
$("#b-ct-todos").addEventListener("click", () => { if (ctDatos) ctDatos.cortar.archivos.filter((a) => a.video).forEach((a) => ctSel.add(a.nombre)); pintarCtLista(); });
$("#b-ct-ninguno").addEventListener("click", () => { ctSel.clear(); pintarCtLista(); });
$("#b-ct-refrescar").addEventListener("click", () => ctListar());
$("#b-ct-dest").addEventListener("click", async () => { const p = await window.ctv.pickFolder("Carpeta de destino de los clips"); if (!p) return; ajustes.dirs.cortarResultado = p; await guardarAuto(); pintarCtDestino(); ctListar(); });
$("#b-ct-dest-abrir").addEventListener("click", () => window.ctv.openPath(ajustes.dirs.cortarResultado || "por-cortar/resultado"));
$("#b-cortar").addEventListener("click", async () => {
  const st = $("#ct-claude-estado"), btn = $("#b-cortar"); if (btn.disabled) return;
  btn.disabled = true; const soltar = () => setTimeout(() => { btn.disabled = false; }, 8000);   // evita mandar dos veces lo mismo con un doble clic
  st.textContent = "Leyendo la carpeta de entrada…";
  await ctListar(true); if (!ctDatos) { st.textContent = "⚠ No se pudo leer la carpeta de entrada."; btn.disabled = false; return; }
  const vids = ctDatos.cortar.archivos.filter((a) => a.video), elegidos = vids.filter((a) => ctSel.has(a.nombre)), usar = elegidos.length ? elegidos : vids;
  if (!usar.length) { st.textContent = "⚠ Primero arrastra al menos un video al recuadro de arriba."; btn.disabled = false; return; }
  // ¿alguno ya se está cortando? (otra ventana de Claude Code trabajando en el mismo video)
  const enMarcha = usar.filter((a) => ctTandas().some((t) => t.videos.some((v) => v.nombre === a.nombre && ["espera", "trabajando", "quieto"].includes(ctEstadoVideo(t, v).k))));
  if (enMarcha.length && !confirm("Estos videos ya se están cortando en otra ventana de Claude Code:\n\n" + enMarcha.map((a) => "• " + a.nombre).join("\n") + "\n\nSi los envías otra vez, dos ventanas harán el mismo trabajo. ¿Enviarlos de todas formas?")) { st.textContent = "No se envió nada: esos videos ya están en marcha (míralos en «4 · Proceso»)."; btn.disabled = false; return; }
  const ent = ctDatos.cortar.ruta, dst = ctDatos.cortarResultado.ruta, sep = "\\";
  const lote = ["VIDEOS A CORTAR (" + usar.length + "), todos en la carpeta de entrada " + ent + ":", ...usar.map((a, i) => (i + 1) + ". " + a.nombre + " (" + a.mb + " MB) → subcarpeta " + dst + sep + ctSub(a.nombre)),
    "CARPETA DE DESTINO: " + dst, "- Los clips de cada video van en SU subcarpeta (la indicada arriba, con ese nombre exacto). Deja ahí SOLO los clips terminados: el trabajo intermedio va en ./_operacion, y cada clip se exporta primero ahí y se mueve a la subcarpeta cuando está completo.",
    "- AVANCE (la app lo muestra en vivo con una barra de %): al empezar con un video crea su subcarpeta y su archivo _progreso.txt, y agrega al final una línea corta en español por cada paso, SIEMPRE empezando con el porcentaje de ese video. Usa esta escala: «5% Preparando», «10% Transcribiendo», «28% Quitando silencios», «40% Eligiendo clips», luego de 45% a 95% repartido entre los clips (por ejemplo con 5 clips: «45% Exportando clip 1 de 5», «55% Exportando clip 2 de 5»… «85% Exportando clip 5 de 5»), «97% Verificando los clips». Cuando ese video esté terminado crea en su subcarpeta _LISTO.txt con el número de clips. Si un video falla, agrega a _progreso.txt una línea que empiece con «ERROR:» y el motivo.",
    usar.length > 1 ? "- Es un trabajo por lotes: procesa los " + usar.length + " videos uno tras otro, sin detenerte a preguntar entre uno y otro. Si un video falla, anótalo y sigue con el siguiente. Al final muestra un resumen (video → número de clips o el error)." : "",
    "- No modifiques ni borres los videos originales.", (vids.length > usar.length ? "- En la carpeta de entrada hay otros videos: NO los cortes, solo los de esta lista." : "")].filter(Boolean).join("\n");
  const cs = await window.ctv.claudeStatus();
  if (cs.instalado && !cs.sesion) { st.textContent = "⚠ Primero inicia sesión en Claude con tu cuenta (sección Claude Code)."; btn.disabled = false; return; }
  const id = Date.now().toString(36), texto = "Trabaja en la carpeta ./por-cortar. Antes de empezar lee ./por-cortar/CLAUDE.md, ./por-cortar/prompt/PROMPT_cortar.md y ./por-cortar/prompt/AJUSTES.md.\n\n" + CT_AUTONOMO + "\n\n" + $("#txt-cortar").value.trim() + "\n\n" + lote + "\n\n" + cxEspecificacion();
  const p = cxp(); p.lanzar = { id, instruccion: texto };
  ajustes.presets.lineaActiva = "personalizados"; await guardarAuto();
  const inicio = Date.now(), r = await window.ctv.run({ linea: "infografias", modo: "cortar_lanzar", slugs: [] });
  delete p.lanzar;
  if (!r || !r.ok) { await guardarAuto(); st.textContent = "⚠ No se pudo iniciar Claude Code" + (r && r.error ? ": " + r.error : "; revisa el registro de abajo."); btn.disabled = false; return; }
  ctTandas().push({ id, inicio, dst, fondo: true, videos: usar.map((a) => ({ nombre: a.nombre, sub: ctSub(a.nombre) })) });
  await guardarAuto(); await ctListar(true); soltar();
  st.textContent = "▶ Claude Code está cortando " + usar.length + (usar.length === 1 ? " video" : " videos") + " en segundo plano, sin preguntas. Lo que va haciendo se ve abajo, en «4 · Proceso».";
  $("#ct-proceso-caja").scrollIntoView({ behavior: "smooth", block: "start" });
});

// ---------------------------------------------------------------- Grabación: cámara (con micrófono) y pantalla (o ventana) a la vez, cada una en su propio video
const GB0 = { cam: "", mic: "", cal: "720", pan: "auto", sonidoPc: false, micEnPan: true, mp4: true,
  preset: "short", fmt: "vertical", dis: "pantalla-arriba", pos: "inf-der", forma: "circulo", tam: 30, div: 58, ajuste: "contener", fps: "30", calidad: "alta", fondo: "#0e0c14", espejo: false, separados: true };
// Configuraciones básicas por red social (se pueden ajustar después)
const GB_PRESETS = {
  short: { n: "Short / Reel / TikTok", d: "Vertical 1080×1920 a 30 fps: la pantalla arriba y tú abajo. Lo más usado para explicar algo en Shorts, Reels y TikTok.", fmt: "vertical", dis: "pantalla-arriba", div: 58, ajuste: "contener", fps: "30", calidad: "alta" },
  tutorialv: { n: "Tutorial vertical", d: "Vertical 1080×1920: la pantalla ocupa todo y tu cámara va en una burbuja. Ideal para mostrar pasos en el celular o la computadora.", fmt: "vertical", dis: "burbuja", pos: "inf-der", forma: "circulo", tam: 36, ajuste: "llenar", fps: "30", calidad: "alta" },
  camara: { n: "Hablando a cámara", d: "Vertical 1080×1920 solo con tu cámara, para opinar, contar una historia o vender sin pantalla.", fmt: "vertical", dis: "solo-camara", fps: "30", calidad: "alta" },
  youtube: { n: "Video de YouTube", d: "Horizontal 1920×1080 a 30 fps: la pantalla completa y tu cámara en un círculo abajo a la derecha. El clásico para tutoriales y clases.", fmt: "horizontal", dis: "burbuja", pos: "inf-der", forma: "circulo", tam: 22, ajuste: "contener", fps: "30", calidad: "alta" },
  lado: { n: "YouTube: reacción o entrevista", d: "Horizontal 1920×1080: la pantalla a la izquierda y tú a la derecha, los dos grandes.", fmt: "horizontal", dis: "lado", div: 66, ajuste: "contener", fps: "30", calidad: "alta" },
  juego: { n: "Juegos o movimiento rápido", d: "Horizontal 1920×1080 a 60 fps y calidad máxima, con tu cámara en una esquina.", fmt: "horizontal", dis: "burbuja", pos: "sup-der", forma: "redondeado", tam: 24, ajuste: "contener", fps: "60", calidad: "maxima" },
  feed: { n: "Publicación cuadrada", d: "Cuadrado 1080×1080 para el feed de Instagram o Facebook, con la cámara en burbuja.", fmt: "cuadrado", dis: "burbuja", pos: "inf-der", forma: "circulo", tam: 28, ajuste: "contener", fps: "30", calidad: "alta" },
};
const GB_DIS = {
  vertical: [["pantalla-arriba", "Pantalla arriba y cámara abajo"], ["camara-arriba", "Cámara arriba y pantalla abajo"], ["burbuja", "Pantalla completa con la cámara en burbuja"], ["solo-camara", "Solo cámara"], ["solo-pantalla", "Solo pantalla"]],
  horizontal: [["burbuja", "Pantalla completa con la cámara en burbuja"], ["lado", "Pantalla y cámara lado a lado"], ["solo-pantalla", "Solo pantalla"], ["solo-camara", "Solo cámara"]],
  cuadrado: [["burbuja", "Pantalla con la cámara en burbuja"], ["pantalla-arriba", "Pantalla arriba y cámara abajo"], ["solo-pantalla", "Solo pantalla"], ["solo-camara", "Solo cámara"]],
};
const GB_TAM = { vertical: [1080, 1920], horizontal: [1920, 1080], cuadrado: [1080, 1080] };
const GB_BPS = { normal: 5e6, alta: 10e6, maxima: 16e6 };
function gbp() { const p = ajustes.presets.grabacion || (ajustes.presets.grabacion = {}); for (const k of Object.keys(GB0)) if (p[k] === undefined) p[k] = GB0[k]; return p; }
const gb = { camStream: null, panStream: null, ctxNivel: null, rafNivel: 0, grabando: false, pausa: false, recs: [], t0: 0, tPausa: 0, acumulado: 0, timer: 0, fuentes: [], listo: false, lista: [] };
const gbHay = () => !!(window.ctv && window.ctv.grabFuentes);
const gbParar = (s) => { if (s) s.getTracks().forEach((t) => t.stop()); };
const gbDos = (n) => String(n).padStart(2, "0");
function gbFmt(ms) { const s = Math.floor(ms / 1000); return (s >= 3600 ? Math.floor(s / 3600) + ":" : "") + gbDos(Math.floor(s / 60) % 60) + ":" + gbDos(s % 60); }

async function gbDispositivos() {
  const p = gbp();
  // las etiquetas de los dispositivos solo aparecen después de dar permiso una vez
  try { const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); gbParar(s); } catch { try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); gbParar(s); } catch {} }
  const ds = await navigator.mediaDevices.enumerateDevices();
  const cams = ds.filter((d) => d.kind === "videoinput"), mics = ds.filter((d) => d.kind === "audioinput" && d.deviceId !== "communications");
  const llenar = (sel, lista, nada, valor) => { sel.innerHTML = ""; for (const [v, n] of [["", nada], ...lista.map((d, i) => [d.deviceId, d.label || "Dispositivo " + (i + 1)])]) { const o = document.createElement("option"); o.value = v; o.textContent = n; sel.appendChild(o); } sel.value = [...sel.options].some((o) => o.value === valor) ? valor : (lista[0] ? lista[0].deviceId : ""); };
  if (p.cam === "" && !gb.listo && cams[0]) p.cam = cams[0].deviceId;
  if (p.mic === "" && !gb.listo && mics[0]) p.mic = mics[0].deviceId;
  llenar($("#gb-cam"), cams, "Sin cámara", p.cam); llenar($("#gb-mic"), mics, "Sin micrófono", p.mic);
  if (!cams.length) $("#gb-cam-estado").textContent = "No se encontró ninguna cámara. Si tienes una, revisa en Windows: Configuración → Privacidad → Cámara.";
}
async function gbCamara() {
  if (gb.grabando) return;
  const p = gbp(); gbParar(gb.camStream); gb.camStream = null; cancelAnimationFrame(gb.rafNivel);
  const h = Number(p.cal) || 720, w = Math.round(h * 16 / 9);
  if (!p.cam && !p.mic) { $("#gb-cam-prev").srcObject = null; $("#gb-cam-estado").textContent = "No se grabará cámara ni micrófono."; return; }
  try {
    gb.camStream = await navigator.mediaDevices.getUserMedia({
      video: p.cam ? { deviceId: { exact: p.cam }, width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 } } : false,
      audio: p.mic ? { deviceId: { exact: p.mic }, echoCancellation: true, noiseSuppression: true, autoGainControl: true } : false,
    });
    $("#gb-cam-prev").srcObject = gb.camStream;
    const v = gb.camStream.getVideoTracks()[0], st = v && v.getSettings();
    $("#gb-cam-estado").textContent = (v ? "Cámara lista" + (st && st.width ? " (" + st.width + "×" + st.height + ")" : "") : "Solo micrófono") + (p.mic ? " · con micrófono" : " · sin micrófono") + ".";
    gbNivel();
  } catch (e) { $("#gb-cam-prev").srcObject = null; $("#gb-cam-estado").textContent = "⚠ No se pudo abrir la cámara o el micrófono: " + (e.name === "NotReadableError" ? "otro programa la está usando (Zoom, Teams, la cámara de Windows…). Ciérralo y vuelve a elegirla." : e.name === "NotAllowedError" ? "Windows no da permiso. Revisa Configuración → Privacidad → Cámara / Micrófono." : e.message); }
}
function gbNivel() {
  const a = gb.camStream && gb.camStream.getAudioTracks()[0]; const barra = $("#gb-nivel"); barra.style.width = "0%"; if (!a) return;
  try {
    if (!gb.ctxNivel) gb.ctxNivel = new AudioContext();
    const src = gb.ctxNivel.createMediaStreamSource(new MediaStream([a])), an = gb.ctxNivel.createAnalyser(); an.fftSize = 512; src.connect(an);
    const buf = new Uint8Array(an.fftSize);
    const paso = () => { an.getByteTimeDomainData(buf); let m = 0; for (const x of buf) m = Math.max(m, Math.abs(x - 128)); barra.style.width = Math.min(100, m / 128 * 160) + "%"; gb.rafNivel = requestAnimationFrame(paso); };
    paso();
  } catch {}
}
async function gbFuentes() {
  if (!gbHay()) return;
  const cont = $("#gb-fuentes"); cont.innerHTML = '<div class="chico">Buscando pantallas y ventanas…</div>';
  try { gb.fuentes = await window.ctv.grabFuentes(); } catch (e) { cont.innerHTML = ""; $("#gb-pan-estado").textContent = "⚠ No se pudo leer la lista: " + e.message; return; }
  const p = gbp(); cont.innerHTML = "";
  // «auto» (o una ventana que ya se cerró): la primera pantalla. Vacío = la persona eligió no grabar pantalla
  if (p.pan === "auto" || (p.pan && !gb.fuentes.some((f) => f.id === p.pan))) { const pr = gb.fuentes.find((f) => f.tipo === "pantalla"); p.pan = pr ? pr.id : ""; guardarAuto(); }
  for (const f of gb.fuentes) {
    const b = document.createElement("button"); b.type = "button"; b.className = "gb-fuente" + (f.id === p.pan ? " on" : ""); b.title = f.nombre;
    b.innerHTML = '<span class="gb-mini"></span><span class="gb-fn"></span>';
    if (f.mini) $(".gb-mini", b).style.backgroundImage = 'url("' + f.mini + '")';
    $(".gb-fn", b).textContent = (f.tipo === "pantalla" ? "🖥 " : "🗔 ") + f.nombre;
    b.addEventListener("click", async () => { if (gb.grabando) return; gbp().pan = f.id; await guardarAuto(); $$(".gb-fuente", cont).forEach((x) => x.classList.toggle("on", x === b)); gbPantalla(); });
    cont.appendChild(b);
  }
  gbPantalla();
}
async function gbPantalla() {
  if (gb.grabando) return;
  const p = gbp(); gbParar(gb.panStream); gb.panStream = null;
  if (!p.pan) { $("#gb-pan-prev").srcObject = null; $("#gb-pan-estado").textContent = "No se grabará la pantalla."; $$(".gb-fuente").forEach((x) => x.classList.remove("on")); return; }
  const video = { mandatory: { chromeMediaSource: "desktop", chromeMediaSourceId: p.pan, maxWidth: 1920, maxHeight: 1080, maxFrameRate: Number(gbp().fps) || 30 } };
  try {
    try { gb.panStream = await navigator.mediaDevices.getUserMedia({ audio: p.sonidoPc ? { mandatory: { chromeMediaSource: "desktop" } } : false, video }); }
    catch (e) { if (!p.sonidoPc) throw e; gb.panStream = await navigator.mediaDevices.getUserMedia({ audio: false, video }); $("#gb-pan-estado").textContent = "⚠ No se pudo tomar el sonido del computador (solo se puede con una pantalla completa, no con una ventana)."; }
    $("#gb-pan-prev").srcObject = gb.panStream;
    const f = gb.fuentes.find((x) => x.id === p.pan), st = gb.panStream.getVideoTracks()[0].getSettings();
    if (!$("#gb-pan-estado").textContent.startsWith("⚠")) $("#gb-pan-estado").textContent = "Lista: " + (f ? f.nombre : "pantalla") + (st.width ? " (" + st.width + "×" + st.height + ")" : "") + (gb.panStream.getAudioTracks().length ? " · con sonido del computador" : "") + ".";
  } catch (e) { $("#gb-pan-prev").srcObject = null; $("#gb-pan-estado").textContent = "⚠ No se pudo capturar esa pantalla o ventana: " + e.message + ". Prueba con «Actualizar lista»."; }
}
async function gbEntrar() {
  if (!ajustes) return;
  const p = gbp();
  $("#gb-viejo").classList.toggle("oculto", gbHay()); $("#b-gb-grabar").disabled = !gbHay();
  $("#gb-sonido-pc").checked = p.sonidoPc; $("#gb-mic-en-pan").checked = p.micEnPan; $("#gb-mp4").checked = p.mp4; $("#gb-cam-cal").value = p.cal;
  pintarGbDestino(); construirGbFormato(); pintarGbFormato(); gbBucle();
  if (gb.grabando) return;
  $("#gb-pan-estado").textContent = ""; $("#gb-cam-estado").textContent = "Abriendo la cámara…";
  await gbDispositivos(); gb.listo = true; await guardarAuto();
  await gbCamara(); await gbFuentes();
}
function gbSalir() { if (gb.grabando) return; clearInterval(gb.lazo); gbParar(gb.camStream); gbParar(gb.panStream); gb.camStream = gb.panStream = null; cancelAnimationFrame(gb.rafNivel); }   // libera la cámara al salir (si no se está grabando)
function pintarGbDestino() { if ($("#gb-dest")) $("#gb-dest").value = ajustes.dirs.grabacion || (ajustes.workspace ? ajustes.workspace.replace(/\//g, "\\") + "\\grabaciones" : "(carpeta grabaciones dentro de la carpeta de trabajo)"); }

// ---- Video compuesto: se dibuja cámara + pantalla en un lienzo del formato elegido (lo mismo que se ve en la vista previa es lo que se graba)
function gbAjustarLienzo() { const p = gbp(), [w, h] = GB_TAM[p.fmt] || GB_TAM.vertical, c = $("#gb-lienzo"); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } c.parentElement.dataset.fmt = p.fmt; }
const gbListoVideo = (v) => v && v.srcObject && v.readyState >= 2 && v.videoWidth > 0;
function gbPintarFuente(ctx, v, x, y, w, h, modo, espejo) {
  const vw = v.videoWidth, vh = v.videoHeight; let sx = 0, sy = 0, sw = vw, sh = vh, dx = x, dy = y, dw = w, dh = h;
  if (modo === "llenar") { const r = Math.max(w / vw, h / vh); sw = w / r; sh = h / r; sx = (vw - sw) / 2; sy = (vh - sh) / 2; }
  else { const r = Math.min(w / vw, h / vh); dw = vw * r; dh = vh * r; dx = x + (w - dw) / 2; dy = y + (h - dh) / 2; }
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (espejo) { ctx.translate(dx * 2 + dw, 0); ctx.scale(-1, 1); }
  ctx.drawImage(v, sx, sy, sw, sh, dx, dy, dw, dh); ctx.restore();
}
function gbDibujar() {
  const c = $("#gb-lienzo"); if (!c) return; const ctx = c.getContext("2d"), p = gbp(), W = c.width, H = c.height;
  const cam = $("#gb-cam-prev"), pan = $("#gb-pan-prev"), hayCam = gbListoVideo(cam) && gb.camStream && gb.camStream.getVideoTracks().length, hayPan = gbListoVideo(pan);
  ctx.fillStyle = p.fondo || "#0e0c14"; ctx.fillRect(0, 0, W, H);
  let dis = p.dis; if (!hayCam && hayPan) dis = "solo-pantalla"; if (!hayPan && hayCam) dis = "solo-camara";
  if (!hayCam && !hayPan) { ctx.fillStyle = "#a79bbd"; ctx.font = Math.round(W / 22) + "px Roboto, sans-serif"; ctx.textAlign = "center"; ctx.fillText("Elige la cámara o una pantalla", W / 2, H / 2); return; }
  const div = (Number(p.div) || 58) / 100;
  if (dis === "solo-camara") gbPintarFuente(ctx, cam, 0, 0, W, H, "llenar", p.espejo);
  else if (dis === "solo-pantalla") gbPintarFuente(ctx, pan, 0, 0, W, H, p.ajuste, false);
  else if (dis === "pantalla-arriba" || dis === "camara-arriba") {
    const hp = Math.round(H * div), arribaPan = dis === "pantalla-arriba";
    gbPintarFuente(ctx, pan, 0, arribaPan ? 0 : H - hp, W, hp, p.ajuste, false);
    gbPintarFuente(ctx, cam, 0, arribaPan ? hp : 0, W, H - hp, "llenar", p.espejo);
  } else if (dis === "lado") {
    const wp = Math.round(W * div);
    gbPintarFuente(ctx, pan, 0, 0, wp, H, p.ajuste, false);
    gbPintarFuente(ctx, cam, wp, 0, W - wp, H, "llenar", p.espejo);
  } else {   // burbuja
    gbPintarFuente(ctx, pan, 0, 0, W, H, p.ajuste, false);
    const t = Math.round(Math.min(W, H) * (Number(p.tam) || 30) / 100 * (p.fmt === "horizontal" ? 1.25 : 1)), m = Math.round(Math.min(W, H) * 0.04);
    const bw = p.forma === "circulo" ? t : Math.round(t * 16 / 9 > W * 0.6 ? t : t * 4 / 3), bh = t;
    const x = p.pos.endsWith("izq") ? m : W - bw - m, y = p.pos.startsWith("sup") ? m : H - bh - m - (p.fmt === "vertical" ? Math.round(H * 0.06) : 0);
    ctx.save(); ctx.beginPath();
    if (p.forma === "circulo") ctx.arc(x + bw / 2, y + bh / 2, bh / 2, 0, Math.PI * 2); else ctx.roundRect(x, y, bw, bh, Math.round(bh * 0.12));
    ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 24; ctx.fillStyle = "#000"; ctx.fill(); ctx.shadowColor = "transparent"; ctx.clip();
    gbPintarFuente(ctx, cam, x, y, bw, bh, "llenar", p.espejo); ctx.restore();
    ctx.save(); ctx.beginPath(); if (p.forma === "circulo") ctx.arc(x + bw / 2, y + bh / 2, bh / 2, 0, Math.PI * 2); else ctx.roundRect(x, y, bw, bh, Math.round(bh * 0.12));
    ctx.lineWidth = Math.max(4, Math.round(bh * 0.025)); ctx.strokeStyle = "#fff"; ctx.stroke(); ctx.restore();
  }
}
function gbBucle() {   // la vista previa y la grabación compuesta se dibujan aquí (fps elegido; la ventana no se duerme gracias a backgroundThrottling: false)
  clearInterval(gb.lazo); const fps = Number(gbp().fps) || 30;
  gb.lazo = setInterval(() => { if (gb.grabando || $("#v-grabacion").classList.contains("activa")) gbDibujar(); }, 1000 / fps);
}
function pintarGbFormato() {
  const p = gbp(); gbAjustarLienzo();
  $(".gb-formato").classList.toggle("ancho", p.fmt !== "vertical");
  $$("#gb-presets .chip").forEach((c) => c.classList.toggle("on", c.dataset.v === p.preset));
  $("#gb-preset-d").textContent = GB_PRESETS[p.preset] ? GB_PRESETS[p.preset].d : "Configuración a tu medida.";
  $("#gb-fmt").value = p.fmt;
  const sel = $("#gb-dis"); sel.innerHTML = ""; for (const [v, n] of GB_DIS[p.fmt]) { const o = document.createElement("option"); o.value = v; o.textContent = n; sel.appendChild(o); }
  if (!GB_DIS[p.fmt].some((d) => d[0] === p.dis)) p.dis = GB_DIS[p.fmt][0][0];
  sel.value = p.dis; $("#gb-pos").value = p.pos; $("#gb-forma").value = p.forma; $("#gb-tam").value = p.tam; $("#gb-tam-v").textContent = p.tam + " %";
  $("#gb-div").value = p.div; $("#gb-div-v").textContent = p.div + " %"; $("#gb-ajuste").value = p.ajuste; $("#gb-fps").value = p.fps; $("#gb-calidad").value = p.calidad;
  $("#gb-fondo").value = p.fondo; $("#gb-espejo").checked = p.espejo; $("#gb-separados").checked = p.separados;
  $$(".gb-solo-burbuja").forEach((e) => e.classList.toggle("oculto", p.dis !== "burbuja"));
  $$(".gb-solo-division").forEach((e) => e.classList.toggle("oculto", !["pantalla-arriba", "camara-arriba", "lado"].includes(p.dis)));
}
let gbFmtListo = false;
function construirGbFormato() {
  if (gbFmtListo) return; gbFmtListo = true;
  const cont = $("#gb-presets");
  for (const [k, v] of Object.entries(GB_PRESETS)) { const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.dataset.v = k; b.textContent = v.n; b.title = v.d; b.addEventListener("click", async () => { if (gb.grabando) return; const p = gbp(); const { n, d, ...valores } = GB_PRESETS[k]; Object.assign(p, valores, { preset: k }); pintarGbFormato(); gbBucle(); await guardarAuto(); }); cont.appendChild(b); }
  const cambia = (id, k, num) => $("#" + id).addEventListener(id === "gb-tam" || id === "gb-div" ? "input" : "change", async (e) => { if (gb.grabando && ["gb-fmt", "gb-fps"].includes(id)) { pintarGbFormato(); return; } const p = gbp(); p[k] = e.target.type === "checkbox" ? e.target.checked : num ? Number(e.target.value) : e.target.value; if (k !== "separados" && k !== "espejo") p.preset = "personalizado"; pintarGbFormato(); if (k === "fps") { gbBucle(); gbPantalla(); } clearTimeout(gb.tGuardar); gb.tGuardar = setTimeout(() => guardarAuto(), 400); });
  for (const [id, k, num] of [["gb-fmt", "fmt"], ["gb-dis", "dis"], ["gb-pos", "pos"], ["gb-forma", "forma"], ["gb-tam", "tam", 1], ["gb-div", "div", 1], ["gb-ajuste", "ajuste"], ["gb-fps", "fps"], ["gb-calidad", "calidad"], ["gb-fondo", "fondo"], ["gb-espejo", "espejo"], ["gb-separados", "separados"]]) cambia(id, k, num);
}
// audio del video: tu micrófono y/o el sonido del computador, mezclados
function gbAudio(conMic, conPc) {
  const fuentes = [...(conPc && gb.panStream ? gb.panStream.getAudioTracks() : []), ...(conMic && gb.camStream ? gb.camStream.getAudioTracks() : [])];
  if (fuentes.length <= 1) return fuentes.map((t) => t.clone());
  const ctx = new AudioContext(); (gb.ctxs = gb.ctxs || []).push(ctx); const dst = ctx.createMediaStreamDestination();
  for (const t of fuentes) ctx.createMediaStreamSource(new MediaStream([t])).connect(dst);
  return dst.stream.getAudioTracks();
}
function gbTipo(audioSolo) {
  const c = audioSolo ? ["audio/webm;codecs=opus", "audio/webm"] : ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return c.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}
// Prepara un grabador que va guardando por partes (cada segundo) directo al disco
async function gbGrabador(stream, nombre, bps, etiqueta) {
  const audioSolo = !stream.getVideoTracks().length, a = await window.ctv.grabAbrir(nombre);
  const rec = new MediaRecorder(stream, { mimeType: gbTipo(audioSolo), videoBitsPerSecond: bps, audioBitsPerSecond: 160000 });
  const g = { rec, id: a.id, ruta: a.ruta, etiqueta, cadena: Promise.resolve(), bytes: 0 };
  rec.ondataavailable = (ev) => { if (!ev.data || !ev.data.size) return; g.bytes += ev.data.size; g.cadena = g.cadena.then(() => ev.data.arrayBuffer()).then((b) => window.ctv.grabTrozo(g.id, b)); };
  g.fin = new Promise((ok) => { rec.onstop = () => ok(); });
  return g;
}
async function gbGrabar() {
  const p = gbp(), st = $("#gb-estado");
  if (!gb.camStream && !gb.panStream) { st.textContent = "⚠ Elige al menos la cámara o una pantalla."; return; }
  $("#b-gb-grabar").disabled = true; st.textContent = "Preparando…";
  const d = new Date(), base = "grabacion_" + d.getFullYear() + "-" + gbDos(d.getMonth() + 1) + "-" + gbDos(d.getDate()) + "_" + gbDos(d.getHours()) + "-" + gbDos(d.getMinutes()) + "-" + gbDos(d.getSeconds());
  try {
    gb.recs = [];
    const fps = Number(p.fps) || 30, bps = (GB_BPS[p.calidad] || GB_BPS.alta) * (fps > 30 ? 1.5 : 1), hayVideo = (gb.camStream && gb.camStream.getVideoTracks().length) || gb.panStream;
    // 1) el video listo para publicar, en el formato y diseño elegidos
    if (hayVideo) {
      gbAjustarLienzo(); gbDibujar(); gbBucle();
      const lienzo = $("#gb-lienzo").captureStream(fps);
      const nombreFmt = { vertical: "_vertical.webm", horizontal: "_horizontal.webm", cuadrado: "_cuadrado.webm" }[p.fmt];
      gb.recs.push(await gbGrabador(new MediaStream([...lienzo.getVideoTracks(), ...gbAudio(true, true)]), base + nombreFmt, bps, { vertical: "Video vertical", horizontal: "Video horizontal", cuadrado: "Video cuadrado" }[p.fmt]));
    }
    // 2) opcional: cámara y pantalla por separado, en su tamaño original (para editar después)
    if (p.separados || !hayVideo) {
      if (gb.camStream) gb.recs.push(await gbGrabador(gb.camStream, base + (gb.camStream.getVideoTracks().length ? "_camara.webm" : "_voz.webm"), 6000000, gb.camStream.getVideoTracks().length ? "Cámara (aparte)" : "Voz"));
      if (gb.panStream) gb.recs.push(await gbGrabador(new MediaStream([...gb.panStream.getVideoTracks(), ...gbAudio(p.micEnPan, true)]), base + "_pantalla.webm", 8000000, "Pantalla (aparte)"));
    }
  } catch (e) { st.textContent = "⚠ No se pudo empezar: " + e.message; $("#b-gb-grabar").disabled = false; return; }
  for (const g of gb.recs) g.rec.start(1000);   // las dos empiezan en el mismo instante
  gb.grabando = true; gb.pausa = false; gb.t0 = Date.now(); gb.acumulado = 0;
  document.body.classList.add("gb-grabando");
  $("#b-gb-grabar").disabled = false; $("#b-gb-grabar").textContent = "■ Detener"; $("#b-gb-grabar").classList.add("gb-rojo"); $("#b-gb-pausa").classList.remove("oculto"); $("#b-gb-pausa").textContent = "❚❚ Pausar";
  st.textContent = "● Grabando " + gb.recs.map((g) => g.etiqueta.toLowerCase()).join(" y ") + "…";
  $$("#gb-cam, #gb-mic, #gb-cam-cal, #gb-sonido-pc, #gb-mic-en-pan, #b-gb-fuentes, #b-gb-sin-pan").forEach((e) => (e.disabled = true));
  clearInterval(gb.timer); gb.timer = setInterval(() => { $("#gb-tiempo").textContent = gbFmt(gb.acumulado + (gb.pausa ? 0 : Date.now() - gb.t0)); }, 250);
}
function gbPausar() {
  if (!gb.grabando) return;
  if (!gb.pausa) { gb.recs.forEach((g) => g.rec.pause()); gb.acumulado += Date.now() - gb.t0; gb.pausa = true; $("#b-gb-pausa").textContent = "▶ Continuar"; $("#gb-estado").textContent = "❚❚ En pausa"; }
  else { gb.recs.forEach((g) => g.rec.resume()); gb.t0 = Date.now(); gb.pausa = false; $("#b-gb-pausa").textContent = "❚❚ Pausar"; $("#gb-estado").textContent = "● Grabando…"; }
}
async function gbDetener() {
  const st = $("#gb-estado"), p = gbp(), dur = gb.acumulado + (gb.pausa ? 0 : Date.now() - gb.t0);
  clearInterval(gb.timer); $("#b-gb-grabar").disabled = true; $("#b-gb-pausa").classList.add("oculto"); st.textContent = "Guardando…";
  for (const g of gb.recs) if (g.rec.state !== "inactive") g.rec.stop();
  await Promise.all(gb.recs.map((g) => g.fin));
  const hechos = [];
  for (const g of gb.recs) { await g.cadena.catch(() => {}); const ruta = await window.ctv.grabCerrar(g.id); hechos.push({ etiqueta: g.etiqueta, ruta: ruta || g.ruta, mb: Math.round(g.bytes / 1048576 * 10) / 10 }); }
  for (const c of gb.ctxs || []) c.close().catch(() => {}); gb.ctxs = [];
  gb.grabando = false; gb.recs = []; document.body.classList.remove("gb-grabando");
  $("#b-gb-grabar").textContent = "● Grabar"; $("#b-gb-grabar").classList.remove("gb-rojo"); $("#b-gb-grabar").disabled = false;
  $$("#gb-cam, #gb-mic, #gb-cam-cal, #gb-sonido-pc, #gb-mic-en-pan, #b-gb-fuentes, #b-gb-sin-pan").forEach((e) => (e.disabled = false));
  const item = { cuando: new Date(), dur, archivos: hechos }; gb.lista.unshift(item); pintarGbLista();
  if (p.mp4) {
    for (const [i, h] of hechos.entries()) {
      st.textContent = "Convirtiendo a MP4 (" + (i + 1) + " de " + hechos.length + ")… puede tardar un poco"; h.convirtiendo = true; pintarGbLista();
      const r = await window.ctv.grabMp4(h.ruta); h.convirtiendo = false;
      if (r && r.ok) h.ruta = r.ruta; else h.error = "No se pudo convertir a MP4 (quedó en WebM): " + ((r && r.error) || "");
      pintarGbLista();
    }
  }
  st.textContent = "✔ Guardado: " + hechos.map((h) => h.etiqueta.toLowerCase()).join(" y ") + " (" + gbFmt(dur) + ").";
}
function pintarGbLista() {
  const cont = $("#gb-lista"); cont.innerHTML = "";
  if (!gb.lista.length) { cont.innerHTML = '<div class="pz-vacio">Todavía no grabaste nada.</div>'; return; }
  for (const it of gb.lista) {
    const c = document.createElement("div"); c.className = "gb-item";
    const h = document.createElement("div"); h.className = "ct-tanda-h"; h.innerHTML = "<b></b> · <span class='chico'></span>";
    $("b", h).textContent = it.cuando.toLocaleTimeString(); $(".chico", h).textContent = "duración " + gbFmt(it.dur); c.appendChild(h);
    const g = document.createElement("div"); g.className = "gb-arch";
    for (const a of it.archivos) {
      const w = document.createElement("div"); w.className = "gb-a";
      const nombre = a.ruta.split(/[\\/]/).pop();
      w.innerHTML = '<div class="gb-a-t"><b></b> <span class="chico"></span></div>';
      $("b", w).textContent = a.etiqueta; $(".chico", w).textContent = nombre + (a.mb ? " · " + a.mb + " MB" : "");
      if (a.convirtiendo) { const x = document.createElement("div"); x.className = "chico"; x.textContent = "Convirtiendo a MP4…"; w.appendChild(x); }
      else {
        const v = document.createElement("video"); v.controls = true; v.preload = "metadata"; v.src = urlArchivo(a.ruta); w.appendChild(v);
        if (a.error) { const x = document.createElement("div"); x.className = "pz-falta"; x.textContent = "⚠ " + a.error.slice(0, 200); w.appendChild(x); }
        const b = document.createElement("div"); b.className = "barra";
        const ab = document.createElement("button"); ab.className = "mini"; ab.type = "button"; ab.textContent = "Abrir carpeta"; ab.addEventListener("click", () => window.ctv.openPath(a.ruta.replace(/[\\/][^\\/]+$/, "")));
        const ct = document.createElement("button"); ct.className = "mini"; ct.type = "button"; ct.textContent = "Enviar a Cortar y silencios"; ct.addEventListener("click", async () => { ir("cortar"); await ctAgregar([a.ruta]); });
        b.appendChild(ab); b.appendChild(ct); w.appendChild(b);
      }
      g.appendChild(w);
    }
    c.appendChild(g); cont.appendChild(c);
  }
}
$("#gb-cam").addEventListener("change", async (e) => { gbp().cam = e.target.value; await guardarAuto(); gbCamara(); });
$("#gb-mic").addEventListener("change", async (e) => { gbp().mic = e.target.value; await guardarAuto(); gbCamara(); });
$("#gb-cam-cal").addEventListener("change", async (e) => { gbp().cal = e.target.value; await guardarAuto(); gbCamara(); });
$("#gb-sonido-pc").addEventListener("change", async (e) => { gbp().sonidoPc = e.target.checked; await guardarAuto(); gbPantalla(); });
$("#gb-mic-en-pan").addEventListener("change", async (e) => { gbp().micEnPan = e.target.checked; await guardarAuto(); });
$("#gb-mp4").addEventListener("change", async (e) => { gbp().mp4 = e.target.checked; await guardarAuto(); });
$("#b-gb-fuentes").addEventListener("click", () => gbFuentes());
$("#b-gb-sin-pan").addEventListener("click", async () => { gbp().pan = ""; await guardarAuto(); gbPantalla(); });
$("#b-gb-grabar").addEventListener("click", () => (gb.grabando ? gbDetener() : gbGrabar()));
$("#b-gb-pausa").addEventListener("click", gbPausar);
$("#b-gb-dest").addEventListener("click", async () => { const p = await window.ctv.pickFolder("Carpeta para las grabaciones"); if (!p) return; ajustes.dirs.grabacion = p; await guardarAuto(); pintarGbDestino(); });
$("#b-gb-dest-abrir").addEventListener("click", () => window.ctv.openPath(ajustes.dirs.grabacion || "grabaciones"));

// ---------------------------------------------------------------- ajustes
// Las carpetas y opciones se eligen en la misma pantalla de cada tipo de edicion y se guardan solas.
const NOMBRES_DIRS = {
  dianchiResultado: "Resultados de Dianchi", imagenes: "Carpeta de imágenes", relleno: "Videos de relleno",
  diegaoResultado: "Resultados de Diegao", diegaoFuente: "Videos fuente (evento)", diegaoImagenes: "Carpeta de imágenes (Diegao)",
  preciosVideos: "Videos de fondo (Precios)", preciosImagenes: "Carpeta de imágenes (Precios)", preciosResultado: "Resultados de Anuncios Con Precio", infografiasResultado: "Resultados de Infografías Animadas", animtextoResultado: "Resultados de Animación de Texto", subtituladoResultado: "Resultados de Subtitulado", personalizadosSinEdicion: "Videos sin edición", personalizadosReferencias: "Referencias", personalizadosExportados: "Exportados", personalizadosTemporales: "Temporales",
  claudeVideos: "Carpeta de videos", claudeImagenes: "Carpeta de imágenes", claudeSalida: "Carpeta de salida",
  cortarEntrada: "Video a cortar (entrada)", cortarResultado: "Resultados de los cortes",
};
const SECCIONES = {
  "dianchi-imagenes": ["imagenes"],
  "dianchi-videos": ["relleno"],
  "dianchi-resultados": ["dianchiResultado"],
  "diegao-fuente": ["diegaoFuente"],
  "diegao-imagenes": ["diegaoImagenes"],
  "diegao-resultados": ["diegaoResultado"],
  "precios-videos": ["preciosVideos"],
  "precios-imagenes": ["preciosImagenes"],
  "precios-resultados": ["preciosResultado"],
  "animtexto-resultados": ["animtextoResultado"],
  cortar: ["cortarEntrada", "cortarResultado"],
};
const VOCES = [["es-MX-JorgeNeural", "Jorge (México, hombre)"], ["es-MX-DaliaNeural", "Dalia (México, mujer)"], ["es-CO-GonzaloNeural", "Gonzalo (Colombia, hombre)"], ["es-CO-SalomeNeural", "Salomé (Colombia, mujer)"], ["es-ES-AlvaroNeural", "Álvaro (España, hombre)"]];
// ---------------------------------------------------------------- Anuncios Con Precio (video de 15 s, formato Reels)
const PR_IDIOMAS = [["es", "Español"], ["en", "English"], ["pt", "Português"], ["de", "Deutsch"]];
const PR_VOCES = {
  es: VOCES,
  en: [["en-US-GuyNeural", "Guy (EE. UU., hombre)"], ["en-US-JennyNeural", "Jenny (EE. UU., mujer)"]],
  pt: [["pt-BR-AntonioNeural", "Antonio (Brasil, hombre)"], ["pt-BR-FranciscaNeural", "Francisca (Brasil, mujer)"]],
  de: [["de-DE-ConradNeural", "Conrad (Alemania, hombre)"], ["de-DE-KatjaNeural", "Katja (Alemania, mujer)"]],
};
const PR0 = { idioma: "es", voz: "es-MX-JorgeNeural", rubro: "", servicio: "", ubicacion: "", titulo: "", incluye: "", precio: "", cta: "me", videos: "auto", imagenes: "auto", generado: false };
const ES0 = { tarjeta: "#1c1030", opacidad: 0.8, amarillo: "#FFD400", letras: "#FFFFFF", chip: "#D61480", escala: 1, posicion: "centro", diseno: "modelo", oscuro: 0.28 };
function prp() { const p = ajustes.presets.precios || (ajustes.presets.precios = {}); for (const k of Object.keys(PR0)) if (p[k] === undefined) p[k] = PR0[k]; return p; }
function esp() { const p = ajustes.presets.preciosEstilo || (ajustes.presets.preciosEstilo = {}); for (const k of Object.keys(ES0)) if (p[k] === undefined) p[k] = ES0[k]; return p; }
function llenarSelect(sel, pares, valor) {
  sel.innerHTML = "";
  for (const [v, n] of pares) { const o = document.createElement("option"); o.value = v; o.textContent = n; sel.appendChild(o); }
  sel.value = valor;
}
function pintarPrecios() {
  if (!ajustes || !$("#pr-idioma")) return;
  const p = prp(), e = esp();
  llenarSelect($("#pr-idioma"), PR_IDIOMAS, p.idioma);
  llenarSelect($("#pr-rubro"), [["", "Elige un rubro…"], ...OPC.rubros.map((r) => [r, r])], p.rubro);
  const voces = PR_VOCES[p.idioma] || VOCES;
  if (!voces.some((v) => v[0] === p.voz)) p.voz = voces[0][0];
  llenarSelect($("#pr-voz"), voces, p.voz);
  for (const [id, k] of [["pr-servicio", "servicio"], ["pr-ubicacion", "ubicacion"], ["pr-titulo", "titulo"], ["pr-incluye", "incluye"], ["pr-precio", "precio"]]) if (document.activeElement !== $("#" + id)) $("#" + id).value = p[k];
  for (const [nombre, valor] of [["pr-videos", p.videos], ["pr-imagenes", p.imagenes], ["pr-cta", p.cta]]) $$('input[name="' + nombre + '"]').forEach((r) => (r.checked = r.value === valor));
  $("#caja-pr-videos").classList.toggle("oculto", p.videos !== "carpeta");
  $("#caja-pr-imagenes").classList.toggle("oculto", p.imagenes !== "carpeta");
  $("#pr-aspecto").classList.toggle("oculto", !p.generado);
  for (const k of ["tarjeta", "amarillo", "letras", "chip"]) $("#es-" + k).value = e[k];
  $("#es-opacidad").value = Math.round(e.opacidad * 100); $("#es-opacidad-v").textContent = Math.round(e.opacidad * 100) + " %";
  $("#es-escala").value = Math.round(e.escala * 100); $("#es-escala-v").textContent = Math.round(e.escala * 100) + " %";
  $("#es-posicion").value = e.posicion;
  $("#pr-diseno").value = e.diseno; $("#es-oscuro").value = Math.round(e.oscuro * 100); $("#es-oscuro-v").textContent = Math.round(e.oscuro * 100) + " %";
  $("#pr-aspecto").dataset.d = e.diseno; $("#sec-pr-imagenes").classList.toggle("oculto", e.diseno === "modelo");
}
function cambioPrecios(fn) { return (ev) => { fn(ev.target.value, ev.target); guardarAuto(); }; }
$("#pr-idioma").addEventListener("change", cambioPrecios((v) => { const p = prp(); p.idioma = v; p.voz = PR_VOCES[v][0][0]; }));
$("#pr-rubro").addEventListener("change", cambioPrecios((v) => { prp().rubro = v; }));
$("#pr-voz").addEventListener("change", cambioPrecios((v) => { prp().voz = v; }));
for (const [id, k] of [["pr-servicio", "servicio"], ["pr-ubicacion", "ubicacion"], ["pr-titulo", "titulo"], ["pr-incluye", "incluye"], ["pr-precio", "precio"]]) {
  $("#" + id).addEventListener("input", (ev) => { prp()[k] = ev.target.value; });
  $("#" + id).addEventListener("change", () => guardarAuto());
}
for (const [nombre, k] of [["pr-videos", "videos"], ["pr-imagenes", "imagenes"], ["pr-cta", "cta"]]) $$('input[name="' + nombre + '"]').forEach((r) => r.addEventListener("change", (ev) => { prp()[k] = ev.target.value; guardarAuto(); }));
for (const k of ["tarjeta", "amarillo", "letras", "chip"]) $("#es-" + k).addEventListener("change", (ev) => { esp()[k] = ev.target.value; guardarAuto(); });
$("#es-opacidad").addEventListener("input", (ev) => { esp().opacidad = Number(ev.target.value) / 100; $("#es-opacidad-v").textContent = ev.target.value + " %"; });
$("#es-escala").addEventListener("input", (ev) => { esp().escala = Number(ev.target.value) / 100; $("#es-escala-v").textContent = ev.target.value + " %"; });
for (const id of ["es-opacidad", "es-escala"]) $("#" + id).addEventListener("change", () => guardarAuto());
$("#pr-diseno").addEventListener("change", (ev) => { esp().diseno = ev.target.value; guardarAuto(); });
$("#es-oscuro").addEventListener("input", (ev) => { esp().oscuro = Number(ev.target.value) / 100; $("#es-oscuro-v").textContent = ev.target.value + " %"; });
$("#es-oscuro").addEventListener("change", () => guardarAuto());
$("#es-posicion").addEventListener("change", (ev) => { esp().posicion = ev.target.value; guardarAuto(); });
$("#b-precios-restablecer").addEventListener("click", () => { ajustes.presets.preciosEstilo = { ...ES0 }; guardarAuto(); });
async function correrPrecios(modo) {
  const p = prp(), st = $("#pr-estado");
  st.textContent = "Comprobando que tengas la última versión…";
  if (!(await exigirUltimaVersion())) { st.textContent = "⚠ Primero hay que actualizar a la última versión."; return; }
  st.textContent = "";
  if (modo === "generar") {
    const falta = !p.rubro ? "el rubro" : !p.servicio.trim() ? "el servicio" : !p.titulo.trim() ? "el título" : !p.incluye.trim() ? "lo que incluye el servicio" : !p.precio.trim() ? "el precio promocional" : "";
    if (falta) { st.textContent = "⚠ Falta " + falta + "."; return; }
  }
  st.textContent = modo === "generar" ? "Generando el video… (voz, videos y montaje; puede tardar 1–3 minutos)" : "Montando con el nuevo aspecto…";
  ajustes.presets.lineaActiva = "precios"; await guardarAuto();
  const r = await window.ctv.run({ linea: "precios", modo, slugs: [] });
  if (r && r.error) { st.textContent = "⚠ " + r.error; return; }
  if (r && r.ok) { p.generado = true; st.textContent = "✔ Listo. Está en la carpeta de resultados."; await guardarAuto(); }
  else st.textContent = "⚠ No se pudo terminar; revisa el registro de abajo.";
}
$("#b-precios-generar").addEventListener("click", () => correrPrecios("generar"));
$("#b-precios-aspecto").addEventListener("click", () => correrPrecios("aspecto"));
const ESTILOS = [
  ["minimalista", "Minimalista", "Poco contenido, mucho espacio en blanco y un solo acento.", "v"],
  ["flat", "Flat design", "Colores planos, sin sombras ni texturas.", "v"],
  ["skeuo", "Skeuomorfismo", "Imita objetos reales, con brillos, relieve y materiales.", "v"],
  ["neumorfismo", "Neumorfismo", "Elementos suaves que parecen salir del fondo.", "v"],
  ["glass", "Glassmorphism", "Transparencia y desenfoque tipo vidrio esmerilado.", "v"],
  ["clay", "Claymorphism", "Formas infladas y redondeadas, tipo plastilina.", "v"],
  ["neobrutalismo", "Neobrutalismo", "Bordes negros gruesos, colores vivos y sombras duras.", "v"],
  ["bento", "Bento grid", "Contenido en cajas de distintos tamaños, como un bento.", "v"],
  ["neon", "Oscuro y neón (cyberpunk)", "Fondo oscuro con acentos luminosos.", "v"],
  ["aurora", "Gradientes y aurora", "Degradados fluidos y fondos de color en malla.", "v"],
  ["retro", "Retro, Y2K y vaporwave", "Nostalgia de los 80, 90 y 2000.", "v"],
  ["isometrico", "Isométrico y 3D", "Objetos en perspectiva o con volumen.", "v"],
  ["ilustrado", "Ilustrado y hecho a mano", "Trazos orgánicos, garabatos y texturas.", "v"],
  ["editorial", "Tipográfico y editorial", "El texto es el protagonista, estilo revista.", "v"],
  ["memphis", "Maximalismo y Memphis", "Muchos colores, patrones y formas geométricas.", "v"],
  ["material", "Material design (Google)", "Capas, elevación y componentes estandarizados.", "f"],
  ["apple", "Human Interface (Apple)", "El estilo de iOS y macOS, con su vidrio líquido.", "f"],
  ["fluent", "Fluent (Microsoft)", "Profundidad, luz y materiales en Windows.", "f"],
  ["responsivo", "Responsivo y mobile-first", "Se adapta a cualquier pantalla, empezando por el celular.", "f"],
  ["accesible", "Accesible e inclusivo", "Contraste, tamaños y lectura pensados para todas las personas.", "f"],
  ["atomico", "Atomic design y design systems", "Componentes reutilizables que mantienen la coherencia de una marca.", "f"],
  ["oscuro", "Modo oscuro", "Nació por legibilidad y ahorro de batería.", "f"],
];
const IF_DEMO = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 110"><rect width="90" height="110" fill="#fff"/><circle cx="45" cy="26" r="13" fill="#d61480"/><rect x="42" y="19" width="6" height="14" rx="2" fill="#fff"/><rect x="18" y="50" width="54" height="8" rx="3" fill="#2a2a3a"/><rect x="12" y="68" width="66" height="5" rx="2" fill="#aaa"/><rect x="12" y="79" width="66" height="5" rx="2" fill="#aaa"/><rect x="24" y="90" width="42" height="5" rx="2" fill="#aaa"/></svg>');
const IF0 = { imagen: "", estilos: [], titulo: "", subtitulo: "", duracion: 0, idioma: "", voz: "", formato: "reels" };
const ifListos = [];
function ifVideoListo(ruta) {
  const r = ruta.replace(/\\/g, "/"), nombre = r.split("/").pop(); if (ifListos.includes(r)) return; ifListos.push(r);
  const url = "file:///" + r.replace(/^\/+/, "").split("/").map((s, i) => (i === 0 ? s : encodeURIComponent(s))).join("/");
  const d = document.createElement("div"); d.className = "if-res";
  d.innerHTML = '<video controls loop preload="metadata"></video><div><b></b><a class="boton-a" download>Descargar video</a></div>';
  $("video", d).src = url; $("b", d).textContent = nombre; const a = $("a", d); a.href = url; a.download = nombre;
  const px = nombre.startsWith("animtexto_") ? "at" : nombre.includes("_subtitulado_") ? "sb" : "if";
  if (!$("#" + px + "-lista")) return;   // Infografías y Subtitulado se quitaron: solo queda Animación de Texto
  $("#" + px + "-lista").prepend(d); $("#" + px + "-resultados").classList.remove("oculto");
}

// ---------------------------------------------------------------- Animación de Texto: el texto lo escribe la persona; mismo motor y mismos estilos que Infografías
const AT0 = { tema: "", narracionSeg: 30, tono: "Cercano", texto: "", estilos: [], titulo: "", subtitulo: "", duracion: 0, idioma: "", voz: "", formato: "reels" };
function atp() { const p = ajustes.presets.animtexto || (ajustes.presets.animtexto = {}); for (const k of Object.keys(AT0)) if (p[k] === undefined) p[k] = Array.isArray(AT0[k]) ? [] : AT0[k]; return p; }
let atConstruido = false;
function atCuentaTexto() {
  const t = ($("#at-texto").value || "").trim(), pal = t ? t.split(/\s+/).length : 0, seg = Math.round(pal / 2.5);
  $("#at-cuenta-t").textContent = pal ? pal + " palabras · narración de unos " + (seg >= 60 ? Math.floor(seg / 60) + " min " + (seg % 60) + " s" : seg + " s") : "";
}
function pintarAnimTexto() {
  if (!ajustes || !$("#at-est-v")) return;
  const p = atp(), v = $("#v-animtexto");
  v.style.setProperty("--img", 'url("' + IF_DEMO + '")');
  if (!atConstruido) {
    atConstruido = true;
    for (const [clave, nombre, desc, g] of ESTILOS) {
      const l = document.createElement("label"); l.className = "est"; l.dataset.e = clave;
      l.innerHTML = '<div class="pv pv-' + clave + '"><i class="pv-t"></i><div class="pv-c"></div><i class="pv-s"></i></div><b></b><span class="d"></span><span class="ok">✓</span><input type="checkbox" />';
      $("b", l).textContent = nombre; $(".d", l).textContent = desc;
      $("input", l).addEventListener("change", (ev) => { const q = atp(), s = new Set(q.estilos); if (ev.target.checked) s.add(clave); else s.delete(clave); q.estilos = ESTILOS.map((e) => e[0]).filter((k) => s.has(k)); guardarAuto(); });
      $(g === "v" ? "#at-est-v" : "#at-est-f").appendChild(l);
    }
  }
  $$(".est", v).forEach((l) => { const on = p.estilos.includes(l.dataset.e); l.classList.toggle("sel", on); $("input", l).checked = on; });
  $("#at-cuenta").textContent = p.estilos.length ? p.estilos.length + (p.estilos.length === 1 ? " estilo elegido" : " estilos elegidos") : "Ninguno elegido todavía";
  for (const [id, k] of [["at-tema", "tema"], ["at-texto", "texto"], ["at-titulo", "titulo"], ["at-subtitulo", "subtitulo"]]) if (document.activeElement !== $("#" + id)) $("#" + id).value = p[k];
  $("#at-nar").value = String([15, 20, 30, 45, 60, 90].includes(Number(p.narracionSeg)) ? p.narracionSeg : 30); $("#at-tono").value = p.tono || "Cercano";
  atCuentaTexto();
  $("#at-formato").value = p.formato; $("#at-duracion").value = String([10, 15, 20, 30].includes(Number(p.duracion)) ? p.duracion : 0); $("#at-idioma").value = p.idioma || "";
  if (!$("#at-voz").options.length) llenarSelect($("#at-voz"), [["", "Automática (según el idioma del texto)"], ["none", "Sin voz (solo animación)"], ...VOCES, ...PR_VOCES.en, ...PR_VOCES.pt, ...PR_VOCES.de], p.voz || "");
  $("#at-voz").value = p.voz || "";
}
$("#at-nar").addEventListener("change", (ev) => { atp().narracionSeg = Number(ev.target.value); guardarAuto(); });
$("#at-tono").addEventListener("change", (ev) => { atp().tono = ev.target.value; guardarAuto(); });
function atGuionListo(texto) {
  const p = atp(); p.texto = String(texto || "").trim(); $("#at-texto").value = p.texto; atCuentaTexto(); guardarAuto();
  $("#at-estado").textContent = "✔ Texto listo. Revísalo, edítalo si quieres, elige los estilos y pulsa «Generar videos».";
}
const lineaGuion = (l) => { const m = l.match(/^CTV_GUION (\{.*\})\s*$/); if (!m) return false; try { const tx = JSON.parse(m[1]).texto; atGuionListo(tx); } catch {} return true; };
$("#b-at-chatgpt").addEventListener("click", async () => {
  const p = atp(), st = $("#at-estado"); p.tema = $("#at-tema").value.trim();
  if (!p.tema) { st.textContent = "⚠ Escribe primero la temática a resolver."; return; }
  if (!(ajustes.openaiKey || "").trim()) { st.textContent = "⚠ Falta la clave de OpenAI: pégala en Ajustes → Clave de OpenAI (ChatGPT)."; return; }
  st.textContent = "Comprobando que tengas la última versión…";
  if (!(await exigirUltimaVersion())) { st.textContent = "⚠ Primero hay que actualizar a la última versión."; return; }
  st.textContent = "Consultando a ChatGPT… (unos segundos)";
  ajustes.presets.lineaActiva = "animtexto"; await guardarAuto();
  const r = await window.ctv.run({ linea: "infografias", modo: "guion", slugs: [] });
  if (r && r.error) { st.textContent = "⚠ " + r.error; return; }
  if (!r || !r.ok) st.textContent = "⚠ No se pudo redactar el texto; revisa el registro de abajo.";
});
for (const [id, k] of [["at-tema", "tema"], ["at-texto", "texto"], ["at-titulo", "titulo"], ["at-subtitulo", "subtitulo"]]) {
  $("#" + id).addEventListener("input", (ev) => { atp()[k] = ev.target.value; if (k === "texto") atCuentaTexto(); });
  $("#" + id).addEventListener("change", () => guardarAuto());
}
$("#b-at-archivo").addEventListener("click", () => $("#at-archivo").click());
$("#at-archivo").addEventListener("change", async (ev) => {
  const f = ev.target.files && ev.target.files[0]; ev.target.value = ""; if (!f) return;
  const txt = (await f.text()).replace(/^\uFEFF/, "").trim(); atp().texto = txt.slice(0, 6000); $("#at-estado").textContent = txt.length > 6000 ? "⚠ El archivo es largo: se usarán los primeros 6000 caracteres." : ""; await guardarAuto();
});
$("#b-at-limpiar").addEventListener("click", () => { atp().texto = ""; $("#at-texto").value = ""; atCuentaTexto(); guardarAuto(); });
$("#at-formato").addEventListener("change", (ev) => { atp().formato = ev.target.value; guardarAuto(); });
$("#at-voz").addEventListener("change", (ev) => { atp().voz = ev.target.value; guardarAuto(); });
$("#at-idioma").addEventListener("change", (ev) => { atp().idioma = ev.target.value; guardarAuto(); });
$("#at-duracion").addEventListener("change", (ev) => { atp().duracion = Number(ev.target.value); guardarAuto(); });
$("#b-at-todos").addEventListener("click", () => { atp().estilos = ESTILOS.map((e) => e[0]); guardarAuto(); });
$("#b-at-ninguno").addEventListener("click", () => { atp().estilos = []; guardarAuto(); });
$("#b-at-generar").addEventListener("click", async () => {
  const p = atp(), st = $("#at-estado");
  p.texto = $("#at-texto").value;
  if (p.texto.trim().length < 15) { st.textContent = "⚠ Escribe primero el texto que quieres animar."; return; }
  if (!p.estilos.length) { st.textContent = "⚠ Elige al menos un estilo de diseño."; return; }
  st.textContent = "Comprobando que tengas la última versión…";
  if (!(await exigirUltimaVersion())) { st.textContent = "⚠ Primero hay que actualizar a la última versión."; return; }
  st.textContent = "Generando " + p.estilos.length + (p.estilos.length === 1 ? " video" : " videos") + "… primero Claude Code interpreta tu texto (unos segundos), luego se genera la voz y se anima cada estilo (alrededor de 1 minuto cada uno)";
  ajustes.presets.lineaActiva = "animtexto"; await guardarAuto();
  const antes = $("#at-lista").children.length;
  const r = await window.ctv.run({ linea: "infografias", modo: "generar", slugs: [] });
  if (r && r.ok && $("#at-lista").children.length === antes) { st.textContent = "⚠ Terminó pero no se creó ningún video. Revisa el registro de abajo."; return; }
  if (r && r.error) { st.textContent = "⚠ " + r.error; return; }
  st.textContent = r && r.ok ? "✔ Listo. Tus videos aparecen abajo para verlos y descargarlos." : "⚠ No se pudo terminar; revisa el registro de abajo.";
});

// ---------------------------------------------------------------- Personalizados: 4 carpetas (sin edición, referencias con su descripción, exportados, temporales) + pedido a Claude Code
// Personalizados se quitó de la app; Cortar sigue usando su motor (copiar videos, leer carpetas) con estos ayudantes
function pzp() { const p = ajustes.presets.personalizados || (ajustes.presets.personalizados = {}); if (!p.descripciones) p.descripciones = {}; return p; }
function urlArchivo(ruta) { return "file:///" + String(ruta).replace(/\\/g, "/").split("/").map((s, i) => (i === 0 && /^[A-Za-z]:$/.test(s) ? s : encodeURIComponent(s))).join("/") + "#t=0.1"; }   // #t=0.1: muestra el primer cuadro como miniatura
async function elegirVideos(titulo) { const r = await window.ctv.pickFile(titulo, true); return !r ? [] : Array.isArray(r) ? r : [r]; }
$$(".sel-voz").forEach((s) => { for (const [v, n] of VOCES) { const o = document.createElement("option"); o.value = v; o.textContent = n; s.appendChild(o); } });
async function guardarAuto() {
  ajustes = await window.ctv.saveSettings(ajustes);
  pintarSecciones();
  repintarBriefs();   // los botones de rubro, temática, etc. guardan sus listas dentro del objeto de ajustes: al cambiar ese objeto hay que volver a enlazarlos o el conteo se queda pegado
}
function repintarBriefs() {
  for (const l of ["dianchi", "diegao"]) conLinea(l, pintarBrief);
}
function pintarSecciones() {
  for (const [sec, claves] of Object.entries(SECCIONES)) {
    const c = $("#cfg-" + sec); c.innerHTML = "";
    for (const k of claves) {
      const f = document.createElement("div"); f.className = "fila";
      f.innerHTML = '<span class="et-f"></span><input readonly placeholder="(carpeta predeterminada dentro de la carpeta de trabajo)" /><button data-k="' + k + '">Elegir</button><button data-x="' + k + '">Quitar</button>';
      $(".et-f", f).textContent = NOMBRES_DIRS[k]; $("input", f).value = ajustes.dirs[k] || "";
      c.appendChild(f);
    }
    $$("[data-k]", c).forEach((b) => b.addEventListener("click", async () => {
      const p = await window.ctv.pickFolder(NOMBRES_DIRS[b.dataset.k]); if (!p) return;
      ajustes.dirs[b.dataset.k] = p; guardarAuto();
    }));
    $$("[data-x]", c).forEach((b) => b.addEventListener("click", () => { ajustes.dirs[b.dataset.x] = ""; guardarAuto(); }));
  }
  $("#pr-efectos").checked = !!ajustes.presets.efectos;
  for (const [nombre, preset, caja] of [["fuente-imagenes", "imagenesCollage", "#caja-imagenes"], ["fuente-videos", "rellenoLocal", "#caja-videos"]]) {
    const v = ajustes.presets[preset] ? "carpeta" : "auto";
    $$('input[name="' + nombre + '"]').forEach((r) => (r.checked = r.value === v));
    $(caja).classList.toggle("oculto", v !== "carpeta");
  }
  for (const [nombre, valor, caja] of [["fuente-imagenes-d", ajustes.presets.imagenesCollageDiegao ? "carpeta" : "auto", "#caja-imagenes-d"], ["fuente-videos-d", ajustes.presets.rellenoLocalDiegao === false ? "auto" : "carpeta", "#caja-videos-d"]]) {
    $$('input[name="' + nombre + '"]').forEach((r) => (r.checked = r.value === valor));
    $(caja).classList.toggle("oculto", valor !== "carpeta");
  }
  for (const k of ["burbuja", "pasos", "collage", "sfx", "cierre"]) $("#ev-" + k).checked = ajustes.presets.eventos[k] !== false;
  $$(".est-video").forEach((s) => (s.value = estiloVideo()));
  resumenDianchi();
  pintarPrecios();
  pintarAnimTexto();
  pintarCortar();
  $$(".sel-voz").forEach((s) => (s.value = ajustes.presets.voz));
}
$$('input[name="fuente-imagenes"]').forEach((r) => r.addEventListener("change", (e) => { ajustes.presets.imagenesCollage = e.target.value === "carpeta"; guardarAuto(); }));
for (const k of ["burbuja", "pasos", "collage", "sfx", "cierre"]) $("#ev-" + k).addEventListener("change", (e) => { ajustes.presets.eventos[k] = e.target.checked; guardarAuto(); });
$("#pr-efectos").addEventListener("change", (e) => { ajustes.presets.efectos = e.target.checked; guardarAuto(); });
$$('input[name="fuente-imagenes-d"]').forEach((r) => r.addEventListener("change", (e) => { ajustes.presets.imagenesCollageDiegao = e.target.value === "carpeta"; guardarAuto(); }));
$$('input[name="fuente-videos-d"]').forEach((r) => r.addEventListener("change", (e) => { ajustes.presets.rellenoLocalDiegao = e.target.value === "carpeta"; guardarAuto(); }));
$$('input[name="fuente-videos"]').forEach((r) => r.addEventListener("change", (e) => { ajustes.presets.rellenoLocal = e.target.value === "carpeta"; guardarAuto(); }));
$$(".sel-voz").forEach((s) => s.addEventListener("change", (e) => { ajustes.presets.voz = e.target.value; guardarAuto(); }));

function pintarAjustes() {
  pintarSecciones();
  for (const L of ["dianchi", "diegao"]) conLinea(L, pintarBrief);
  actualizarContador();
  $("#in-ws").value = ajustes.workspace;
  $("#in-pexels").value = ajustes.pexelsKey || "";
  $("#in-openai").value = ajustes.openaiKey || ""; $("#in-openai-modelo").value = ajustes.openaiModelo || "";
  const inc = ajustes.incluidas || {};                       // claves que vienen incluidas: ni se muestran ni se piden
  $("#bloque-pexels").classList.toggle("oculto", !!inc.pexels);
  $("#bloque-gh").classList.toggle("oculto", !!inc.github);
  $("#bloque-claves").classList.toggle("oculto", !!inc.pexels && !!inc.github);
  $("#in-gh").value = ajustes.githubToken || "";
  $("#pr-auto").checked = ajustes.autoUpdate !== false;
}
$("[data-ws]").addEventListener("click", async () => { const p = await window.ctv.pickFolder("Carpeta de trabajo"); if (p) { ajustes.workspace = p; $("#in-ws").value = p; } });
// la clave de OpenAI y el modelo se guardan al pegarlos (sin tener que acordarse de pulsar «Guardar ajustes»)
for (const [id, k] of [["in-openai", "openaiKey"], ["in-openai-modelo", "openaiModelo"]]) $("#" + id).addEventListener("change", async (ev) => { ajustes[k] = ev.target.value.trim(); ajustes = await window.ctv.saveSettings(ajustes); });
$("#b-guardar").addEventListener("click", async () => {
  ajustes.openaiKey = $("#in-openai").value.trim(); ajustes.openaiModelo = $("#in-openai-modelo").value.trim();
  ajustes.pexelsKey = $("#in-pexels").value.trim(); ajustes.githubToken = $("#in-gh").value.trim(); ajustes.autoUpdate = $("#pr-auto").checked;
  ajustes = await window.ctv.saveSettings(ajustes);
  repintarBriefs();
  $("#msg-guardar").textContent = "Guardado ✔";
  setTimeout(() => ($("#msg-guardar").textContent = ""), 2500);
});

// ---------------------------------------------------------------- entorno
const ITEMS_ENTORNO = [
  ["uv", "uv (Python)", "ffmpeg-uv", "uv"],
  ["ffmpeg", "FFmpeg", "ffmpeg", "ffmpeg"],
  ["node", "Node.js (hyperframes)", "node", "node"],
  ["claude", "Claude Code", null, null],
  ["pexels", "Clave de Pexels", null, null],
];
async function instalarTodo() {
  const r = await window.ctv.installAll();
  if (r && r.error) escribir("⚠ " + r.error);
  comprobarEntorno();
}
$("#b-instalar-todo").addEventListener("click", instalarTodo);
$("#b-instalar-todo2").addEventListener("click", instalarTodo);
async function comprobarEntorno() {
  const e = await window.ctv.checkEnv();
  const cs = await window.ctv.claudeStatus();
  const faltan = [["uv", "uv (Python)"], ["ffmpeg", "FFmpeg"], ["node", "Node.js"], ["claude", "Claude Code"]].filter(([k]) => !e[k]).map(([, n]) => n);
  $("#banner-falta").classList.toggle("oculto", !faltan.length);
  $("#txt-faltan").textContent = faltan.length ? "Falta: " + faltan.join(", ") + "." : "";
  for (const cont of [$("#lista-entorno"), $("#estado-entorno")]) {
    cont.innerHTML = "";
    for (const [k, nombre, , instalar] of ITEMS_ENTORNO) {
      if (k === "pexels" && ajustes && ajustes.incluidas && ajustes.incluidas.pexels) continue;
      const ok = !!e[k]; const f = document.createElement("div"); f.className = "estado" + (ok ? " ok" : "");
      f.innerHTML = '<span class="pt"></span><span class="n"></span><span class="r"></span>';
      $(".n", f).textContent = nombre;
      $(".r", f).textContent = ok ? (typeof e[k] === "string" ? e[k] : "listo") : k === "claude" ? "No instalado: instálalo desde claude.com/claude-code e inicia sesión" : k === "pexels" ? "Pégala en Ajustes → Claves" : "Falta";
      if (!ok && instalar && cont.id === "lista-entorno") {
        const b = document.createElement("button"); b.textContent = "Instalar"; b.addEventListener("click", async () => { await window.ctv.installDep(instalar); comprobarEntorno(); }); f.appendChild(b);
      }
      if (!ok && k === "claude" && cont.id === "lista-entorno") {
        const b = document.createElement("button"); b.textContent = "Ver cómo"; b.addEventListener("click", () => window.ctv.openUrl("https://docs.claude.com/en/docs/claude-code/setup")); f.appendChild(b);
      }
      cont.appendChild(f);
    }
    if (cs.instalado) {                                         // sesion de Claude Code
      const f = document.createElement("div"); f.className = "estado" + (cs.sesion ? " ok" : "");
      f.innerHTML = '<span class="pt"></span><span class="n">Sesión de Claude</span><span class="r"></span>';
      $(".r", f).textContent = cs.sesion ? "Iniciada" + (cs.email ? " (" + cs.email + ")" : "") : "Sin iniciar sesión";
      if (!cs.sesion) { const b = document.createElement("button"); b.textContent = "Iniciar sesión"; b.addEventListener("click", iniciarSesion); f.appendChild(b); }
      cont.appendChild(f);
    }
  }
}
$("#b-entorno").addEventListener("click", comprobarEntorno);

// ---------------------------------------------------------------- cuenta de Claude
async function actualizarCuenta() {
  const cs = await window.ctv.claudeStatus();
  const t = $("#txt-cuenta");
  $("#b-login").classList.toggle("oculto", !cs.instalado || cs.sesion);
  $("#b-logout").classList.toggle("oculto", !cs.sesion);
  t.textContent = !cs.instalado ? "Claude Code no está instalado (usa «Instalar todo lo que falta» en Ajustes)." : cs.sesion ? "● Sesión iniciada" + (cs.email ? " como " + cs.email : "") : "● Sin sesión iniciada";
  return cs;
}
let esperandoLogin = null;
let urlLogin = "";
async function iniciarSesion() {
  ir("ajustes");
  const r = await window.ctv.claudeLogin();
  if (!r.ok) return escribir("⚠ " + r.error);
  escribir("Iniciando sesión de Claude… se abrirá el navegador; si no, usa el enlace que aparece en esta pantalla.");
  if (esperandoLogin) clearInterval(esperandoLogin);
  let n = 0;
  esperandoLogin = setInterval(async () => {
    n++; const cs = await window.ctv.claudeStatus();
    if (cs.sesion || n > 90) {
      clearInterval(esperandoLogin); esperandoLogin = null;
      $("#login-ayuda").classList.add("oculto"); actualizarCuenta(); comprobarEntorno();
      if (cs.sesion) escribir("Sesión de Claude iniciada ✔");
    }
  }, 4000);
}
window.ctv.onLoginUrl(({ url }) => { urlLogin = url; $("#login-url").value = url; $("#login-ayuda").classList.remove("oculto"); });
window.ctv.onLoginFin(({ ventana }) => { if (ventana) escribir("Se abrió una ventana de comandos para iniciar sesión: sigue sus instrucciones."); });
$("#b-url-abrir").addEventListener("click", () => urlLogin && window.ctv.openUrl(urlLogin));
$("#b-url-copiar").addEventListener("click", async () => { if (urlLogin) { await window.ctv.copiar(urlLogin); escribir("Enlace copiado: pégalo en tu navegador."); } });
$("#b-codigo").addEventListener("click", async () => { const v = $("#login-codigo").value.trim(); if (!v) return; await window.ctv.claudeLoginCode(v); $("#login-codigo").value = ""; escribir("Código enviado."); });
$("#b-login-ventana").addEventListener("click", () => window.ctv.claudeLoginVentana());
$("#b-login").addEventListener("click", iniciarSesion);
$("#b-logout").addEventListener("click", async () => { await window.ctv.claudeLogout(); actualizarCuenta(); comprobarEntorno(); });
$("#b-cuenta").addEventListener("click", () => { actualizarCuenta(); comprobarEntorno(); });

// ---------------------------------------------------------------- actualizaciones
let ultimaInfo = null;
function mostrarUpd(i) {
  ultimaInfo = i;
  if (ocupado) return bloqueoActualizar(true);   // mientras trabaja se muestra el motivo del bloqueo, no el resultado de la busqueda
  const aviso = $("#aviso-upd"), txt = $("#txt-upd"), btn = $("#b-upd-ir");
  if (!i.ok) { txt.textContent = i.motivo; aviso.classList.add("oculto"); btn.disabled = true; return; }
  if (i.hay) {
    txt.textContent = "";
    aviso.textContent = "Actualización disponible (" + i.corto + "). Clic para descargar e instalar."; aviso.classList.remove("oculto"); btn.disabled = false;
  } else { txt.textContent = "Estás al día (" + i.actual + ")."; aviso.classList.add("oculto"); btn.disabled = true; }
}
window.ctv.onUpdate(mostrarUpd);
const MOTIVO_BLOQUEO = "No se puede actualizar mientras la app está trabajando: al actualizar se reinicia y se cortaría lo que se está generando. Espera a que termine o detén el proceso.";
let detenido = false;
function detener() { detenido = true; window.ctv.cancel(); escribir("■ Deteniendo el proceso…"); }
$("#b-detener").addEventListener("click", detener);
function bloqueoActualizar(b) {
  $("#b-detener").classList.toggle("oculto", !b);
  const btn = $("#b-upd"), txt = $("#txt-upd"), aviso = $("#aviso-upd");
  btn.disabled = b; btn.title = b ? MOTIVO_BLOQUEO : "";
  aviso.classList.toggle("bloqueado", b); aviso.title = b ? MOTIVO_BLOQUEO : "";
  if (b) txt.textContent = "Actualizar está bloqueado: la app está trabajando. Se podrá cuando termine o si detienes el proceso.";
  else if (ultimaInfo) mostrarUpd(ultimaInfo); else txt.textContent = "";
}
let actualizando = false;
async function actualizarAhora() {
  if (actualizando) return;
  if (ocupado) return escribir("⚠ " + MOTIVO_BLOQUEO);
  actualizando = true;
  const aviso = $("#aviso-upd");
  $("#b-upd-ir").disabled = true; $("#txt-upd").textContent = "Descargando la actualización…";
  aviso.textContent = "Descargando la actualización… la app se reiniciará sola."; aviso.classList.remove("oculto");
  updEnCurso = true; const r = await window.ctv.applyUpdate(); updEnCurso = false;
  if (!r.ok) {
    actualizando = false;
    $("#txt-upd").textContent = r.motivo || "No se pudo actualizar."; $("#b-upd-ir").disabled = false;
    aviso.textContent = "No se pudo actualizar: " + (r.motivo || "error") + ". Clic para reintentar.";
  } else { aviso.textContent = "Actualización lista (" + r.corto + "). Reiniciando…"; $("#txt-upd").textContent = "Reiniciando…"; }
}
$("#aviso-upd").addEventListener("click", actualizarAhora);   // un clic en el aviso descarga e instala
$("#b-upd").addEventListener("click", async () => { if (ocupado) return escribir("⚠ " + MOTIVO_BLOQUEO); $("#txt-upd").textContent = "Buscando…"; mostrarUpd(await window.ctv.checkUpdate()); });
$("#b-upd-ir").addEventListener("click", actualizarAhora);

// Antes de generar videos hay que tener la ultima version: si hay una nueva, se descarga e instala (la app se reinicia) y la generacion no arranca.
let forzandoUpd = false;
// Ventana del aviso de actualizacion: SIEMPRE se puede cerrar (boton, Esc o clic afuera). Muestra lo que va haciendo la app y, si tarda, deja seguir con la version actual.
let omitirUpd = false, tUpd = null, updEnCurso = false;      // updEnCurso: ya hay una descarga en marcha (aunque se haya cerrado el aviso, no se lanza otra)
function cerrarModalUpd() { const m = $("#modal-upd"); if (m) m.classList.add("oculto"); clearTimeout(tUpd); forzandoUpd = false; }
function modalUpd(titulo, texto, cerrable, conSeguir) {
  let m = $("#modal-upd");
  if (!m) {
    m = document.createElement("div"); m.id = "modal-upd"; m.className = "modal-upd";
    m.innerHTML = '<div class="modal-caja" role="dialog" aria-modal="true"><h2></h2><p></p><p class="chico" id="modal-upd-estado"></p><div class="barra"><button class="p fuerte" id="modal-upd-cerrar">Cerrar</button><button id="modal-upd-seguir" class="oculto">Continuar con la versión actual</button></div></div>';
    document.body.appendChild(m);
    $("#modal-upd-cerrar").addEventListener("click", cerrarModalUpd);
    $("#modal-upd-seguir").addEventListener("click", () => { omitirUpd = true; cerrarModalUpd(); escribir("Se continúa con la versión actual (sin actualizar). Pulsa de nuevo lo que querías hacer."); });
    m.addEventListener("click", (ev) => { if (ev.target === m) cerrarModalUpd(); });
    document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !m.classList.contains("oculto")) cerrarModalUpd(); });
  }
  $("h2", m).textContent = titulo; $("p", m).textContent = texto; $("#modal-upd-estado").textContent = "";
  $("#modal-upd-seguir").classList.toggle("oculto", !conSeguir); m.classList.remove("oculto"); $("#modal-upd-cerrar").focus();
}
async function exigirUltimaVersion() {
  if (omitirUpd) return true;
  if (forzandoUpd) return false;
  if (updEnCurso) { forzandoUpd = true; modalUpd("Ya se está actualizando", "La descarga sigue en marcha; la app se reiniciará sola al terminar. Puedes esperar, cerrar este aviso o continuar con la versión actual.", true, true); return false; }
  let i; try { i = await window.ctv.checkUpdate(); } catch { i = null; }
  if (!i || !i.ok) { escribir("⚠ No se pudo comprobar si tienes la última versión (" + ((i && i.motivo) || "sin respuesta") + "). Se continúa con la versión actual."); return true; }
  if (!i.hay) return true;
  forzandoUpd = true;
  modalUpd("Hay una versión nueva (" + i.corto + ")", "Para generar videos conviene tener la última versión. Se está descargando e instalando; la app se reiniciará sola (puede tardar un minuto). Cuando vuelva a abrir, pulsa «Generar» otra vez. Si prefieres no esperar, puedes cerrar este aviso.", true, false);
  clearTimeout(tUpd); tUpd = setTimeout(() => { if (forzandoUpd) { modalUpd("La actualización está tardando", "Está tardando más de lo normal (puede ser tu conexión o que OneDrive esté ocupado). Puedes seguir esperando, cerrar este aviso, o continuar con la versión actual para generar ahora.", true, true); } }, 90000);
  const r = await window.ctv.applyUpdate();
  if (!r || !r.ok) { forzandoUpd = false; clearTimeout(tUpd); modalUpd("No se pudo actualizar", ((r && r.motivo) || "Error desconocido") + ". Revisa tu conexión e inténtalo de nuevo, o continúa con la versión actual.", true, true); }
  return false;
}

// ---------------------------------------------------------------- inicio
pintarIconos();
(async function init() {
  ajustes = await window.ctv.getSettings();
  pintarAjustes();
  const v = await window.ctv.version();
  $("#v-app").textContent = "v" + v.app;
  $("#txt-version").textContent = "App v" + v.app + " · motor: " + v.motor + " · carpeta de trabajo: " + v.workspace;
  comprobarEntorno();
})();

// ---------------------------------------------------------------- prompt nuevo (los existentes no se editan)
const NOMBRE_LINEA = { dianchi: "Dianchi", diegao: "Diegao", "por-cortar": "Cortar y silencios" };
$$("[data-nuevo-prompt]").forEach((b) => b.addEventListener("click", () => {
  const l = b.dataset.nuevoPrompt;
  enviarClaude(l, "Quiero un PROMPT NUEVO para la línea " + NOMBRE_LINEA[l] + ". No modifiques ni sobrescribas ningún archivo de prompt existente (ni AJUSTES.md): crea uno nuevo, por ejemplo prompt/prompt-nuevo-" + new Date().toISOString().slice(0, 10) + ".md. "
    + "Antes léete el prompt actual solo como referencia y hazme las preguntas que necesites (público, tono, tipo de negocio, estilo) para que el nuevo prompt quede hecho a mi medida. "
    + "Al terminar dime cómo usarlo para generar con él.");
}));

// ---------------------------------------------------------------- compartir el enlace de descarga
const LINK_DESCARGA = "https://github.com/dirlant/creatuvideo/releases/latest";
$("#b-compartir").addEventListener("click", async () => {
  let ok = false;
  try { await navigator.clipboard.writeText(LINK_DESCARGA); ok = true; } catch {}
  if (!ok) { const ta = document.createElement("textarea"); ta.value = LINK_DESCARGA; document.body.appendChild(ta); ta.select(); try { ok = document.execCommand("copy"); } catch {} ta.remove(); }
  const b = $("#b-compartir"), t0 = "Compartir enlace de descarga";
  b.textContent = ok ? "✔ Enlace copiado" : "No se pudo copiar"; setTimeout(() => (b.textContent = t0), 2500);
  escribir((ok ? "✔ Enlace de descarga copiado: " : "Enlace de descarga: ") + LINK_DESCARGA);
});
