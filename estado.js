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

  // Las pausas cortas de rutina no se cuentan como arreglos ni bajan el porcentaje (estado/README.md)
  const RUTINA = /, 02:[0-2]\d$/;
  const deRutina = (estado, desde, hasta) =>
    estado === "mantemento" && hasta - desde < 2 * 3600000 && RUTINA.test(fecha(desde)[0]);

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

  // % del tiempo funcionando en los últimos «dias» (solo lo que cubre el historial; los arreglos cuentan como
  // no disponible y las pausas de rutina no)
  function disponible(ts, fin, dias) {
    const inicio = fin - dias * DIA;
    let total = 0;
    let bien = 0;
    for (const [estado, desde, hasta] of ts) {
      const d = Math.max(desde, inicio);
      if (hasta <= d) continue;
      total += hasta - d;
      if (estado === "funciona" || deRutina(estado, desde, hasta)) bien += hasta - d;
    }
    if (total < 3600000) return null; // menos de una hora de datos: sin porcentaje
    return { p: (100 * bien) / total, cubre: total / DIA };
  }

  // Redondeado hacia abajo: 99,97 no sale como 100
  const pct = (p) => (Math.floor(p * 10) / 10).toFixed(1).replace(".", ",").replace(",0", "") + " %";

  // Una barra por día de los últimos 90 (días del navegador): roja si hubo alguna caída, verde si
  // no (los arreglos no la cambian), apagada si aún no mirábamos. Tocando o pasando por una, abajo dice
  // su día, también si hubo arreglos
  function barras(ts, ahora) {
    const COMO = {
      funciona: ["sen caídas", "sin caídas"],
      caido: ["con caídas", "con caídas"],
      "sen-datos": ["aínda non mirabamos", "todavía no mirábamos"],
    };
    const fila = document.createElement("div");
    fila.className = "estado-dias";
    const detalle = document.createElement("p");
    detalle.className = "estado-dia";
    const hoxe = new Date(ahora);
    hoxe.setHours(0, 0, 0, 0);
    let conCaidas = 0;
    for (let i = 89; i >= 0; i--) {
      const ini = new Date(hoxe);
      ini.setDate(hoxe.getDate() - i);
      const fin = new Date(ini);
      fin.setDate(ini.getDate() + 1);
      const no = ts.filter(([, desde, hasta]) => desde < fin && hasta > ini);
      const tipo = !no.length ? "sen-datos" : no.some(([estado]) => estado === "caido") ? "caido" : "funciona";
      if (tipo === "caido") conCaidas++;
      const arranxos = no.some((x) => x[0] === "mantemento" && !deRutina(...x));
      const b = document.createElement("i");
      b.className = tipo;
      // El día al mediodía: la fecha sale en hora de Madrid
      const [dgl, des] = fecha(ini.getTime() + DIA / 2).map((f) => f.split(",")[0]);
      b.dataset.gl = `${i ? dgl : "Hoxe"}: ${COMO[tipo][0]}${arranxos ? ", con arranxos" : ""}`;
      b.dataset.es = `${i ? des : "Hoy"}: ${COMO[tipo][1]}${arranxos ? ", con arreglos" : ""}`;
      fila.append(b);
    }
    const resumo = conCaidas ? Array(2).fill(`Últimos 90 días: ${conCaidas} con caídas`)
      : ["Últimos 90 días: ningún con caídas", "Últimos 90 días: ninguno con caídas"];
    fila.setAttribute("role", "img");
    fila.setAttribute("aria-label", t(...resumo));
    detalle.textContent = t(...resumo);
    const ver = (e) => {
      const b = e.target.closest("i");
      if (b) detalle.textContent = t(b.dataset.gl, b.dataset.es);
    };
    fila.addEventListener("pointerover", ver);
    fila.addEventListener("pointerdown", ver);
    fila.addEventListener("pointerleave", () => { detalle.textContent = t(...resumo); });
    return [fila, detalle];
  }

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
      // Desde cuándo: del historial, si está al día y dice lo mismo. Funcionando, desde la última caída (o desde que
      // empezamos a mirar): los arreglos no lo reinician
      if (h && !viejo && h.estado === actual && actual === "funciona") {
        let caida = h.cambios.length - 1;
        while (caida >= 0 && h.cambios[caida].estado !== "caido") caida--;
        const [dgl, des] = duracion(ahora - h.cambios[caida + 1].desde);
        partes.push(linea(`${gl}, sen caídas desde hai ${dgl}`, `${es}, sin caídas desde hace ${des}`, "estado-funciona"));
      } else if (h && !viejo && h.estado === actual) {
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
          const dias = Math.round(d30.cubre);
          const horas = Math.round(d30.cubre * 24);
          const prazo = horas < 48 ? [`nas últimas ${horas} h`, `en las últimas ${horas} h`]
            : [`nos últimos ${dias} días`, `en los últimos ${dias} días`];
          let gl = `En marcha o ${pct(d30.p)} do tempo ${prazo[0]}`;
          let es = `En marcha el ${pct(d30.p)} del tiempo ${prazo[1]}`;
          if (d90 && d90.cubre > 30.5) {
            gl += ` (${pct(d90.p)} en ${Math.round(d90.cubre)} días)`;
            es += ` (${pct(d90.p)} en ${Math.round(d90.cubre)} días)`;
          }
          partes.push(linea(gl, es, "estado-uptime"));
        }
        // Los arreglos de los últimos 30 días, aparte (con uno en curso ya lo dice la primera línea)
        const arranxos = ts.filter((x) => x[0] === "mantemento" && x[2] > ahora - 30 * DIA && !deRutina(...x));
        if (arranxos.length && actual !== "mantemento") {
          const [, desde, hasta] = arranxos[arranxos.length - 1];
          const [fgl, fes] = fecha(desde);
          const [dgl, des] = duracion(hasta - desde);
          const n = arranxos.length;
          partes.push(n === 1
            ? linea(`Un arranxo nos últimos 30 días: o ${fgl}, ${dgl}`, `Un arreglo en los últimos 30 días: el ${fes}, ${des}`)
            : linea(`${n} arranxos nos últimos 30 días; o último, o ${fgl}, ${dgl}`,
              `${n} arreglos en los últimos 30 días; el último, el ${fes}, ${des}`));
        }
        if (completo) partes.push(...barras(ts, ahora));
      }
      if (completo) {
        // Con el historial viejo, el último tramo acaba en la última comprobación: nada «en curso» inventado
        const fin = viejo ? h.comprobado : ahora;
        const ts = tramos(h, fin);
        // Las caídas y los arreglos, en listas separadas (los 10 últimos de cada)
        const lista = (cual, tipo) => {
          const ul = document.createElement("ul");
          ul.className = "estado-caidas";
          const sel = ts.filter((x) => x[0] === cual && !deRutina(...x)).reverse().slice(0, 10);
          for (const [estado, desde, hasta] of sel) {
            const [fgl, fes] = fecha(desde);
            const enCurso = !viejo && hasta === fin && actual === estado;
            const [dgl, des] = duracion(hasta - desde);
            const li = document.createElement("li");
            li.append(linea(
              `${fgl}: ${tipo[0]}, ${enCurso ? "aínda segue" : dgl}`,
              `${fes}: ${tipo[1]}, ${enCurso ? "todavía sigue" : des}`,
            ));
            ul.append(li);
          }
          return sel.length ? ul : null;
        };
        const caidas = lista("caido", ["sen resposta", "sin respuesta"]);
        if (caidas) {
          partes.push(linea("Cando caeu Pacopar", "Cuándo se cayó Pacopar", "estado-titulo"), caidas);
        } else {
          partes.push(linea("Non houbo caídas desde que empezamos a mirar", "No ha habido caídas desde que empezamos a mirar", "estado-titulo"));
        }
        const arranxos = lista("mantemento", ["en pausa por mantemento", "en pausa por mantenimiento"]);
        if (arranxos) partes.push(linea("Arranxos", "Arreglos", "estado-titulo"), arranxos);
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
