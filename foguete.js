(() => {
  const boton = document.querySelector('.foguete-boton');
  const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)');
  let reloj;

  boton.addEventListener('click', () => {
    if (sinMovimiento.matches || boton.classList.contains('foguete-aceleron')) return;
    boton.classList.add('foguete-aceleron');
    reloj = setTimeout(() => boton.classList.remove('foguete-aceleron'), 1100);
  });

  sinMovimiento.addEventListener('change', () => {
    clearTimeout(reloj);
    boton.classList.remove('foguete-aceleron');
  });
})();
