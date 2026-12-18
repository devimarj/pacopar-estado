(() => {
  'use strict';

  const game = document.querySelector('#xogo');
  if (!game) return;

  const openButton = document.querySelector('#abrir-xogo');
  const closeButton = game.querySelector('#pechar-xogo');
  const endPanel = game.querySelector('#repetir-xogo');
  const retry = endPanel.querySelector('button');
  const message = game.querySelector('#mensaxe-xogo');
  const score = game.querySelector('#puntos-xogo');
  const record = game.querySelector('#record-xogo');
  const canvas = game.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const recordKey = 'pacopar-xogo-record';
  const navy = '#0C3654';
  const mint = '#55EAC3';
  const green = '#009688';
  const ice = '#E1FFF1';
  const floor = 161;
  // Trazado de marea-estrella de logos.js, en sus coordenadas originales.
  const star = new Path2D('M 500 -5.06 C 516 -5.06 514 16.56 526 19.38 C 535 21.26 556 17.5 557 29.72 C 558 41 537 43.82 534 54.16 C 531 63.56 544 79.54 533 86.12 C 524 91.76 510 74.84 500 74.84 C 490 74.84 476 91.76 467 86.12 C 456 79.54 469 63.56 466 54.16 C 463 43.82 442 41 443 29.72 C 444 17.5 465 21.26 474 19.38 C 486 16.56 484 -5.06 500 -5.06 Z');

  const palabra = game.querySelector('.xogo-palabra');
  const casillas = Array.from('PACOPAR', letra => {
    const casilla = document.createElement('span');
    casilla.textContent = letra;
    casilla.setAttribute('aria-hidden', 'true');
    palabra.append(casilla);
    return casilla;
  });
  const escena = document.querySelector('[data-taller="a"]');
  const letras = ['p-inicial', 'a-izquierda', 'c', 'o', 'p', 'a-derecha', 'r'].map(id => {
    const origen = document.getElementById('marea-' + id);
    const copia = origen.cloneNode();
    copia.removeAttribute('id');
    escena.append(copia);
    const { x, y, width: w, height: h } = copia.getBBox();
    copia.remove();
    return { forma: new Path2D(origen.getAttribute('d')), x: x + w / 2, y: y + h / 2,
      escala: 29 / Math.max(w, h) };
  });
  // El dibujo de Franpar (fran.js), pasado a trazos para pintarlo en la pista
  const franpar = Array.from(window.crearFran('').querySelectorAll('path, circle'), pieza => {
    const de = nome => pieza.closest('[' + nome + ']')?.getAttribute(nome);
    const forma = new Path2D(pieza.getAttribute('d') ?? undefined);
    if (pieza.localName === 'circle') {
      const [cx, cy, radio] = ['cx', 'cy', 'r'].map(nome => Number(pieza.getAttribute(nome)));
      forma.arc(cx, cy, radio, 0, Math.PI * 2);
    }
    const recheo = de('fill');
    return { forma, recheo: recheo === 'none' ? null : recheo, trazo: de('stroke'), grosor: Number(de('stroke-width')) };
  });

  const gear = [
    { type: 'sub', width: 37, height: 32 },
    { type: 'dj', width: 66, height: 39 },
    { type: 'mic', width: 25, height: 53 },
    { type: 'column', width: 29, height: 60 },
    { type: 'vinyl', width: 33, height: 33, clearance: 54 }
  ];

  let best = 0;
  try {
    best = Math.max(0, Number(localStorage.getItem(recordKey)) || 0);
  } catch {
    // Si el almacenamiento está bloqueado, el récord dura esta visita.
  }

  let state = 'closed';
  let ceoTimer;
  let desprazamento = 0; // por dónde iba la página al abrir el juego
  // El mundo mide siempre parecido (unas 600 unidades de ancho; 320 en el móvil) y se amplía hasta llenar la pantalla:
  // `alto`, unidades de alto; `arriba`, las que hay por encima del y = 0.
  let width = 320;
  let alto = 250;
  let arriba = 60;
  let runnerX = 61;
  let frame = null;
  let previous = null;
  let input = null;
  let distance, time, lift, velocity, jumpTime, squash, obstacles, nextObstacle;

  let recogidas, bonus, letra, proximaLetra, destello, proximoFran;

  // Las averías de Franpar: en algunas visitas baja los térmicos (a oscuras) o se va el neutro (baila la tensión y el
  // cielo cambia de hora). `plan` es la de esta visita, si trae; `avaria`, mientras está pasando.
  const { t } = window.pacoparLingua;
  const aviso = game.querySelector('#aviso-xogo');
  const duracion = { termico: 3.2, neutro: 5.4 };
  let plan, avaria, ultimaAvaria, finVisita, finAviso;

  function avisar(texto, segundos) {
    aviso.textContent = texto;
    aviso.hidden = false;
    finAviso = time + segundos;
  }

  function prepararAvaria() {
    if (ultimaAvaria && Math.random() > .65) return null;
    return ultimaAvaria === 'termico' ? 'neutro' : 'termico';
  }

  function moverAvaria() {
    const pasado = time - proximoFran - 1.2;
    const activa = plan && pasado > 0 && pasado < duracion[plan];
    if (!activa) avaria = null;
    else if (!avaria) {
      avaria = { tipo: plan, inicio: time };
      ultimaAvaria = plan;
      avisar(avaria.tipo === 'termico' ? t('Franpar baixou os térmicos!', '¡Franpar bajó los térmicos!')
        : t('Marchou o neutro!', '¡Se fue el neutro!'), 2.4);
    }
    if (!aviso.hidden && time > finAviso) aviso.hidden = true;
  }

  // De 0 (con luz) a 1 (a oscuras). Un solo parpadeo al irse y otro al volver: nada de destellos seguidos.
  function escuridade() {
    if (!avaria) return 0;
    const pasado = time - avaria.inicio;
    const queda = duracion[avaria.tipo] - pasado;
    if (avaria.tipo === 'neutro') return reducedMotion.matches ? 0 : .2 - .2 * Math.cos(pasado * 5.8);
    if (reducedMotion.matches) return Math.max(0, Math.min(1, pasado / .5, queda / .5));
    if (pasado < .1) return 1;
    if (pasado < .25) return .25;
    return queda > .35 ? 1 : queda > .2 ? .3 : queda > .1 ? .8 : 0;
  }

  function faseCeo() {
    const real = document.body.dataset.ceo;
    if (avaria?.tipo !== 'neutro') return real;
    const otras = ['noite', 'amencer', 'dia', 'solpor'].filter(fase => fase !== real);
    const cambio = reducedMotion.matches ? 0 : Math.floor((time - avaria.inicio) / 1.8);
    return otras[Math.min(cambio, otras.length - 1)];
  }

  function marcador() {
    casillas.forEach((casilla, i) => casilla.classList.toggle('recogida', i < recogidas));
    palabra.setAttribute('aria-label', 'PACOPAR · ' + recogidas + '/7');
  }

  function dibujarLetra() {
    if (letra) {
      const trazado = letras[recogidas];
      ctx.save();
      ctx.translate(letra.x, letra.y);
      ctx.scale(trazado.escala, trazado.escala);
      ctx.translate(-trazado.x, -trazado.y);
      ctx.strokeStyle = navy;
      ctx.lineWidth = 3.5 / trazado.escala;
      ctx.stroke(trazado.forma);
      ctx.fillStyle = mint;
      ctx.fill(trazado.forma, 'evenodd');
      ctx.restore();
    }
    if (destello && time < destello.fin && !reducedMotion.matches) {
      const avance = 1 - (destello.fin - time) / .32;
      ctx.save();
      ctx.globalAlpha = 1 - avance;
      for (let i = 0; i < 6; i++) {
        const angulo = i * Math.PI / 3;
        const radio = 7 + 24 * avance;
        disc(runnerX + Math.cos(angulo) * radio, destello.y + Math.sin(angulo) * radio, 3, green, false);
      }
      ctx.restore();
    }
  }

  function dibujarCadro() {
    ctx.strokeStyle = navy;
    ctx.lineWidth = 3;
    box(0, 0, 40, 29, 4, ice);
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      // Con el neutro solo cae el primero; con los térmicos, todos.
      const abajo = avaria && (avaria.tipo === 'termico' || i === 0);
      box(5 + i * 11, 6, 8, 17, 2, '#9BDBD6');
      box(6.5 + i * 11, abajo ? 15 : 8, 5, 6, 1, abajo ? '#FF674A' : green);
    }
    if (avaria && time - avaria.inicio < .5) {
      line('#FFC24C', 2.5, [43, 3], [49, -3]);
      line('#FFC24C', 2.5, [45, 11], [53, 11]);
      line('#FFC24C', 2.5, [34, -4], [36, -11]);
    }
  }

  // Franpar sube por el medio en una cesta elevadora, al fondo: sale de detrás de las ondas y todo le pasa por delante.
  function dibujarFran() {
    const fase = time - proximoFran;
    const queda = finVisita - time;
    if (fase < 0 || queda < 0) return;
    const quieto = reducedMotion.matches;
    const subida = quieto ? 1 : Math.min(1, fase / .9, queda / .9);
    const suave = subida * subida * (3 - 2 * subida);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, -arriba);
    trazarOndas();
    ctx.lineTo(width, -arriba);
    ctx.clip();
    // Con el cuadro, el conjunto mide 90 de ancho; sin él, 45
    ctx.translate(width / 2 - (plan ? 45 : 22), 14 + 125 * (1 - suave));
    line(navy, 9, [22, 72], [22, 130]);
    line('#FFAD20', 4, [22, 72], [22, 130]);
    if (plan) {
      line(navy, 5, [38, 64], [66, 64], [66, 30]);
      ctx.save();
      ctx.translate(47, 4);
      dibujarCadro();
      ctx.restore();
    }
    ctx.save();
    ctx.scale(.5, .5);
    if (!quieto) ctx.rotate(Math.sin(fase * 5) * .03);
    for (const { forma, recheo, trazo, grosor } of franpar) {
      if (recheo) {
        ctx.fillStyle = recheo;
        ctx.fill(forma);
      }
      ctx.strokeStyle = trazo;
      ctx.lineWidth = grosor;
      ctx.stroke(forma);
    }
    ctx.restore();
    ctx.strokeStyle = navy;
    ctx.lineWidth = 3;
    box(1, 42, 43, 30, 4, '#FFAD20');
    line(navy, 2.5, [3, 52], [42, 52]);
    ctx.restore();
  }

  function box(x, y, w, h, radius, fill) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  }

  function disc(x, y, radius, fill, outline = true) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) ctx.stroke();
  }

  function line(color, thickness, ...points) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.stroke();
  }

  function platter(x, y, radius, angle) {
    disc(x, y, radius, navy, false);
    disc(x, y, radius * .44, green, false);
    disc(x + Math.cos(angle) * radius * .69, y + Math.sin(angle) * radius * .69,
      radius * .14, ice, false);
    disc(x, y, radius * .13, mint, false);
  }

  function drawObstacle(obstacle) {
    const { type, x, y, width: w, height: h } = obstacle;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = navy;
    ctx.lineWidth = 3;
    switch (type) {
      case 'sub':
        box(0, 0, w, h, 7, mint);
        disc(17, 16, 10, green);
        disc(17, 16, 4, navy, false);
        disc(30, 8, 2, ice, false);
        break;
      case 'dj':
        line(navy, 4, [10, 14], [6, 37]);
        line(navy, 4, [w - 10, 14], [w - 6, 37]);
        line(navy, 3, [8, 30], [w - 8, 30]);
        box(0, 0, w, 23, 5, mint);
        platter(15, 11.5, 8, time * 6);
        platter(w - 15, 11.5, 8, time * 6 + 2);
        line(navy, 2, [29, 6], [29, 17]);
        line(navy, 2, [37, 6], [37, 17]);
        line(green, 3, [27, 9], [31, 9]);
        line(green, 3, [35, 14], [39, 14]);
        break;
      case 'mic':
        line(navy, 5, [12, 12], [12, 48]);
        line(ice, 1.5, [12, 18], [12, 47]);
        line(navy, 4, [3, 51], [21, 51]);
        ctx.translate(12, 11);
        ctx.rotate(.38);
        box(-6, -10, 12, 20, 6, mint);
        line(navy, 2, [-4, -2], [4, -2]);
        break;
      case 'column':
        box(0, 0, w, h, 7, green);
        disc(w / 2, 14, 6, ice);
        disc(w / 2, 32, 8, mint);
        disc(w / 2, 49, 6, mint);
        disc(w / 2, 32, 3, navy, false);
        break;
      case 'vinyl':
        line(green, 2, [w + 5, 10], [w + 15, 10]);
        line(green, 2, [w + 6, 20], [w + 11, 20]);
        disc(w / 2, h / 2, 16, mint);
        platter(w / 2, h / 2, 12, -time * 7);
        break;
    }
    ctx.restore();
  }

  function drawRunner() {
    ctx.save();
    ctx.globalAlpha = .23;
    ctx.fillStyle = navy;
    ctx.beginPath();
    ctx.ellipse(runnerX, floor + 1, 17 - lift * .07, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(runnerX, floor - 20 - lift + squash * 12);
    if (lift > 0 && !reducedMotion.matches) {
      ctx.rotate(Math.PI * 2 * Math.min(1, jumpTime / .5));
    }
    ctx.scale(1 + squash, 1 - squash);
    const stride = state === 'running' && !lift ? Math.sin(distance / 8) * 5 : 0;
    line(navy, 3.5, [-7, 9], [-8 - stride, 18], [-4 - stride, 18]);
    line(navy, 3.5, [6, 9], [6 + stride, 18], [10 + stride, 18]);

    ctx.save();
    ctx.scale(.38, .38);
    ctx.translate(-500, -45);
    ctx.lineWidth = 10;
    ctx.strokeStyle = navy;
    ctx.fillStyle = mint;
    ctx.fill(star);
    ctx.stroke(star);
    ctx.restore();
    disc(-3, -1, 1.65, navy, false);
    disc(5, -1, 1.65, navy, false);
    ctx.restore();
  }

  function trazarOndas() {
    ctx.lineTo(0, 116);
    for (let x = 0; x < width; x += 74) {
      ctx.quadraticCurveTo(x + 19, 103, x + 37, 116);
      ctx.quadraticCurveTo(x + 56, 129, x + 74, 116);
    }
  }

  function sombra(alfa) {
    ctx.globalAlpha = alfa;
    ctx.fillStyle = '#050d1c';
    ctx.fillRect(0, -arriba, width, alto);
    ctx.globalAlpha = 1;
  }

  function draw() {
    const pixeles = canvas.width / width;
    ctx.setTransform(pixeles, 0, 0, pixeles, 0, arriba * pixeles);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const fase = faseCeo();
    const escuro = escuridade();
    const cores = {
      dia: [ice, '#BBEFE5', '#9BDBD6'],
      solpor: ['#ffb498', '#d9827b', '#fff0bf'],
      noite: ['#142442', '#284764', '#fff0c8'],
      amencer: ['#b2a1c8', '#e4a69e', '#fff0cf']
    };
    const [ceo, ondas, astro] = cores[fase] ?? cores.dia;
    ctx.fillStyle = ceo;
    ctx.fillRect(0, -arriba, width, alto);
    disc(width - 49, 36 - arriba, 16, astro, false);
    if (fase === 'noite') {
      disc(width - 42, 30 - arriba, 13, ceo, false);
      for (let i = 0; i < 18; i++) {
        ctx.globalAlpha = reducedMotion.matches ? .85 : .75 + .25 * Math.sin(performance.now() / 750 + i);
        disc(width * (.04 + i * .075 % .72), 14 - arriba + (i * 19 % 70) / 70 * (arriba + 70), i % 3 ? 1 : 1.65, astro, false);
      }
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = ondas;
    ctx.beginPath();
    trazarOndas();
    ctx.lineTo(width, floor);
    ctx.lineTo(0, floor);
    ctx.fill();
    ctx.fillStyle = green;
    ctx.fillRect(0, floor, width, alto - arriba - floor);
    line(navy, 3, [0, floor], [width, floor]);
    const offset = reducedMotion.matches ? 0 : distance % 42;
    for (let x = -offset; x < width; x += 42) {
      line('#9BDBD6', 2, [x, 178], [x + 15, 178]);
    }
    // A oscuras, el fondo casi desaparece; Franpar y los obstáculos, a media luz: se sigue pudiendo jugar
    if (escuro) sombra(.84 * escuro);
    dibujarFran();
    for (const obstacle of obstacles) drawObstacle(obstacle);
    if (escuro) sombra(.5 * escuro);
    if (avaria?.tipo === 'termico') {
      // La estrella alumbra un poco
      const y = floor - 20 - lift;
      const luz = ctx.createRadialGradient(runnerX, y, 8, runnerX, y, 120);
      luz.addColorStop(0, '#55EAC34D');
      luz.addColorStop(1, '#55EAC300');
      ctx.globalAlpha = escuro;
      ctx.fillStyle = luz;
      ctx.fillRect(0, -arriba, width, alto);
      ctx.globalAlpha = 1;
    }
    dibujarLetra();
    drawRunner();
    game.classList.toggle('sen-luz', escuro > .5);
  }

  document.addEventListener('pacopar-ceo', () => {
    if (state !== 'closed') draw();
  });

  function medir() {
    const { width: ancho, height: altura } = canvas.getBoundingClientRect();
    if (!ancho || !altura) return;
    const escala = Math.min(altura / 250, Math.max(ancho / 600, Math.min(1.2, ancho / 320)));
    width = ancho / escala;
    alto = altura / escala;
    arriba = alto - floor - 29 - Math.max(0, alto - 250) * .3;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(ancho * dpr);
    canvas.height = Math.round(altura * dpr);
    const antes = runnerX;
    runnerX = Math.max(61, width * .19);
    // Si cambia el tamaño a media partida, todo conserva su distancia a la estrella
    for (const cosa of [...obstacles ?? [], ...letra ? [letra] : []]) cosa.x += runnerX - antes;
  }

  function resize() {
    if (state === 'closed') return;
    medir();
    poboar();
    draw();
  }

  function addObstacle(kind, position) {
    const item = gear[kind];
    obstacles.push({ ...item, x: position, y: floor - item.height - (item.clearance || 0) });
  }

  const velocidade = () => Math.min(295, 164 + time * 2.4);

  // Pone obstáculos hasta pasado el borde derecho: ninguno aparece ya dentro de la pantalla
  function poboar() {
    for (;;) {
      const last = obstacles.at(-1);
      const position = last.x + last.width + velocidade() * 1.02 + 38 + Math.random() * 36;
      if (position > width + 60) return;
      addObstacle(nextObstacle, position);
      nextObstacle = (nextObstacle + 1 + Math.floor(Math.random() * (gear.length - 1))) % gear.length;
    }
  }

  function reset() {
    distance = time = lift = velocity = jumpTime = squash = 0;
    input = null;
    obstacles = [];
    addObstacle(0, runnerX + 214);
    addObstacle(1, runnerX + 422);
    nextObstacle = 2;
    poboar();
    recogidas = bonus = 0;
    letra = destello = null;
    proximaLetra = .45;
    proximoFran = .6;
    finVisita = 4.6;
    plan = avaria = ultimaAvaria = null;
    aviso.hidden = true;
    marcador();
    score.textContent = '0';
    record.textContent = best;
    endPanel.hidden = true;
    message.hidden = false;
  }

  function halt() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = previous = input = null;
  }

  function schedule() {
    if (frame === null && state === 'running' && !document.hidden) {
      frame = requestAnimationFrame(tick);
    }
  }

  function finish(points) {
    state = 'finished';
    avaria = null;
    aviso.hidden = true;
    halt();
    if (points > best) {
      best = points;
      try {
        localStorage.setItem(recordKey, String(best));
      } catch {
        // El marcador visible sigue funcionando.
      }
    }
    record.textContent = best;
    endPanel.hidden = false;
    retry.focus({ preventScroll: true });
  }

  function advance(dt) {
    const speed = velocidade();
    time += dt;
    distance += speed * dt;
    if (lift > 0 || velocity > 0) {
      jumpTime += dt;
      const extending = input !== null && velocity > 0 && jumpTime < .24;
      velocity -= (extending ? 560 : 1580) * dt;
      lift += velocity * dt;
      if (lift <= 0) {
        lift = velocity = 0;
        squash = reducedMotion.matches ? 0 : .20;
      }
    } else {
      squash = Math.max(0, squash - dt * 1.9);
    }

    for (const obstacle of obstacles) obstacle.x -= speed * dt;
    obstacles = obstacles.filter(obstacle => obstacle.x + obstacle.width > -20);
    poboar();

    if (time > finVisita) {
      proximoFran = time + 6 + Math.random() * 5;
      plan = prepararAvaria();
      finVisita = proximoFran + (plan ? duracion[plan] + 2.6 : 4);
    }
    moverAvaria();
    if (recogidas < letras.length && !letra && time >= proximaLetra) {
      const x = runnerX + 100;
      // Reserva tiempo para aterrizar antes del siguiente obstáculo y tras el anterior.
      const margen = speed * .42;
      const despejado = obstacles.every(item => x + margen < item.x || x - margen > item.x + item.width);
      if (despejado) {
        const base = recogidas % 2 ? 104 : 139;
        letra = { x, y: base, base };
      }
    }
    if (letra) {
      letra.x -= speed * dt;
      letra.y = letra.base + (reducedMotion.matches ? 0 : Math.sin(time * 6) * 3);
      if (Math.abs(letra.x - runnerX) < 22 && Math.abs(letra.y - (floor - 23 - lift)) < 25) {
        destello = { fin: time + .32, y: letra.y };
        letra = null;
        recogidas++;
        marcador();
        proximaLetra = time + 6;
        if (recogidas === letras.length) {
          bonus = 100;
          avisar('PACOPAR! +100', 2.4);
          escena.dispatchEvent(new Event('pacopar-completado'));
        }
      } else if (letra.x < -22) {
        letra = null;
        proximaLetra = time + 1;
      }
    }

    const points = Math.floor(distance / 8) + bonus;
    if (score.textContent !== String(points)) score.textContent = points;
    const bottom = floor - lift - 3;
    const top = bottom - 30;
    if (obstacles.some(item =>
      runnerX + 10 > item.x + 3 && runnerX - 10 < item.x + item.width - 3 &&
      bottom > item.y + 3 && top < item.y + item.height - 3
    )) finish(points);
  }

  function tick(now) {
    frame = null;
    const dt = previous === null ? 0 : Math.min(.032, (now - previous) / 1000);
    previous = now;
    if (dt > 0) advance(dt);
    draw();
    schedule();
  }

  function press(source) {
    if (state === 'ready') {
      state = 'running';
      message.hidden = true;
      schedule();
    }
    if (state !== 'running' || input !== null) return;
    input = source;
    if (lift === 0 && velocity === 0) {
      velocity = 365;
      jumpTime = squash = 0;
    }
  }

  function ready() {
    state = 'ready';
    medir();
    reset();
    draw();
    canvas.focus({ preventScroll: true });
  }

  function close() {
    clearInterval(ceoTimer);
    state = 'closed';
    halt();
    game.hidden = true;
    openButton.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('en-xogo', 'xogo-cheo');
    window.scrollTo(0, desprazamento);
    openButton.focus({ preventScroll: true });
  }

  openButton.addEventListener('click', () => {
    if (state !== 'closed') {
      close();
      return;
    }
    desprazamento = window.scrollY;
    document.body.classList.add('en-xogo', 'xogo-cheo');
    game.hidden = false;
    openButton.setAttribute('aria-expanded', 'true');
    ready();
    ceoTimer = setInterval(() => {
      if (state !== 'running' && !document.hidden && !reducedMotion.matches &&
          document.body.dataset.ceo === 'noite') draw();
    }, 120);
  });
  closeButton.addEventListener('click', close);
  retry.addEventListener('click', ready);

  const jumpKeys = new Set(['Space', 'ArrowUp']);
  window.addEventListener('keydown', event => {
    if (state === 'closed') return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (jumpKeys.has(event.code)) {
      // Conserva la activación nativa de botones y enlaces con el teclado.
      if (event.code === 'Space' && event.target.closest('button')) return;
      event.preventDefault();
      if (!event.repeat) press(event.code);
    }
  });
  window.addEventListener('keyup', event => {
    if (input === event.code) input = null;
  });
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    press(event.pointerId);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => {
      if (input === event.pointerId) input = null;
    });
  }

  new ResizeObserver(resize).observe(canvas);
  window.addEventListener('blur', () => { input = null; });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) halt();
    else schedule();
  });
})();
