"""Análise de áudio (ou vídeo): andamento, tom, acordes por compasso e posicionamento rítmico.

  python scripts/analyze_audio.py "arquivo.mp4"     # relatório + JSON em library/metadata/analyses/
  python scripts/analyze_audio.py --biblioteca      # analisa tudo que está no catálogo

Tudo aqui é ESTIMATIVA. Nenhum acorde é validado sem conferência de ouvido.
"""
import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import librosa
import numpy as np

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
META = ROOT / "library" / "metadata"
NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
TEMPLATES = {"": [0, 4, 7], "m": [0, 3, 7], "7": [0, 4, 7, 10], "m7": [0, 3, 7, 10], "maj7": [0, 4, 7, 11]}


def extract(path: Path, sr=22050):
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "a.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(path), "-vn", "-ac", "1", "-ar", str(sr), str(wav)], check=True)
        return librosa.load(wav, sr=sr)


def estimate_key(chroma):
    mean = chroma.mean(axis=1)
    scores = [(np.corrcoef(mean, np.roll(p, i))[0, 1], NAMES[i] + suf) for p, suf in ((MAJOR, ""), (MINOR, "m")) for i in range(12)]
    scores.sort(reverse=True)
    return scores[0][1], round(float(scores[0][0]), 2), [s[1] for s in scores[1:3]]


def chord_for(vec):
    vec = vec / (np.linalg.norm(vec) or 1)
    res = []
    for suf, ivs in TEMPLATES.items():
        for root in range(12):
            t = np.zeros(12)
            t[[(root + i) % 12 for i in ivs]] = 1
            res.append((float(vec @ (t / np.linalg.norm(t))) - (0.02 if len(ivs) > 3 else 0), NAMES[root] + suf))
    res.sort(reverse=True)
    margin = res[0][0] - res[1][0]
    conf = "baixa" if margin < 0.03 or res[0][0] < 0.65 else "média" if margin < 0.08 else "alta"
    return res[0][1], conf, [r[1] for r in res[1:4]]


def analyze(path: Path, beats_per_bar=4):
    y, sr = extract(path)
    harm, perc = librosa.effects.hpss(y)
    env = librosa.onset.onset_strength(y=perc, sr=sr)
    local = librosa.feature.tempo(onset_envelope=env, sr=sr, aggregate=None)

    def track(bpm):
        kw = {} if bpm is None else {"bpm": bpm}
        _, b = librosa.beat.beat_track(onset_envelope=env, sr=sr, units="time", trim=False, **kw)
        d = np.diff(b)
        return (float(np.std(d) / np.mean(d)) if len(d) > 8 else 9.0), b

    # andamento fixo e andamento local (para faixas que aceleram): fica o pulso mais regular
    _, beats = min((track(None), track(local)), key=lambda t: t[0])
    # Andamento constante? Ajusta uma reta aos pulsos: se o resíduo é pequeno, o que
    # sobra é tremor do detector, não da música, e usamos a grade constante.
    idx = np.arange(len(beats))
    period, start = np.polyfit(idx, beats, 1)
    residual = float(np.std(beats - (start + period * idx)))
    constant = residual < 0.04
    if constant:
        start -= period * np.floor(start / period)
        beats = start + period * np.arange(int((len(y) / sr - start) / period) + 1)
        tempo = 60.0 / float(period)
    else:
        first = beats[:65]
        tempo = 60.0 / float(np.median(np.diff(first)))
    if len(beats) > 1:  # o rastreador costuma perder os primeiros pulsos: estende para trás
        period = float(np.median(np.diff(beats)))
        while beats[0] - period > -0.08:
            beats = np.concatenate([[max(0.0, beats[0] - period)], beats])
    if len(beats) < 8:
        raise SystemExit("Poucos pulsos detectados; não é possível analisar com segurança.")
    iv = np.diff(beats)
    jitter = float(np.std(iv) / np.mean(iv))
    chroma = librosa.feature.chroma_cqt(y=harm, sr=sr)
    key, key_conf, key_alt = estimate_key(chroma)

    times = librosa.times_like(chroma, sr=sr)
    chords = []
    for n, i in enumerate(range(0, len(beats) - 1, beats_per_bar)):
        a, b = beats[i], beats[min(i + beats_per_bar, len(beats) - 1)]
        sel = (times >= a) & (times < b)
        if sel.any():
            sym, conf, alt = chord_for(chroma[:, sel].mean(axis=1))
            chords.append({"bar": n + 1, "time": round(float(a), 2), "symbol": sym, "confidence": conf, "alternatives": alt})

    # ataques em relação à grade de semicolcheias (mistura inteira: não isola o baixo)
    onsets = librosa.onset.onset_detect(y=y, sr=sr, units="time", backtrack=False)
    hist, devs, off8 = [0] * 4, [], []
    for t in onsets:
        k = np.searchsorted(beats, t, side="right") - 1
        if 0 <= k < len(beats) - 1:
            frac = (t - beats[k]) / (beats[k + 1] - beats[k])
            slot = int(round(frac * 4)) % 4
            hist[slot] += 1
            if 0.4 < frac < 0.75:
                off8.append(frac)
            if slot == 0:
                devs.append(((frac if frac < 0.5 else frac - 1) * (beats[k + 1] - beats[k])) * 1000)
    spec = np.abs(librosa.stft(harm, n_fft=4096))
    freqs = librosa.fft_frequencies(sr=sr, n_fft=4096)
    low = float(spec[(freqs > 35) & (freqs < 200)].sum() / (spec[freqs < 5000].sum() or 1))

    # o rastreador não sabe onde fica o tempo 1 do compasso: assume o primeiro pulso
    return {
        "file": path.name,
        "durationSec": round(len(y) / sr, 1),
        "bpm": round(tempo, 2),
        "constantTempo": constant,
        "tempoResidualMs": round(residual * 1000),
        "bpmConfidence": "média" if jitter < 0.04 else "baixa (pulso varia ou detecção instável)",
        "beatJitter": round(jitter, 3),
        "firstBeatSec": round(float(beats[0]), 3),
        "beats": [round(float(b), 3) for b in beats],
        "key": key, "keyConfidence": key_conf, "keyAlternatives": key_alt,
        "bars": len(chords),
        "chords": chords,
        "rhythm": {
            "onsets": len(onsets), "onsetsPerBeat": round(len(onsets) / len(beats), 2),
            "slotHistogram_1_e_2_4": hist,
            "medianOffbeatPosition": round(float(np.median(off8)), 2) if len(off8) > 8 else None,
            "medianDownbeatDeviationMs": round(float(np.median(devs)), 1) if devs else None,
        },
        "lowEnergyRatio": round(low, 2),
        "observado": ["duração", "instantes dos ataques (detector de onset sobre a mistura)"],
        "estimado": ["BPM e pulsos", "tonalidade", "acordes por compasso", "posição dos ataques na grade", "energia grave"],
        "naoConfirmado": ["onde fica o tempo 1 do compasso", "fórmula de compasso (assumida %d tempos)" % beats_per_bar,
                          "presença de baixo (energia grave também vem do bumbo)", "ghost notes, articulação e notas individuais do baixo"],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("arquivo", nargs="?")
    ap.add_argument("--biblioteca", action="store_true")
    ap.add_argument("--tempos", type=int, default=4)
    args = ap.parse_args()
    out = META / "analyses"
    out.mkdir(parents=True, exist_ok=True)
    if args.biblioteca:
        cat_path = META / "catalog.json"
        cat = json.loads(cat_path.read_text(encoding="utf-8"))
        for it in cat["items"]:
            print("analisando", it["id"], flush=True)
            try:
                it["analysis"] = analyze(ROOT / "library" / it["file"], args.tempos)
                (out / (it["id"] + ".json")).write_text(json.dumps(it["analysis"], ensure_ascii=False, indent=1), encoding="utf-8")
            except (Exception, SystemExit) as e:  # falha de análise não descarta o playback
                print("  falhou (o playback continua no catálogo):", e)
        cat_path.write_text(json.dumps(cat, ensure_ascii=False, indent=1), encoding="utf-8")
        return
    if not args.arquivo:
        ap.error("informe um arquivo ou --biblioteca")
    res = analyze(Path(args.arquivo), args.tempos)
    dest = out / (Path(args.arquivo).stem + ".json")
    dest.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps({k: v for k, v in res.items() if k != "chords"}, ensure_ascii=False, indent=1))
    print("Acordes estimados:", " | ".join(c["symbol"] + ("?" if c["confidence"] == "baixa" else "") for c in res["chords"]))
    print("Salvo em", dest)


if __name__ == "__main__":
    main()
