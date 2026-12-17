(() => {
  const escena = document.querySelector("[data-taller]");
  const defs = escena.querySelector(".logos");
  const logos = [...escena.querySelectorAll(".logo")];
  const mantemento = escena.querySelector(".mantemento");
  const reducir = matchMedia("(prefers-reduced-motion: reduce)");
  const casa = "marea";
  const versiones = ["cal", "eclipse", "aurora", "chicle", "marea", "verbena"];
  const letras = ["p-inicial", "a-izquierda", "c", "o", "p", "a-derecha", "r"];
  const perfiles = {
    cal: ["#FFFFFF", "#16384E", "#FFFFFF"],
    eclipse: ["#FFF1CA", "#25153E", "#FF612F"],
    aurora: ["url(#aurora-espectro)", "#140C42", "#8F72E8"],
    chicle: ["#FF85A6", "#981544", "#FFEFCC"],
    marea: ["#E1FFF1", "#0C3654", "#55EAC3"],
    verbena: ["#FF674A", "#301338", "#FFC24C"],
  };

  defs.innerHTML = LOGOS_V3 + '<g id="logo-mezcla"></g>';
  const mezcla = defs.querySelector("#logo-mezcla");
  let activa = logos[0];
  let anterior = casa;
  let bolsa = [];
  let cambios = 0;
  let temporizadores = [];

  function barajar(elementos) {
    const copia = [...elementos];
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }

  function formarMezcla() {
    const fuentes = barajar(versiones);
    const repetida = fuentes[0];
    fuentes.splice(2 + Math.floor(Math.random() * 5), 0, repetida);
    mezcla.innerHTML = letras.map((letra, i) => {
      const fuente = fuentes[i];
      const [relleno, borde, acento] = perfiles[fuente];
      const id = fuente + "-" + letra;
      // Verbena usa los mismos trazados con la altura comprimida al 84 %.
      const escala = fuente === "verbena" ? "scale(1 1.190476)" : "";
      return `<g transform="${escala}" fill-rule="evenodd" stroke-linejoin="round" data-fuente="${fuente}">
        <use href="#${id}" fill="${acento}" stroke="${acento}" stroke-width="24" paint-order="stroke"/>
        <use href="#${id}" fill="${relleno}" stroke="${borde}" stroke-width="12" paint-order="stroke"/>
      </g>`;
    }).join("") + `<use href="#${fuentes[3]}-estrella" fill="${perfiles[fuentes[3]][2]}"
      transform="${fuentes[3] === "verbena" ? "scale(1 1.190476)" : ""}"/>`;
  }

  function mostrar(nombre) {
    if (activa.getAttribute("href") === "#logo-" + nombre) return;
    const siguiente = logos.find(logo => logo !== activa);
    siguiente.setAttribute("href", "#logo-" + nombre);
    activa.classList.remove("visible");
    siguiente.classList.add("visible");
    activa = siguiente;
  }

  function alternarMantemento(visible) {
    escena.classList.toggle("en-mantemento", visible);
    mantemento?.classList.toggle("visible", visible);
  }

  function programar() {
    if (mantemento) {
      temporizadores.push(setTimeout(() => alternarMantemento(true), 3950));
    }
    temporizadores.push(setTimeout(() => {
      temporizadores = [];
      alternarMantemento(false);
      if (++cambios % 4 === 0) {
        formarMezcla();
        mostrar("mezcla");
      } else {
        if (bolsa.length === 0) {
          bolsa = barajar(versiones);
          if (bolsa[0] === anterior) bolsa.push(bolsa.shift());
        }
        anterior = bolsa.shift();
        mostrar(anterior);
      }
      programar();
    }, 6000));
  }

  function reiniciar() {
    temporizadores.forEach(id => clearTimeout(id));
    temporizadores = [];
    alternarMantemento(false);
    mostrar(casa);
    anterior = casa;
    bolsa = barajar(versiones.filter(nombre => nombre !== casa));
    cambios = 0;
    if (!reducir.matches) programar();
  }

  escena.addEventListener("pacopar-completado", () => {
    const actual = activa.getAttribute("href");
    const opciones = versiones.filter(nombre => "#logo-" + nombre !== actual);
    anterior = opciones[Math.floor(Math.random() * opciones.length)];
    temporizadores.forEach(clearTimeout);
    temporizadores = [];
    bolsa = bolsa.filter(nombre => nombre !== anterior);
    alternarMantemento(false);
    mostrar(anterior);
    if (!reducir.matches) programar();
  });

  reducir.addEventListener("change", reiniciar);
  reiniciar();
})();

(() => {
  const objetos = document.querySelector('.objetos');
  if (!objetos) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const piezas = [
    '<rect x="-28" y="-14" width="56" height="28" rx="4" fill="#55EAC3"/><path d="M-9-13V13M9-13V13" fill="none"/><path d="M-21 0h6M-3 0h6M15 0h6" stroke-width="6"/><path d="M-21 0h6M-3 0h6M15 0h6" stroke="#E1FFF1" stroke-width="2"/>',
    '<rect x="-21" y="-29" width="42" height="58" rx="5" fill="#009688"/><rect x="-16" y="-24" width="32" height="46" rx="5" fill="#E1FFF1"/><circle cy="-6" r="13" fill="#55EAC3"/><circle cy="-6" r="3" fill="#E1FFF1"/><path d="M10 17L-3-3L4 2L15 14Z" fill="#009688"/><path d="M-12 26h12"/>',
    '<path d="M-7 1C-11 20-30 5-27 21" fill="none" stroke-width="8"/><path d="M-7 1C-11 20-30 5-27 21" fill="none" stroke="#009688"/><path d="M-15-16H11V5H-15Z" fill="#55EAC3"/><path d="M11-12H22V1H11Z" fill="#E1FFF1"/><path d="M14-7h6m-6 4h6M-7-15V-9H4V-15" fill="none" stroke-width="2"/>',
    '<rect x="-25" y="-25" width="50" height="50" rx="6" fill="#009688"/><circle r="19" fill="#E1FFF1"/><g class="aspas" fill="#55EAC3" stroke-width="2"><path id="aspa-objeto" d="M0 0Q-11-7-4-16Q7-19 6-10Q5-5 0 0Z"/><use href="#aspa-objeto" transform="rotate(90)"/><use href="#aspa-objeto" transform="rotate(180)"/><use href="#aspa-objeto" transform="rotate(270)"/><circle r="4" fill="#009688"/></g>',
    '<path d="M-3-3H3V22L5 29H-5L-3 22Z" fill="#E1FFF1"/><rect x="-10" y="-29" width="20" height="30" rx="8" fill="#55EAC3"/><path d="M-3-22V-8" stroke="#E1FFF1"/>'
  ];
  const defs = document.querySelector('.logos');
  defs.insertAdjacentHTML('beforeend', piezas.map((pieza, i) =>
    '<g id="objeto-' + i + '" stroke="#0C3654" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">' + pieza + '</g>').join(''));
  const flotantes = [...objetos.children];
  let animaciones = [];
  let timer;
  let vuelta = 0;

  function mostrar() {
    animaciones.forEach(animacion => animacion.cancel());
    animaciones = [];
    flotantes.forEach((soporte, i) => {
      const [entra, sale] = soporte.children;
      entra.setAttribute('href', '#objeto-' + ((vuelta + i * 2) % piezas.length));
      sale.removeAttribute('href');
      if (reduce.matches) return;
      if (vuelta) {
        sale.setAttribute('href', '#objeto-' + ((vuelta - 1 + i * 2) % piezas.length));
        animaciones.push(sale.animate([
          { opacity: 1, transform: 'rotate(8deg)' },
          { opacity: 0, transform: 'rotate(55deg) scale(.5)' }
        ], { duration: 400, fill: 'forwards' }));
      }
      animaciones.push(entra.animate([
        { opacity: vuelta ? 0 : 1, transform: 'translateY(0) rotate(-18deg)' },
        { opacity: 1, transform: 'translateY(-3px) rotate(-7deg)', offset: .14 },
        { opacity: 1, transform: 'translateY(13px) rotate(13deg)', offset: .58 },
        { opacity: 1, transform: 'translateY(0) rotate(8deg)' }
      ], { duration: 3400, fill: 'forwards', easing: 'ease-in-out' }));
    });
    if (!reduce.matches) timer = setTimeout(() => { vuelta++; mostrar(); }, 3400);
  }

  reduce.addEventListener('change', () => {
    clearTimeout(timer);
    mostrar();
  });
  mostrar();
})();
