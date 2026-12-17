"""Baixa e prepara one-shots reais de bateria acústica e percussão (100% CC0 1.0).

Fontes verificadas (ambas CC0 1.0 Universal):
- sfzinstruments/virtuosity_drums (Virtuosity Drums — Austin McMahon / Versilian Studios / Karoryfer)
- sgossner/VSCO-2-CE (Versilian Studios Community Edition)

Uso: python scripts/fetch_drums.py
Gera arquivos FLAC leves (44.1 kHz, mono, silêncio inicial aparado para ataque imediato)
em library/instruments/drums/ e grava library/instruments/drums/manifest.json.
"""
import datetime
import hashlib
import io
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
INST_DIR = ROOT / "library" / "instruments"
OUT_DIR = INST_DIR / "drums"
TARGET_SR = 44100

VD_REPO = "sfzinstruments/virtuosity_drums"
VD_RAW = f"https://raw.githubusercontent.com/{VD_REPO}/master/"
VSCO_REPO = "sgossner/VSCO-2-CE"
VSCO_RAW = f"https://raw.githubusercontent.com/{VSCO_REPO}/master/"

# Cada peça tem: (duracao_max_s, target_peak, lista de variacoes round-robin)
# Cada variacao: lista de (repo_key, caminho_no_repo, peso_mix)
KIT = {
    # --- Bateria acústica (Virtuosity Drums, CC0) ---
    "kick": (0.65, 0.88, [
        [("vd", "Samples/kickmic/kick/kickmic_kick_snon_vl4_rr1.flac", 0.65),
         ("vd", "Samples/oh/kick/oh_kick_snon_vl4_rr1.flac", 0.35)],
        [("vd", "Samples/kickmic/kick/kickmic_kick_snon_vl4_rr2.flac", 0.65),
         ("vd", "Samples/oh/kick/oh_kick_snon_vl4_rr2.flac", 0.35)],
    ]),
    "snare": (0.60, 0.85, [
        [("vd", "Samples/snaremic/snare/snaremic_snare_center_vl28.flac", 0.60),
         ("vd", "Samples/oh/snare/oh_snare_center_vl28.flac", 0.40)],
        [("vd", "Samples/snaremic/snare/snaremic_snare_center_vl29.flac", 0.60),
         ("vd", "Samples/oh/snare/oh_snare_center_vl29.flac", 0.40)],
    ]),
    "rim": (0.45, 0.82, [
        [("vd", "Samples/snaremic/snare/snaremic_snare_crossstick_vl14.flac", 0.55),
         ("vd", "Samples/oh/snare/oh_snare_crossstick_vl14.flac", 0.45)],
        [("vd", "Samples/snaremic/snare/snaremic_snare_crossstick_vl15.flac", 0.55),
         ("vd", "Samples/oh/snare/oh_snare_crossstick_vl15.flac", 0.45)],
    ]),
    "hat": (0.35, 0.72, [
        [("vd", "Samples/oh/hh/oh_hh_closed_vl4_rr1.flac", 1.0)],
        [("vd", "Samples/oh/hh/oh_hh_closed_vl4_rr2.flac", 1.0)],
    ]),
    "hat_open": (0.90, 0.72, [
        [("vd", "Samples/oh/hh/oh_hh_open_vl3_rr1.flac", 1.0)],
        [("vd", "Samples/oh/hh/oh_hh_open_vl3_rr2.flac", 1.0)],
    ]),
    "ride": (1.40, 0.72, [
        [("vd", "Samples/oh/ride/oh_ride_ride_vl3_rr1.flac", 1.0)],
        [("vd", "Samples/oh/ride/oh_ride_ride_vl3_rr2.flac", 1.0)],
    ]),
    "crash": (1.80, 0.75, [
        [("vd", "Samples/oh/crash/oh_crash_crash_vl3_rr1.flac", 1.0)],
        [("vd", "Samples/oh/crash/oh_crash_crash_vl3_rr2.flac", 1.0)],
    ]),
    "tom": (0.85, 0.85, [
        [("vd", "Samples/oh/ltom/oh_ltom_center_vl14.flac", 0.55),
         ("vd", "Samples/mid/ltom/mid_ltom_center_vl14.flac", 0.45)],
        [("vd", "Samples/oh/ltom/oh_ltom_center_vl15.flac", 0.55),
         ("vd", "Samples/mid/ltom/mid_ltom_center_vl15.flac", 0.45)],
    ]),
    "htom": (0.75, 0.82, [
        [("vd", "Samples/oh/htom/oh_htom_center_vl14.flac", 0.55),
         ("vd", "Samples/mid/htom/mid_htom_center_vl14.flac", 0.45)],
        [("vd", "Samples/oh/htom/oh_htom_center_vl15.flac", 0.55),
         ("vd", "Samples/mid/htom/mid_htom_center_vl15.flac", 0.45)],
    ]),

    # --- Percussão brasileira, latina e tribal (VSCO 2 CE + Virtuosity Drums Perc, CC0) ---
    "surdo": (0.95, 0.88, [
        [("vsco", "VSCO 1 Percussion/drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_ff_1.wav", 1.0)],
        [("vsco", "VSCO 1 Percussion/drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_ff_2.wav", 1.0)],
    ]),
    "surdo_mute": (0.55, 0.82, [
        [("vsco", "VSCO 1 Percussion/drums/bass/bdrum_muted_ff_1.wav", 1.0)],
        [("vsco", "VSCO 1 Percussion/drums/bass/bdrum_muted_fff_1.wav", 1.0)],
    ]),
    "tamborim": (0.35, 0.78, [
        [("vd", "Samples/perc/oh/timbales/timb13_vl5_rr1.wav", 1.0)],
        [("vd", "Samples/perc/oh/timbales/timb13_vl5_rr2.wav", 1.0)],
    ]),
    "caixa": (0.55, 0.82, [
        [("vsco", "VSCO 1 Percussion/drums/snare/drum3_marching/snare3_f_1.wav", 1.0)],
        [("vsco", "VSCO 1 Percussion/drums/snare/drum3_marching/snare3_f_2.wav", 1.0)],
    ]),
    "pandeiro": (0.45, 0.78, [
        [("vsco", "Percussion/Tamb1-Hit_v2_rr1_Sum.wav", 1.0)],
        [("vsco", "Percussion/Tamb1-Hit_v2_rr2_Sum.wav", 1.0)],
    ]),
    "shaker": (0.28, 0.68, [
        [("vd", "Samples/perc/close/shaker/LShaker_Shake1D_rr1_Close.wav", 1.0)],
        [("vd", "Samples/perc/close/shaker/LShaker_Shake1U_rr1_Close.wav", 1.0)],
    ]),
    "triangulo": (0.90, 0.70, [
        [("vd", "Samples/perc/close/triangle/Triangle1_Hit_v2_rr1_Close.wav", 1.0)],
        [("vd", "Samples/perc/close/triangle/Triangle1_Hit_v2_rr2_Close.wav", 1.0)],
    ]),
    "triangulo_mute": (0.30, 0.68, [
        [("vd", "Samples/perc/close/triangle/Triangle1_HitM_v1_rr1_Close.wav", 1.0)],
        [("vd", "Samples/perc/close/triangle/Triangle1_HitM_v1_rr2_Close.wav", 1.0)],
    ]),
    "agogo_hi": (0.55, 0.74, [
        [("vd", "Samples/perc/close/agogo/Agogo_High_v2_rr1_Close.wav", 1.0)],
        [("vd", "Samples/perc/close/agogo/Agogo_High_v2_rr2_Close.wav", 1.0)],
    ]),
    "agogo_lo": (0.60, 0.74, [
        [("vd", "Samples/perc/close/agogo/Agogo_Low_v2_rr1_Close.wav", 1.0)],
        [("vd", "Samples/perc/close/agogo/Agogo_Low_v2_rr2_Close.wav", 1.0)],
    ]),
    "conga": (0.65, 0.84, [
        [("vd", "Samples/perc/close/conga/Conga_22_HitN_101_127_rr1_Close.wav", 1.0)],
        [("vd", "Samples/perc/close/conga/Conga_22_HitN_101_127_rr2_Close.wav", 1.0)],
    ]),
    "conga_mute": (0.35, 0.80, [
        [("vd", "Samples/perc/close/conga/Conga_17_HitHM1_71_127_rr1_Close.wav", 1.0)],
        [("vd", "Samples/perc/close/conga/Conga_17_HitHM1_71_127_rr2_Close.wav", 1.0)],
    ]),
    "tumba": (0.75, 0.86, [
        [("vd", "Samples/perc/close/tumba/Tumba_24_HitN_101_127_rr1_Close.wav", 1.0)],
        [("vd", "Samples/perc/close/tumba/Tumba_24_HitN_101_127_rr2_Close.wav", 1.0)],
    ]),
    "cowbell": (0.55, 0.74, [
        [("vd", "Samples/perc/close/cowbell/Cowbell1_Normal_v2_rr1_Close.wav", 1.0)],
        [("vd", "Samples/perc/close/cowbell/Cowbell1_Normal_v2_rr2_Close.wav", 1.0)],
    ]),
}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "groove-lab/0.1"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def load_mono_44k(repo_key: str, path: str) -> np.ndarray:
    base = VD_RAW if repo_key == "vd" else VSCO_RAW
    raw = fetch(base + urllib.parse.quote(path))
    y, sr = sf.read(io.BytesIO(raw), always_2d=True, dtype="float32")
    y = y.mean(axis=1)
    if sr != TARGET_SR:
        y = librosa.resample(y, orig_sr=sr, target_sr=TARGET_SR)
    return y.astype(np.float32)


def process_oneshot(layers, max_dur: float, target_peak: float) -> np.ndarray:
    tracks = []
    for repo_key, path, weight in layers:
        y = load_mono_44k(repo_key, path)
        # Normaliza cada microfone antes de somar para que close e OH tenham balanço previsível
        pk = float(np.abs(y).max())
        if pk > 1e-6:
            y = y / pk
        tracks.append(y * weight)
    n = max(len(t) for t in tracks)
    mix = np.zeros(n, dtype=np.float32)
    for t in tracks:
        mix[: len(t)] += t
    # Apara silêncio inicial para ataque imediato (mantém 1.5 ms antes do transiente > 2% do pico)
    peak = float(np.abs(mix).max())
    if peak > 1e-6:
        idx = np.flatnonzero(np.abs(mix) > 0.02 * peak)
        start = max(0, int(idx[0]) - int(0.0015 * TARGET_SR)) if len(idx) else 0
        mix = mix[start:]
    # Corta na duração máxima + apara cauda silenciosa (< -60 dB)
    mix = mix[: int(max_dur * TARGET_SR)].copy()
    peak = float(np.abs(mix).max())
    if peak > 1e-6:
        loud = np.flatnonzero(np.abs(mix) > 0.001 * peak)
        if len(loud):
            end = min(len(mix), int(loud[-1]) + int(0.04 * TARGET_SR))
            mix = mix[: max(end, int(0.08 * TARGET_SR))]
    # Micro-fade-in (0.5 ms) para zero-click sem perder transiente + fade-out suave (30 ms)
    fi = min(int(0.0005 * TARGET_SR), len(mix) // 4)
    if fi > 1:
        mix[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)
    fo = min(int(0.03 * TARGET_SR), len(mix) // 3)
    if fo > 1:
        mix[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)
    # Normaliza ao pico alvo
    peak = float(np.abs(mix).max())
    if peak > 1e-6:
        mix = mix * (target_peak / peak)
    return mix


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    # Garante copia local do LICENSE do Virtuosity Drums
    lic_vd = INST_DIR / "LICENSE-Virtuosity-Drums.txt"
    if not lic_vd.exists():
        lic_vd.write_bytes(fetch(VD_RAW + "LICENSE"))
        print("Saved:", lic_vd)

    manifest = {
        "checkedAt": datetime.date.today().isoformat(),
        "license": "CC0-1.0",
        "sources": [
            {
                "id": "virtuosity_drums",
                "name": "Virtuosity Drums",
                "author": "Austin McMahon / Versilian Studios / Karoryfer",
                "repo": f"https://github.com/{VD_REPO}",
                "license": "CC0-1.0",
                "licenseUrl": f"{VD_RAW}LICENSE",
            },
            {
                "id": "vsco2_ce",
                "name": "VSCO 2 Community Edition",
                "author": "Versilian Studios",
                "repo": f"https://github.com/{VSCO_REPO}",
                "license": "CC0-1.0",
                "licenseUrl": f"{VSCO_RAW}LICENSE",
            },
        ],
        "processing": "44.1 kHz mono FLAC 16-bit, silêncio inicial aparado (<2 ms pré-transiente), normalizado por peça",
        "drums": {},
    }

    total_bytes = 0
    for drum, (max_dur, target_peak, variants) in KIT.items():
        entries = []
        for rr, layers in enumerate(variants, 1):
            fname = f"{drum}_rr{rr}.flac"
            out = OUT_DIR / fname
            y = process_oneshot(layers, max_dur, target_peak)
            sf.write(str(out), y, TARGET_SR, format="FLAC", subtype="PCM_16")
            size = out.stat().st_size
            total_bytes += size
            sha = hashlib.sha256(out.read_bytes()).hexdigest()
            repos = sorted({VD_REPO if r == "vd" else VSCO_REPO for r, _, _ in layers})
            entries.append({
                "file": f"drums/{fname}",
                "rr": rr,
                "durationSec": round(len(y) / TARGET_SR, 3),
                "peak": round(float(np.abs(y).max()), 4),
                "rms": round(float(np.sqrt(np.mean(y ** 2))), 4),
                "sizeBytes": size,
                "sha256": sha,
                "originals": [p for _, p, _ in layers],
                "sources": repos,
                "license": "CC0-1.0",
            })
        manifest["drums"][drum] = entries
        print(f"  {drum:15s}: {len(entries)} rr, dur={entries[0]['durationSec']:.2f}s, size={sum(e['sizeBytes'] for e in entries)//1024} KB", flush=True)

    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Pronto! {len(KIT)} peças ({sum(len(v) for v in manifest['drums'].values())} arquivos), total {total_bytes/1024:.1f} KB")


if __name__ == "__main__":
    main()
