"""Connect the phone app to the Sheet with the connection already saved on this PC.

The Claude skill keeps the script address and the secret code in ~/.pasti-e-spesa.json. This sends
them to the app over USB as a pastiespesa:// link, so no new code is needed (a new impostaCodice
would disconnect the skill and any other phone). Nothing secret is printed.

    python tools/collega-telefono.py          # the real connection
    python tools/collega-telefono.py --prova  # a fake link, to check that the app receives it
"""
import base64
import json
import os
import re
import shutil
import subprocess
import sys

PACCHETTO = 'com.pastiespesa.app'


def adb():
    trovato = shutil.which('adb')
    if trovato:
        return trovato
    sdk = os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Android', 'Sdk', 'platform-tools', 'adb.exe')
    if os.path.exists(sdk):
        return sdk
    sys.exit('adb non trovato: installa Android platform-tools.')


def stringhe(o, chiave=''):
    """Every (key, string) pair in the JSON, at any depth."""
    if isinstance(o, dict):
        for k, v in o.items():
            yield from stringhe(v, k)
    elif isinstance(o, list):
        for v in o:
            yield from stringhe(v, chiave)
    elif isinstance(o, str):
        yield chiave.lower(), o


def chiave_dal_pc():
    percorso = os.path.expanduser('~/.pasti-e-spesa.json')
    try:
        with open(percorso, encoding='utf-8') as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        sys.exit('Non trovo il collegamento della skill (~/.pasti-e-spesa.json).')
    valori = list(stringhe(cfg))
    for _, v in valori:  # a saved #collega= link already holds everything
        m = re.search(r'collega=([\w=-]+)', v)
        if m:
            return m.group(1)
    url = next((v for _, v in valori if re.match(r'^https://script\.google\.com/', v)), None)
    codice = next((v for k, v in valori if k in ('codice', 'code', 'c', 'secret', 'segreto', 'token', 'chiave')), None)
    if not codice:
        altri = [v for _, v in valori if v != url and re.fullmatch(r'[A-Za-z0-9_-]{16,}', v)]
        codice = altri[0] if len(altri) == 1 else None
    if not url or not codice:
        sys.exit('Il file della skill non ha la forma attesa: usa il link di impostaCodice.')
    dati = json.dumps({'u': url, 'c': codice}, separators=(',', ':')).encode()
    return base64.urlsafe_b64encode(dati).decode()


def main():
    prova = '--prova' in sys.argv
    if prova:
        dati = json.dumps({'u': 'https://script.google.com/macros/s/PROVA/exec', 'c': 'prova'}).encode()
        chiave = base64.urlsafe_b64encode(dati).decode()
    else:
        chiave = chiave_dal_pc()
    a = adb()
    stato = subprocess.run([a, 'get-state'], capture_output=True, text=True)
    if stato.stdout.strip() != 'device':
        sys.exit('Telefono non collegato: attacca il cavo USB e sblocca il telefono.')
    subprocess.run([a, 'shell', 'am', 'force-stop', PACCHETTO], capture_output=True)
    esito = subprocess.run(
        [a, 'shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-p', PACCHETTO,
         '-d', f"'pastiespesa:///?collega={chiave}'"],
        capture_output=True, text=True)
    if esito.returncode != 0 or 'Error' in esito.stdout + esito.stderr:
        sys.exit("Non riesco ad aprire l'app sul telefono: è installata?")
    print('Link di prova inviato.' if prova else "Fatto: l'app sul telefono si sta collegando al tuo Foglio.")


if __name__ == '__main__':
    main()
