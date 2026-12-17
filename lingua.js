(() => {
  const clave = 'pacopar-lingua';
  const evento = 'pacopar-lingua';
  const url = new URL(location.href);
  const solicitada = url.searchParams.get('lingua');
  const desdeUrl = solicitada === 'es' || solicitada === 'gl';
  let guardada;
  try { guardada = localStorage.getItem(clave); } catch {}
  let lingua = desdeUrl ? solicitada : guardada === 'es' ? 'es' : 'gl';

  const t = (gl, es) => lingua === 'es' ? es : gl;
  const boton = document.querySelector('#lingua');
  const textos = Array.from(document.querySelectorAll('[data-es]'),
    elemento => [elemento, elemento.textContent, elemento.dataset.es]);
  const etiquetas = Array.from(document.querySelectorAll('[data-es-label]'),
    elemento => [elemento, elemento.getAttribute('aria-label'), elemento.dataset.esLabel]);

  function pintar() {
    document.documentElement.lang = lingua;
    for (const [elemento, gl, es] of textos) elemento.textContent = t(gl, es);
    for (const [elemento, gl, es] of etiquetas) elemento.setAttribute('aria-label', t(gl, es));
    boton.textContent = t('Castellano', 'Galego');
    boton.lang = t('es', 'gl');
  }

  function guardar() {
    try { localStorage.setItem(clave, lingua); } catch {}
  }

  window.pacoparLingua = {
    t,
    alCambiar: callback => document.addEventListener(evento, callback),
  };
  if (desdeUrl) guardar();
  pintar();
  boton.hidden = false;
  boton.addEventListener('click', () => {
    lingua = t('es', 'gl');
    guardar();
    if (desdeUrl) {
      url.searchParams.set('lingua', lingua);
      history.replaceState(history.state, '', url);
    }
    pintar();
    document.dispatchEvent(new Event(evento));
  });
})();
