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
  const height = 190;
  const floor = 161;
  const runnerX = 61;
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
  const fran = window.crearFran('fran-corre');
  const piernas = fran.querySelector('.fran-piernas');
  const cables = fran.querySelector('.fran-cables');
  canvas.after(fran);
  fran.hidden = true;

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
  let width = 320;
  let frame = null;
  let previous = null;
  let input = null;
  let distance, time, lift, velocity, jumpTime, squash, obstacles, nextObstacle;

  let recogidas, bonus, letra, proximaLetra, destello, proximoFran;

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

  function dibujarFran() {
    const fase = time - proximoFran;
    fran.hidden = state !== 'running' || reducedMotion.matches || fase < 0 || fase > 4;
    if (fran.hidden) return;
    const x = Math.min(8, -44 + fase * 111, 8 + (3.4 - fase) * 112);
    const paso = Math.sin(fase * 18);
    fran.style.transform = 'translate(' + x * canvas.clientWidth / width + 'px,' + (-Math.abs(paso) * 3) + 'px)';
    piernas.setAttribute('d', 'M37 87L' + (32 + paso * 13) + ' 105h-8M51 87L' + (57 - paso * 13) + ' 105h8');
    cables.setAttribute('transform', 'rotate(' + (-12 + paso * 13) + ' 45 52)');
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

  function draw() {
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const fase = document.body.dataset.ceo;
    const cores = {
      dia: [ice, '#BBEFE5', '#9BDBD6'],
      solpor: ['#ffb498', '#d9827b', '#fff0bf'],
      noite: ['#142442', '#284764', '#fff0c8'],
      amencer: ['#b2a1c8', '#e4a69e', '#fff0cf']
    };
    const [ceo, ondas, astro] = cores[fase] ?? cores.dia;
    ctx.fillStyle = ceo;
    ctx.fillRect(0, 0, width, height);
    disc(width - 49, 36, 16, astro, false);
    if (fase === 'noite') {
      disc(width - 42, 30, 13, ceo, false);
      for (let i = 0; i < 10; i++) {
        ctx.globalAlpha = reducedMotion.matches ? .85 : .75 + .25 * Math.sin(performance.now() / 750 + i);
        disc(width * (.04 + i * .075), 17 + (i * 19) % 70, i % 3 ? 1 : 1.65, astro, false);
      }
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = ondas;
    ctx.beginPath();
    ctx.moveTo(0, 116);
    for (let x = 0; x < width; x += 74) {
      ctx.quadraticCurveTo(x + 19, 103, x + 37, 116);
      ctx.quadraticCurveTo(x + 56, 129, x + 74, 116);
    }
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.fill();
    ctx.fillStyle = green;
    ctx.fillRect(0, floor, width, height - floor);
    line(navy, 3, [0, floor], [width, floor]);
    const offset = reducedMotion.matches ? 0 : distance % 42;
    for (let x = -offset; x < width; x += 42) {
      line('#9BDBD6', 2, [x, 178], [x + 15, 178]);
    }
    for (const obstacle of obstacles) drawObstacle(obstacle);
    dibujarLetra();
    drawRunner();
    dibujarFran();
  }

  document.addEventListener('pacopar-ceo', () => {
    if (state !== 'closed') draw();
  });

  function resize() {
    if (state === 'closed') return;
    const rect = canvas.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    width = Math.max(320, rect.width);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    draw();
  }

  function addObstacle(kind, position) {
    const item = gear[kind];
    obstacles.push({ ...item, x: position, y: floor - item.height - (item.clearance || 0) });
  }

  function reset() {
    distance = time = lift = velocity = jumpTime = squash = 0;
    input = null;
    obstacles = [];
    addObstacle(0, 275);
    addObstacle(1, 483);
    nextObstacle = 2;
    recogidas = bonus = 0;
    letra = destello = null;
    proximaLetra = .45;
    proximoFran = .15;
    marcador();
    score.textContent = '0';
    record.textContent = best;
    endPanel.hidden = true;
    message.hidden = false;
  }

  function halt() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = previous = input = null;
    fran.hidden = true;
  }

  function schedule() {
    if (frame === null && state === 'running' && !document.hidden) {
      frame = requestAnimationFrame(tick);
    }
  }

  function finish(points) {
    state = 'finished';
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
    const speed = Math.min(295, 164 + time * 2.4);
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
    const last = obstacles.at(-1);
    const position = last.x + last.width + speed * 1.02 + 38 + Math.random() * 36;
    if (position <= width + 60) {
      addObstacle(nextObstacle, position);
      nextObstacle = (nextObstacle + 1 + Math.floor(Math.random() * (gear.length - 1))) % gear.length;
    }

    if (time > proximoFran + 4) proximoFran = time + 7 + Math.random() * 5;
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
    reset();
    resize();
    canvas.focus({ preventScroll: true });
  }

  function close() {
    clearInterval(ceoTimer);
    state = 'closed';
    halt();
    game.hidden = true;
    openButton.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('en-xogo');
    openButton.focus({ preventScroll: true });
  }

  openButton.addEventListener('click', () => {
    if (state !== 'closed') {
      close();
      return;
    }
    document.body.classList.add('en-xogo');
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
