// El estado de Pacopar en la página (estado/README.md): rellena <section data-estado> con lo que dice
// el historial (datos/historial.json, el de comprobar.py) y una comprobación en directo de status.php.
//   data-historial  URL del historial (raw.githubusercontent.com: Pages no se reconstruye con los commits del workflow)
//   data-directo    URL de status.php («https://pacopar.es/status.php», o «/status.php» en pacopar.es)
//   data-modo       «resumo» (2-3 líneas: la página de espera) o «completo» (estado.pacopar.es: con las caídas)
//   data-volver     si está: cuando Pacopar vuelve a funcionar, recarga la página (la de espera de Caddy)
//   data-nota       URL de nota.txt: una línea «galego | castellano» que sale arriba (vacía o sin fichero: nada)
// Marca <body data-pacopar="funciona|mantemento|caido">: la página esconde o enseña cosas según el estado.
// La lengua viene de lingua.js.
(() => {
  "use strict";
  const caja = document.querySelector("[data-estado]");
  if (!caja) return;
  const { t, alCambiar } = window.pacoparLingua;
  const historialUrl = caja.dataset.historial;
  const directoUrl = caja.dataset.directo;
  const notaUrl = caja.dataset.nota;
  const completo = caja.dataset.modo === "completo";
  const volver = "volver" in caja.dataset;
  const DIA = 86400000;
  const VIEJO = 2 * DIA; // sin latido en dos días, el historial no está al día: sin porcentajes
  const ESTADOS = ["funciona", "mantemento", "caido"];
  const RECARGA = "pacopar-espera-recarga"; // sessionStorage: cuándo se recargó por última vez

  const TEXTOS = {
    funciona: ["Pacopar funciona", "Pacopar funciona"],
    mantemento: ["Estamos facendo uns arranxos", "Estamos haciendo unos arreglos"],
    caido: ["Pacopar non responde", "Pacopar no responde"],
  };

  // Fechas a mano: no todos los navegadores traen el gallego en Intl (Chromium sin él da «Dec 14, 10:06 PM»)
  const fecha = (() => {
    const MESES_GL = ["xan", "feb", "mar", "abr", "mai", "xuñ", "xul", "ago", "set", "out", "nov", "dec"];
    const MESES_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
    const partes = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Madrid", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
    return (t) => {
      const p = Object.fromEntries(partes.formatToParts(t).map(({ type, value }) => [type, value]));
      const mes = Number(p.month) - 1;
      return [`${p.day} ${MESES_GL[mes]}, ${p.hour}:${p.minute}`, `${p.day} ${MESES_ES[mes]}, ${p.hour}:${p.minute}`];
    };
  })();

  function duracion(ms) {
    const min = Math.max(1, Math.round(ms / 60000));
    if (min < 60) return [`${min} min`, `${min} min`];
    const h = Math.round(min / 60);
    if (h < 48) return [`${h} h`, `${h} h`];
    const d = Math.round(h / 24);
    return [`${d} días`, `${d} días`];
  }

  function linea(gl, es, clase) {
    const p = document.createElement("p");
    if (clase) p.className = clase;
    p.textContent = t(gl, es);
    return p;
  }

  // fetch con plazo, también para leer el cuerpo (leer(r)): nada se queda esperando (GitHub lento no debe frenar la
  // vuelta a Pacopar)
  async function traer(url, ms, leer) {
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), ms);
    try {
      const r = await fetch(url, { cache: "no-store", signal: corte.signal, headers: { Accept: "application/json, text/plain" } });
      return await leer(r);
    } finally {
      clearTimeout(reloj);
    }
  }

  // Igual que comprobar.py: funciona / mantemento / caido; «sen-conexion» si ni siquiera hubo respuesta
  // (desde este navegador: puede ser su red, no Pacopar)
  async function directo() {
    if (!directoUrl) return null;
    let r, d;
    try {
      // Sin respuesta, «sen-conexion»; con respuesta y un cuerpo que no es JSON (o no llega), d = null
      [r, d] = await traer(directoUrl, 10000, async (r) => [r, r.status === 200 ? await r.json().catch(() => null) : null]);
    } catch {
      return "sen-conexion";
    }
    if (r.status === 503 && r.headers.get("X-Nextcloud-Maintenance-Mode") === "1") return "mantemento";
    // Los tres campos, con su tipo: un JSON a medias no es «funciona»
    if (!d || !["installed", "maintenance", "needsDbUpgrade"].every((c) => typeof d[c] === "boolean")) return "caido";
    if (!d.installed) return "caido";
    if (d.maintenance || d.needsDbUpgrade) return "mantemento";
    return "funciona";
  }

  // La nota: la primera línea que no sea un comentario (#), «galego | castellano» o solo una
  async function nota() {
    if (!notaUrl) return null;
    try {
      const texto = await traer(notaUrl, 8000, (r) => (r.ok ? r.text() : null));
      if (texto === null) return null;
      const l = texto.split("\n").map((x) => x.trim()).find((x) => x && !x.startsWith("#"));
      if (!l) return null;
      const [gl, es] = l.split("|").map((x) => x.trim());
      return [gl.slice(0, 300), (es || gl).slice(0, 300)];
    } catch {
      return null;
    }
  }

  // El historial, solo si tiene la forma esperada: estados conocidos, fechas válidas y en orden
  async function historial() {
    if (!historialUrl) return null;
    try {
      const h = await traer(historialUrl, 8000, (r) => (r.ok ? r.json() : null));
      if (!h || !Array.isArray(h.cambios) || !h.cambios.length) return null;
      const comprobado = Date.parse(h.comprobado);
      if (!Number.isFinite(comprobado)) return null;
      let antes = -Infinity;
      const cambios = [];
      for (const c of h.cambios) {
        const t = Date.parse(c && c.desde);
        if (!ESTADOS.includes(c && c.estado) || !Number.isFinite(t) || t < antes || t > comprobado) return null;
        cambios.push({ estado: c.estado, desde: t });
        antes = t;
      }
      return { estado: cambios[cambios.length - 1].estado, desde: antes, comprobado, cambios };
    } catch {
      return null;
    }
  }

  // Tramos [estado, desde, hasta]; el último llega hasta «fin» (ahora, o la última comprobación si es vieja)
  function tramos(h, fin) {
    return h.cambios.map((c, i) => [c.estado, c.desde, i + 1 < h.cambios.length ? h.cambios[i + 1].desde : fin]);
  }

  // % del tiempo funcionando en los últimos «dias» (solo lo que cubre el historial; el mantenimiento cuenta como
  // no disponible)
  function disponible(ts, fin, dias) {
    const inicio = fin - dias * DIA;
    let total = 0;
    let bien = 0;
    for (const [estado, desde, hasta] of ts) {
      const d = Math.max(desde, inicio);
      if (hasta <= d) continue;
      total += hasta - d;
      if (estado === "funciona") bien += hasta - d;
    }
    if (total < 3600000) return null; // menos de una hora de datos: sin porcentaje
    return { p: (100 * bien) / total, cubre: total / DIA };
  }

  // Redondeado hacia abajo: 99,97 no sale como 100
  const pct = (p) => (Math.floor(p * 10) / 10).toFixed(1).replace(".", ",").replace(",0", "") + " %";

  // La página de espera de Caddy vuelve sola a Pacopar, pero como mucho una vez por minuto (aunque se recargue
  // otra página): si la página que falla sigue fallando con status.php bien, no se queda recargando sin parar
  function recargar() {
    let ultima = 0;
    try {
      ultima = Number(sessionStorage.getItem(RECARGA)) || 0;
    } catch {}
    if (Date.now() - ultima < 60000) return false;
    try {
      sessionStorage.setItem(RECARGA, String(Date.now()));
    } catch {
      return false; // sin poder apuntarlo, no se recarga sola (podría no parar): queda el enlace
    }
    location.reload();
    return true;
  }

  function pintar(h, enDirecto, n) {
    const ahora = Date.now();
    const viejo = h && ahora - h.comprobado > VIEJO;
    // En directo manda, salvo que este navegador no llegue y el historial (al día) diga que funciona
    let actual = enDirecto === "sen-conexion" ? null : enDirecto;
    const dudoso = enDirecto === "sen-conexion" && h && !viejo && h.estado === "funciona";
    // El historial viejo no dice cómo está ahora (solo la línea de «sin datos nuevos», más abajo)
    if (!actual && h && !dudoso && !viejo) actual = h.estado;
    const partes = [];
    if (n) partes.push(linea(n[0], n[1], "estado-nota"));
    if (dudoso) {
      partes.push(linea("A última vez que miramos, Pacopar funcionaba",
        "La última vez que miramos, Pacopar funcionaba", "estado-funciona"));
      partes.push(linea("Desde aquí non damos conectado. Igual é cousa da túa rede.",
        "Desde aquí no conseguimos conectar. Igual es cosa de tu red.", "estado-aviso"));
    } else if (enDirecto === "sen-conexion" && !actual) {
      partes.push(linea("Desde aquí non damos conectado con Pacopar", "Desde aquí no conseguimos conectar con Pacopar",
        "estado-aviso"));
    } else if (actual) {
      const [gl, es] = TEXTOS[actual];
      // Desde cuándo: del historial, si está al día y dice lo mismo
      if (h && !viejo && h.estado === actual) {
        const [dgl, des] = duracion(ahora - h.desde);
        partes.push(linea(`${gl} desde hai ${dgl}`, `${es} desde hace ${des}`, `estado-${actual}`));
      } else {
        partes.push(linea(gl, es, `estado-${actual}`));
      }
    }
    if (h) {
      if (viejo) {
        const [fgl, fes] = fecha(h.comprobado);
        partes.push(linea(`Levamos tempo sen datos novos. Miramos por última vez o ${fgl}.`,
          `Llevamos tiempo sin datos nuevos. Miramos por última vez el ${fes}.`, "estado-aviso"));
      } else {
        const ts = tramos(h, ahora);
        const d30 = disponible(ts, ahora, 30);
        const d90 = completo ? disponible(ts, ahora, 90) : null;
        if (d30) {
          const dias = Math.max(1, Math.round(d30.cubre));
          const prazo = dias === 1 ? ["no último día", "en el último día"]
            : [`nos últimos ${dias} días`, `en los últimos ${dias} días`];
          let gl = `En marcha o ${pct(d30.p)} do tempo ${prazo[0]}`;
          let es = `En marcha el ${pct(d30.p)} del tiempo ${prazo[1]}`;
          if (d90 && d90.cubre > 30.5) {
            gl += ` (${pct(d90.p)} en ${Math.round(d90.cubre)} días)`;
            es += ` (${pct(d90.p)} en ${Math.round(d90.cubre)} días)`;
          }
          partes.push(linea(gl, es, "estado-uptime"));
        }
      }
      if (completo) {
        // Con el historial viejo, el último tramo acaba en la última comprobación: nada «en curso» inventado
        const fin = viejo ? h.comprobado : ahora;
        const caidas = tramos(h, fin).filter(([estado]) => estado !== "funciona").reverse().slice(0, 10);
        const lista = document.createElement("ul");
        lista.className = "estado-caidas";
        for (const [estado, desde, hasta] of caidas) {
          const [fgl, fes] = fecha(desde);
          const enCurso = !viejo && hasta === fin && actual === estado;
          const [dgl, des] = duracion(hasta - desde);
          const tipo = estado === "mantemento" ? ["en pausa por mantemento", "en pausa por mantenimiento"] : ["sen resposta", "sin respuesta"];
          const li = document.createElement("li");
          li.append(linea(
            `${fgl}: ${tipo[0]}, ${enCurso ? "aínda segue" : dgl}`,
            `${fes}: ${tipo[1]}, ${enCurso ? "todavía sigue" : des}`,
          ));
          lista.append(li);
        }
        if (caidas.length) {
          partes.push(linea("Cando parou Pacopar", "Cuándo paró Pacopar", "estado-titulo"), lista);
        } else {
          partes.push(linea("Non houbo paróns desde que empezamos a mirar", "No ha habido parones desde que empezamos a mirar", "estado-titulo"));
        }
      }
    }
    if (actual) document.body.dataset.pacopar = actual;
    else delete document.body.dataset.pacopar;
    // En la de espera, «Entrar en Pacopar» lleva a la página que se quería abrir (si no se recargó sola)
    const entrar = document.querySelector(".ir-pacopar");
    if (volver && entrar) entrar.href = location.href;
    const titulo = document.getElementById("taller-titulo");
    // Parado: si se sabe; sin saberlo, en la de espera sí (Caddy la saca porque Nextcloud falla) y en estado no
    const parado = actual ? actual !== "funciona" : !completo;
    if (titulo) titulo.textContent = parado ? t("Pacopar · Un intre", "Pacopar · En pausa") : "Pacopar";
    caja.replaceChildren(...partes);
    caja.hidden = partes.length === 0;
  }

  // Una ronda: primero el directo (si Pacopar ha vuelto, a la página de espera de Caddy le basta con eso)
  let datos;
  alCambiar(() => { if (datos) pintar(...datos); });

  async function ronda() {
    const enDirecto = await directo();
    if (volver && enDirecto === "funciona" && recargar()) return;
    const [h, n] = await Promise.all([historial(), nota()]);
    datos = [h, enDirecto, n];
    pintar(...datos);
  }

  // Al cargar y luego cada minuto (cada 30 s en la de espera), sin rondas solapadas y solo con la pestaña visible
  let reloj = null;
  let enMarcha = false;
  async function siguiente() {
    clearTimeout(reloj);
    reloj = null;
    if (enMarcha || document.hidden) return;
    enMarcha = true;
    try {
      await ronda();
    } finally {
      enMarcha = false;
      if (!document.hidden) reloj = setTimeout(siguiente, volver ? 30000 : 60000);
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearTimeout(reloj);
      reloj = null;
    } else if (!enMarcha && reloj === null) {
      siguiente();
    }
  });
  siguiente();
})();
