# pacopar-estado

La página de estado de Pacopar, https://estado.pacopar.es (GitHub Pages): si Pacopar funciona, sus caídas y el
porcentaje del tiempo que ha estado disponible; y lo mismo que la página de espera de pacopar.es cuando no está.

- `datos/historial.json`: los cambios de estado. Lo escribe el workflow `comprobar` (`.github/`), que mira
  https://pacopar.es/status.php cada 5 minutos.
- `nota.txt`: un aviso que sale arriba («galego | castellano» en una línea; vacío o con `#`, nada). Se edita aquí,
  en la web de GitHub, p. ej. antes de apagar Pacopar. Es público: nada de viajes, horarios ni datos de nadie.
- Lo demás se publica desde el taller (`estado/publicar.sh`; lo que pone, en `.publicado`): no se edita aquí.
