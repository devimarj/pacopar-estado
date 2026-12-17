(() => {
  const reducir = matchMedia('(prefers-reduced-motion: reduce)');
  const parametro = new URLSearchParams(location.search).get('hora');
  const forzada = parametro?.trim() ? Number(parametro) : NaN;

  function actualizarCeo() {
    const agora = new Date();
    const hora = forzada >= 0 && forzada < 24 ? forzada : agora.getHours() + agora.getMinutes() / 60;
    const fase = hora < 6.5 || hora >= 21.5 ? 'noite'
      : hora < 7.5 ? 'amencer' : hora >= 20 ? 'solpor' : 'dia';
    if (document.body.dataset.ceo === fase) return;
    document.body.dataset.ceo = fase;
    document.dispatchEvent(new Event('pacopar-ceo'));
  }
  actualizarCeo();
  setInterval(actualizarCeo, 15000);
  document.addEventListener('visibilitychange', actualizarCeo);

  const estrela = document.querySelector('#estrela-logo');
  let toques = [];
  let salto;

  function correrFran() {
    if (reducir.matches || document.querySelector('#fran-fuxida')) return;
    const capa = document.createElement('div');
    capa.id = 'fran-fuxida';
    const fran = window.crearFran('fran-fuxida');
    capa.append(fran);
    document.body.append(capa);
    const alto = fran.getBoundingClientRect().height;
    // Cruza por el margen inferior o dentro del dibujo si el aviso llega al borde.
    const fondo = document.querySelector('aside').getBoundingClientRect().bottom;
    const logo = document.querySelector('.taller').getBoundingClientRect();
    fran.style.top = (innerHeight - fondo >= alto ? innerHeight - alto : Math.max(0, logo.top)) + 'px';
    const carreira = fran.animate([
      { transform: 'translateX(-105%) translateY(3px)' },
      { transform: 'translateX(100vw) translateY(0)' }
    ], { duration: 1700, fill: 'both' });
    const eventos = new AbortController();
    carreira.onfinish = () => {
      capa.remove();
      eventos.abort();
    };
    reducir.addEventListener('change', () => capa.remove(), { once: true, signal: eventos.signal });
  }

  estrela.addEventListener('click', () => {
    if (!reducir.matches) {
      cancelAnimationFrame(salto);
      const figuras = document.querySelectorAll('.logos [id$="-estrella"]');
      const inicioSalto = performance.now();

      function saltar(agora) {
        const avance = Math.min(1, (agora - inicioSalto) / 590);
        if (avance >= 1 || reducir.matches) {
          figuras.forEach(figura => figura.removeAttribute('transform'));
          return;
        }
        const altura = Math.sin(Math.PI * avance) * -42;
        figuras.forEach(figura => figura.setAttribute('transform', `translate(0 ${altura}) rotate(${avance * 360} 500 43)`));
        salto = requestAnimationFrame(saltar);
      }

      salto = requestAnimationFrame(saltar);
    }
    const agora = performance.now();
    toques = toques.filter(tempo => agora - tempo <= 3000);
    toques.push(agora);
    if (toques.length === 5) {
      toques = [];
      correrFran();
    }
  });

  const { t, alCambiar } = window.pacoparLingua;
  const abrir = document.querySelector('#abrir-rj45');
  const pechar = document.querySelector('#pechar-rj45');
  const panel = document.querySelector('#rj45');
  const xogo = document.querySelector('#xogo');
  const crimpadora = panel.querySelector('.rj45-ferramenta');
  const crimpar = document.querySelector('#crimpar');
  const axuda = document.querySelector('#axuda-rj45');
  const chuleta = document.querySelector('#orde-rj45');
  const resultado = document.querySelector('#resultado-rj45');
  const tempo = document.querySelector('#tempo-rj45');
  const marca = document.querySelector('#mellor-rj45');
  const lista = panel.querySelector('.rj45-fios');
  const clave = 'pacopar-rj45-record-ms';
  const fios = [
    ['Branco-laranxa', 'Blanco-naranja', '#ff8b38', true],
    ['Laranxa', 'Naranja', '#ff8b38'],
    ['Branco-verde', 'Blanco-verde', '#349d68', true],
    ['Azul', 'Azul', '#348cdb'],
    ['Branco-azul', 'Blanco-azul', '#348cdb', true],
    ['Verde', 'Verde', '#349d68'],
    ['Branco-marrón', 'Blanco-marrón', '#a16b4b', true],
    ['Marrón', 'Marrón', '#a16b4b']
  ];
  let orde = [];
  let seleccionado = -1;
  let destino;
  let arrastre;
  let inicio;
  let reloxo;
  let remate;
  let voo;
  let conectado;
  let acertos = null;
  let mellor;
  try {
    const gardado = Number(localStorage.getItem(clave));
    if (Number.isFinite(gardado) && gardado > 0) mellor = gardado;
  } catch { /* La partida funciona con el almacenamiento bloqueado. */ }

  const formato = new Intl.NumberFormat('gl', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const segundos = ms => formato.format(ms / 1000) + ' s';
  const botoes = fios.map((_, i) => {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'rj45-fio';
    boton.innerHTML = '<i aria-hidden="true"></i><span aria-hidden="true">' + (i + 1) + '</span>';
    boton.addEventListener('click', evento => {
      if (evento.detail === 0) escoller(i);
    });
    boton.addEventListener('keydown', evento => {
      const paso = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[evento.key];
      if (!paso) return;
      evento.preventDefault();
      botoes[(i + paso + fios.length) % fios.length].focus({ preventScroll: true });
    });
    lista.append(boton);
    return boton;
  });

  function pintar() {
    botoes.forEach((boton, i) => {
      const [gl, es, cor, raia] = fios[orde[i]];
      const fondo = raia ? 'linear-gradient(90deg, #fff 34%, ' + cor + ' 34% 66%, #fff 66%)' : cor;
      boton.style.setProperty('--fio', fondo);
      boton.dataset.fio = orde[i];
      boton.setAttribute('aria-label', (i + 1) + '. ' + t(gl, es));
      boton.setAttribute('aria-pressed', seleccionado === i);
      boton.disabled = conectado;
    });
  }

  function escoller(i) {
    if (seleccionado >= 0 && seleccionado !== i) {
      trocar(seleccionado, i);
      return;
    }
    seleccionado = seleccionado === i ? -1 : i;
    pintar();
  }

  function trocar(a, b) {
    [orde[a], orde[b]] = [orde[b], orde[a]];
    seleccionado = -1;
    acertos = null;
    pintarResultado();
    pintar();
  }

  function baixoPunteiro(evento) {
    const boton = document.elementFromPoint(evento.clientX, evento.clientY)?.closest('.rj45-fio');
    return botoes.indexOf(boton);
  }

  lista.addEventListener('pointerdown', evento => {
    const i = botoes.indexOf(evento.target.closest('.rj45-fio'));
    if (evento.button !== 0 || i < 0 || conectado || arrastre) return;
    arrastre = { i, x: evento.clientX, y: evento.clientY, id: evento.pointerId, moveu: false };
    botoes[i].setPointerCapture(evento.pointerId);
  });

  function marcarDestino(i) {
    destino?.removeAttribute('data-destino');
    destino = botoes[i];
    destino?.setAttribute('data-destino', '');
  }

  window.addEventListener('pointermove', evento => {
    if (arrastre?.id !== evento.pointerId) return;
    arrastre.moveu ||= Math.hypot(evento.clientX - arrastre.x, evento.clientY - arrastre.y) > 7;
    if (arrastre.moveu) marcarDestino(baixoPunteiro(evento));
  });

  window.addEventListener('pointerup', evento => {
    if (arrastre?.id !== evento.pointerId) return;
    const i = baixoPunteiro(evento);
    if (arrastre.moveu) {
      if (i >= 0 && i !== arrastre.i) trocar(arrastre.i, i);
    } else if (i === arrastre.i) {
      escoller(i);
    }
    arrastre = null;
    marcarDestino(-1);
  });

  window.addEventListener('pointercancel', evento => {
    if (arrastre?.id !== evento.pointerId) return;
    arrastre = null;
    marcarDestino(-1);
  });

  function mostrarAxuda(visible) {
    axuda.setAttribute('aria-expanded', visible);
    chuleta.hidden = !visible;
    axuda.textContent = visible ? t('Gardar a chuleta', 'Guardar la chuleta')
      : t('Ver a chuleta', 'Ver la chuleta');
  }

  function pintarResultado() {
    resultado.textContent = conectado ? t('Xa tira!', '¡Ya va!')
      : acertos === null ? ''
      : t(`${acertos} de 8 fíos no seu sitio.`, `${acertos} de 8 hilos en su sitio.`);
    crimpar.textContent = conectado ? t('Outra vez', 'Otra vez') : 'Crimpar';
  }

  alCambiar(() => {
    mostrarAxuda(!chuleta.hidden);
    if (orde.length) pintar();
    pintarResultado();
  });

  function parar() {
    clearInterval(reloxo);
    clearTimeout(remate);
    voo?.remove();
    crimpadora.getAnimations({ subtree: true }).forEach(animacion => animacion.cancel());
  }

  function comezar() {
    parar();
    do {
      orde = fios.map((_, i) => i);
      for (let i = orde.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [orde[i], orde[j]] = [orde[j], orde[i]];
      }
    } while (orde.every((fio, i) => fio === i));
    seleccionado = -1;
    arrastre = null;
    marcarDestino(-1);
    conectado = false;
    crimpadora.classList.remove('crimpada', 'faísca', 'soltou');
    acertos = null;
    pintarResultado();
    pintar();
    marca.textContent = mellor ? segundos(mellor) : '—';
    inicio = performance.now();
    tempo.textContent = segundos(0);
    reloxo = setInterval(() => { tempo.textContent = segundos(performance.now() - inicio); }, 100);
    botoes[0].focus({ preventScroll: true });
  }

  function saír() {
    parar();
    panel.hidden = true;
    abrir.setAttribute('aria-expanded', 'false');
    if (xogo.hidden) document.body.classList.remove('en-xogo');
    abrir.focus({ preventScroll: true });
  }

  function voar() {
    crimpadora.classList.add('soltou');
    const rect = crimpadora.getBoundingClientRect();
    voo = document.createElement('div');
    voo.className = 'rj45-voo';
    voo.setAttribute('aria-hidden', 'true');
    voo.innerHTML = '<svg viewBox="-32 -20 60 47"><use href="#objeto-2"/></svg>';
    const obxecto = voo.firstElementChild;
    obxecto.style.left = rect.left + rect.width * .42 - 27 + 'px';
    obxecto.style.top = rect.top + rect.height * .5 - 16 + 'px';
    const capa = voo;
    document.body.append(capa);
    const animacion = obxecto.animate([
      { transform: 'translate(0, 0) rotate(0)' },
      { transform: 'translate(14vw, -17vh) rotate(-35deg)', offset: .4 },
      { transform: 'translate(70vw, -55vh) rotate(145deg)' }
    ], { duration: 880, easing: 'ease-in', fill: 'both' });
    animacion.onfinish = () => capa.remove();
  }

  abrir.addEventListener('click', () => {
    if (!xogo.hidden) document.querySelector('#pechar-xogo').click();
    panel.hidden = false;
    abrir.setAttribute('aria-expanded', 'true');
    document.body.classList.add('en-xogo');
    mostrarAxuda(false);
    comezar();
  });
  document.querySelector('#abrir-xogo').addEventListener('click', () => {
    if (!panel.hidden) saír();
  }, { capture: true });
  pechar.addEventListener('click', saír);
  axuda.addEventListener('click', () => mostrarAxuda(chuleta.hidden));
  document.addEventListener('keydown', evento => {
    if (!panel.hidden && evento.key === 'Escape') {
      evento.preventDefault();
      saír();
    }
  });

  crimpar.addEventListener('click', () => {
    if (conectado) {
      comezar();
      return;
    }
    const ben = orde.filter((fio, i) => fio === i).length;
    if (ben !== fios.length) {
      acertos = ben;
      pintarResultado();
      crimpadora.classList.remove('faísca');
      void crimpadora.offsetWidth;
      crimpadora.classList.add('faísca');
      return;
    }
    conectado = true;
    seleccionado = -1;
    pintar();
    clearInterval(reloxo);
    const duracion = Math.max(1, Math.round(performance.now() - inicio));
    tempo.textContent = segundos(duracion);
    if (!mellor || duracion < mellor) {
      mellor = duracion;
      marca.textContent = segundos(mellor);
      try { localStorage.setItem(clave, String(mellor)); } catch { /* Récord de esta visita. */ }
    }
    pintarResultado();
    crimpadora.classList.add('crimpada');
    if (!reducir.matches) {
      crimpadora.querySelector('.rj45-maxila').animate([
        { transform: 'rotate(12deg)' }, { transform: 'rotate(-6deg)' }
      ], { duration: 230, easing: 'ease-in' });
      remate = setTimeout(voar, 230);
    }
  });
})();
