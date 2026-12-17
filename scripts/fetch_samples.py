"""Baixa samples CC0 do VSCO 2 Community Edition e mede a altura real de cada arquivo.

Uso: python scripts/fetch_samples.py
Grava em library/instruments/<instrumento>/ e gera library/instruments/manifest.json.
A oitava dos nomes de arquivo não é confiável: o app usa a altura MEDIDA.
"""
import datetime
import io
import json
import re
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "library" / "instruments"
REPO = "sgossner/VSCO-2-CE"
RAW = f"https://raw.githubusercontent.com/{REPO}/master/"
NOTES = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}

# Violoncelo SOLO: Karoryfer x bigcat cello (CC0), violoncelista Kamila Borowiak. Terças menores.
CELLO_REPO = "sfzinstruments/karoryfer-bigcat.cello"
CELLO_RAW = f"https://raw.githubusercontent.com/{CELLO_REPO}/HEAD/"
CELLO_NOTES = [f"{n}{o}" for o in range(1, 5) for n in ("C", "Eb", "Gb", "A")]
SOLO = {
    "cello": ([f"Samples/pizzcato/{n}_{rr}.wav" for n in CELLO_NOTES[:13] for rr in (1, 2)], 3.0),
    "cello-arco": ([f"Samples/sus/{n}_mf_d.wav" for n in CELLO_NOTES[:13]], 5.0),
}

# instrumento: (pasta no repositório, filtro de nome, duração máxima em s)
SETS = {
    "double-bass": ("Strings/Solo Contrabass/Pizz/", r"_v1_rr1\.wav$", 3.5),
    "piano": ("Keys/Upright Piano/", r"dyn2_rr1_\d+\.wav$", 5.0),
}


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "groove-lab/0.1"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def list_repo(repo: str):
    """Lista os arquivos via git (só a árvore, sem baixar conteúdo); a API do GitHub tem limite por hora."""
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        subprocess.run(["git", "clone", "-q", "--depth", "1", "--filter=blob:none", "--no-checkout",
                        f"https://github.com/{repo}.git", tmp], check=True)
        out = subprocess.run(["git", "-C", tmp, "ls-tree", "-r", "-z", "--name-only", "HEAD"], check=True, capture_output=True)
    return out.stdout.decode("utf-8").split("\0")


def name_pitch_class(name: str):
    m = re.search(r"(?:^|_)([A-G])(#|b?)(-?\d)_", name)
    return None if not m else ((NOTES[m[1]] + {"#": 1, "b": -1, "": 0}[m[2]]) % 12, int(m[3]))


def measure_midi(y, sr, hint):
    """Estima a nota por pYIN; se o nome do arquivo informa a classe, corrige só a oitava."""
    seg = y[int(0.05 * sr): int(1.2 * sr)]
    f0, _, prob = librosa.pyin(seg, fmin=28, fmax=4200, sr=sr, frame_length=8192)
    ok = ~np.isnan(f0)
    if not ok.any():
        return None, 0.0
    midi = float(np.median(librosa.hz_to_midi(f0[ok])))
    conf = float(np.mean(prob[ok]))
    if hint is None:
        return int(round(midi)), conf
    pc = hint[0]
    cand = [n for n in range(12, 120) if n % 12 == pc]
    best = min(cand, key=lambda n: abs(n - midi))
    if abs(best - midi) > 1.0:
        conf = min(conf, 0.2)  # medição não bate com o nome: marcar como duvidoso
    return best, conf


def fix_octaves(inst, entries):
    """Usa só medições confiáveis para descobrir a oitava dos nomes e aplica a todos os arquivos."""
    if inst == "piano":  # nomes numéricos: índice n -> MIDI 21 + 2n (MappingChart do repositório)
        for e in entries:
            e["midi"] = 21 + 2 * int(re.search(r"_(\d+)\.wav$", e["original"])[1])
        return
    def named(e):
        pc, octave = name_pitch_class(e["original"].rsplit("/", 1)[-1])
        return 12 * (octave + 1) + pc
    good = [e["midi"] - named(e) for e in entries if e["confidence"] >= 0.5]
    if not good:
        raise SystemExit(f"{inst}: nenhuma medição confiável")
    shift = max(set(good), key=good.count)
    print(f"  deslocamento de oitava dos nomes: {shift:+d} ({good.count(shift)}/{len(good)} medições concordam)")
    for e in entries:
        e["midi"] = named(e) + shift


def main():
    paths = list_repo(REPO)
    manifest = {
        "source": f"https://github.com/{REPO}",
        "author": "Versilian Studios (VSCO 2 CE: contrabaixo e piano); Karoryfer x bigcat / Kamila Borowiak (violoncelo solo)",
        "license": "CC0-1.0",
        "licenseUrl": f"{RAW}LICENSE",
        "checkedAt": datetime.date.today().isoformat(),
        "processing": "convertido para mono FLAC e encurtado",
        "instruments": {},
    }
    (OUT).mkdir(parents=True, exist_ok=True)
    (OUT / "LICENSE-VSCO2-CE.txt").write_bytes(get(RAW + "LICENSE"))

    jobs = [(i, RAW, [p for p in paths if p.startswith(f) and re.search(rx, p)], f, d) for i, (f, rx, d) in SETS.items()]
    jobs += [(i, CELLO_RAW, files, None, d) for i, (files, d) in SOLO.items()]
    (OUT / "LICENSE-Karoryfer-bigcat-cello.txt").write_bytes(get(CELLO_RAW + "LICENSE"))
    for inst, base, files, folder, maxdur in jobs:
        dest = OUT / inst
        dest.mkdir(exist_ok=True)
        entries = []
        print(f"{inst}: {len(files)} arquivos", flush=True)
        for p in files:
            name = p.rsplit("/", 1)[-1]
            out = dest / (Path(name).stem.replace("#", "s") + ".flac")
            if not out.exists():
                y, sr = sf.read(io.BytesIO(get(base + urllib.parse.quote(p))), always_2d=True)
                y = y.mean(axis=1)
                loud = np.flatnonzero(np.abs(y) > 0.01 * np.abs(y).max())
                y = y[max(0, loud[0] - int(0.003 * sr)):][: int(maxdur * sr)].copy()
                fade = int(0.05 * sr)
                y[-fade:] *= np.linspace(1, 0, fade)
                sf.write(out, y, sr, format="FLAC", subtype="PCM_16")
            y, sr = sf.read(out)
            midi, conf = measure_midi(y, sr, name_pitch_class(name))
            if midi is None:
                print(f"  ignorado (altura não detectada): {name}")
                continue
            if conf < 0.25:
                print(f"  AVISO altura duvidosa ({conf:.2f}): {name} -> MIDI {midi}")
            layer = re.search(r"_v(\d)_", name)
            entries.append({
                "file": f"{inst}/{out.name}", "midi": midi, "confidence": round(conf, 2),
                "velocityLayer": int(layer[1]) if layer else 1,
                "peak": round(float(np.abs(y).max()), 4), "original": p,
                "source": CELLO_REPO if base == CELLO_RAW else REPO, "license": "CC0-1.0",
            })
        fix_octaves(inst, entries)
        manifest["instruments"][inst] = sorted(entries, key=lambda e: (e["midi"], e["velocityLayer"]))
        print("  alturas MIDI:", sorted({e["midi"] for e in entries}))
        (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    print("Pronto:", OUT / "manifest.json")


if __name__ == "__main__":
    main()
