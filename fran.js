(() => {
  const panel = document.querySelector("[data-frases]");
  const { t, alCambiar } = window.pacoparLingua;
  const frases = FRASES.map(par => {
    const frase = document.createElement("div");
    frase.setAttribute("aria-hidden", "true");
    const linea = document.createElement("span");
    linea.textContent = t(...par);
    alCambiar(() => { linea.textContent = t(...par); });
    frase.append(linea);
    panel.append(frase);
    return frase;
  });

  if (frases.length === 0) {
    panel.closest("section").hidden = true;
    return;
  }

  let disponibles = [];
  let anterior;
  function mostrar() {
    if (disponibles.length === 0) {
      disponibles = frases.slice();
      for (let i = disponibles.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [disponibles[i], disponibles[j]] = [disponibles[j], disponibles[i]];
      }
      const ultimo = disponibles.length - 1;
      if (ultimo > 0 && disponibles[ultimo] === anterior) {
        const j = Math.floor(Math.random() * ultimo);
        [disponibles[ultimo], disponibles[j]] = [disponibles[j], disponibles[ultimo]];
      }
    }

    anterior?.setAttribute("aria-hidden", "true");
    anterior = disponibles.pop();
    anterior.setAttribute("aria-hidden", "false");
  }

  mostrar();
  if (frases.length > 1) window.setInterval(mostrar, 8000);
})();

(() => {
  const button = document.querySelector('#abrir-xogo');
  if (!button) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const dibujo = '<svg viewBox="0 0 90 116" aria-hidden="true">' +
    '<g stroke="#0C3654" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">' +
    '<path class="fran-piernas" d="M37 87L32 105H24M51 87L57 105H65" fill="none" stroke-width="7"/>' +
    '<path d="M34 53Q22 57 20 78L13 85M53 54Q69 61 74 47L77 36" fill="none" stroke="#0C3654" stroke-width="9"/>' +
    '<path d="M34 53Q22 57 20 78L13 85M53 54Q69 61 74 47L77 36" fill="none" stroke="#55EAC3" stroke-width="4"/>' +
    '<path d="M33 51L39 49L45 62L51 49L58 52L64 88Q46 96 27 88Z" fill="#FFAD20"/>' +
    '<path d="M31 74L61 74M30 82L62 82M45 62V91" fill="none" stroke="#E5EBEF" stroke-width="4"/>' +
    '<circle cx="45" cy="33" r="19" fill="#E1FFF1"/>' +
    '<path d="M23 27Q25 11 42 13Q59 11 65 26Z" fill="#55EAC3"/>' +
    '<path d="M38 33h.1M51 33h.1M39 41q6 6 12 0" fill="none" stroke-width="3"/>' +
    '<g class="fran-cables"><path d="M32 52C13 53 27 91 12 93M57 53C77 57 60 79 74 91" fill="none"/>' +
    '<path d="M5 89h10v9H5zM72 88l8 3-3 9-8-3z" fill="#009688"/>' +
    '<path d="M7 92h5m62 1 4 2" stroke="#E1FFF1" stroke-width="1.5"/></g></g></svg>';

  function crear(clase) {
    const figura = document.createElement('div');
    figura.className = clase;
    figura.setAttribute('aria-hidden', 'true');
    figura.innerHTML = dibujo;
    return figura;
  }

  window.crearFran = crear;
  const figura = crear('fran-asoma');
  const aviso = document.querySelector('main');
  document.body.append(figura);
  figura.hidden = true;
  let timer;
  let animacion;
  let lado = 0;

  function ocultar() {
    figura.hidden = true;
    animacion?.cancel();
  }

  function programar() {
    clearTimeout(timer);
    ocultar();
    if (!reduce.matches) timer = setTimeout(asomar, 20000 + Math.random() * 20000);
  }

  function asomar() {
    if (button.getAttribute('aria-expanded') === 'true' || document.hidden) {
      programar();
      return;
    }
    const izquierda = lado++ % 2 === 0;
    figura.style.left = izquierda ? '0' : 'auto';
    figura.style.right = izquierda ? 'auto' : '0';
    figura.style.bottom = '0';
    figura.style.top = 'auto';
    figura.hidden = false;
    const rect = aviso.getBoundingClientRect();
    const figuraRect = figura.getBoundingClientRect();
    const margen = izquierda ? rect.left : innerWidth - rect.right;
    if (margen < figuraRect.width) {
      // En pantallas estrechas queda junto al dibujo, por encima de los avisos.
      const limite = aviso.querySelector('[aria-labelledby="fran"]').getBoundingClientRect().top;
      if (limite < figuraRect.height + 8) {
        programar();
        return;
      }
      figura.style.top = Math.min(innerHeight - figuraRect.height,
        limite - figuraRect.height - 8) + 'px';
      figura.style.bottom = 'auto';
    }
    const fuera = 'translateX(' + (izquierda ? '-105%' : '105%') + ')';
    const dentro = izquierda ? 'scaleX(-1)' : 'scaleX(1)';
    animacion = figura.animate([
      { transform: fuera + ' ' + dentro },
      { transform: dentro, offset: .19 },
      { transform: dentro + ' rotate(-6deg)', offset: .44 },
      { transform: dentro, offset: .79 },
      { transform: fuera + ' ' + dentro }
    ], { duration: 3800, easing: 'ease-in-out', fill: 'both' });
    animacion.onfinish = ocultar;
    timer = setTimeout(asomar, 20000 + Math.random() * 20000);
  }

  new MutationObserver(ocultar).observe(button, { attributes: true, attributeFilter: ['aria-expanded'] });
  reduce.addEventListener('change', programar);
  window.addEventListener('resize', ocultar);
  window.addEventListener('scroll', ocultar, { passive: true });
  programar();
})();
