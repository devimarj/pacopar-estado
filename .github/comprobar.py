#!/usr/bin/env python3
"""Comprueba si Pacopar responde y apunta los cambios de estado (estado/README.md).

Lo lanza el workflow de devimarj/pacopar-estado cada 5 minutos:
    python3 -I comprobar.py datos/historial.json [URL]
Mira status.php de Nextcloud desde fuera y clasifica:
  funciona    200, instalado, sin mantenimiento ni actualización pendiente
  mantemento  Nextcloud en mantenimiento o con la base de datos por actualizar
  caido       cualquier otra cosa (sin respuesta, 502 de Caddy, certificado malo…)
Antes de dar algo por no «funciona», repite a los 30 s: un fallo suelto no es una caída.
Solo escribe el fichero si cambia el estado, o una vez al día (el latido: el cron de GitHub se desactiva tras
60 días sin commits). No guarda la versión de Nextcloud ni nada de la respuesta: solo el estado y las horas (UTC).
"""
import http.client
import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

URL = "https://pacopar.es/status.php"
ESPERA_REPETIR = 30          # segundos antes de confirmar que no funciona
LATIDO = timedelta(hours=23)  # el cron no es puntual: algo menos de un día
GUARDAR = timedelta(days=400)  # los cambios más viejos se quitan (queda el último anterior)


def ahora():
    return datetime.now(timezone.utc).replace(microsecond=0)


def iso(t):
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def leer_iso(s):
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


def mirar(url):
    """Una comprobación: devuelve (estado, motivo); el motivo solo sale en el registro del workflow."""
    peticion = urllib.request.Request(url, headers={"User-Agent": "pacopar-estado", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(peticion, timeout=20) as r:
            codigo = r.status
            datos = json.loads(r.read(65536))
    except urllib.error.HTTPError as e:
        if e.code == 503 and e.headers.get("X-Nextcloud-Maintenance-Mode") == "1":
            return "mantemento", "503 con X-Nextcloud-Maintenance-Mode"
        return "caido", f"HTTP {e.code}"
    except (urllib.error.URLError, http.client.HTTPException, OSError, ValueError) as e:
        return "caido", f"{type(e).__name__}: {e}"
    if codigo != 200:
        return "caido", f"HTTP {codigo}"
    # Los tres campos, con su tipo: un JSON a medias no es «funciona»
    campos = ("installed", "maintenance", "needsDbUpgrade")
    if not isinstance(datos, dict) or not all(isinstance(datos.get(c), bool) for c in campos):
        return "caido", "status.php sin installed, maintenance y needsDbUpgrade"
    if not datos["installed"]:
        return "caido", "status.php: installed=false"
    if datos["maintenance"] or datos["needsDbUpgrade"]:
        return "mantemento", "status.php: maintenance o needsDbUpgrade"
    return "funciona", "status.php correcto"


def main():
    if len(sys.argv) not in (2, 3):
        sys.exit("uso: comprobar.py datos/historial.json [URL]")
    fichero = sys.argv[1]
    url = sys.argv[2] if len(sys.argv) == 3 else URL

    estado, motivo = mirar(url)
    if estado != "funciona":
        print(f"primera: {estado} ({motivo}); repito en {ESPERA_REPETIR} s")
        time.sleep(ESPERA_REPETIR)
        estado, motivo = mirar(url)
    t = ahora()
    print(f"{iso(t)} {estado} ({motivo})")

    try:
        with open(fichero, encoding="utf-8") as f:
            h = json.load(f)
        cambios = h["cambios"]
        assert isinstance(cambios, list)
        fechas = [leer_iso(c["desde"]) for c in cambios]
        assert all(c["estado"] in ("funciona", "mantemento", "caido") for c in cambios)
        assert fechas == sorted(fechas)
        comprobado = leer_iso(h["comprobado"]) if cambios else None
    except FileNotFoundError:
        cambios, comprobado = [], None
    except (ValueError, KeyError, TypeError, AssertionError) as e:
        sys.exit(f"{fichero} no tiene la forma esperada ({type(e).__name__}: {e}): arreglarlo a mano o borrarlo "
                 "para empezar de cero")

    # Un «comprobado» en el futuro (reloj o mano) no frena el latido
    if cambios and cambios[-1]["estado"] == estado and timedelta(0) <= t - comprobado < LATIDO:
        print("sin cambios")
        return
    if not cambios or cambios[-1]["estado"] != estado:
        cambios.append({"estado": estado, "desde": iso(t)})
        print(f"cambio: ahora {estado}")
    else:
        print("latido")
    # Fuera lo viejo, salvo el último cambio anterior al límite (dice en qué estado empezaba la ventana)
    limite = t - GUARDAR
    while len(cambios) > 1 and leer_iso(cambios[1]["desde"]) <= limite:
        cambios.pop(0)
    h = {"estado": estado, "desde": cambios[-1]["desde"], "comprobado": iso(t), "cambios": cambios}

    os.makedirs(os.path.dirname(fichero) or ".", exist_ok=True)
    temporal = fichero + ".nuevo"
    with open(temporal, "w", encoding="utf-8") as f:
        json.dump(h, f, ensure_ascii=False, indent=1)
        f.write("\n")
    os.replace(temporal, fichero)


if __name__ == "__main__":
    main()
