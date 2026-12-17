---
name: audio-analysis
description: Analisar áudio ou vídeo (BPM, tom, acordes, posição rítmica) com honestidade sobre a confiança.
---

- `python scripts/analyze_audio.py "arquivo.mp4"` (extrai com FFmpeg).
- Saída em `library/metadata/analyses/`.
- `slotHistogram_1_e_2_4`: ataques por semicolcheia; `medianOffbeatPosition` ≈0.50 reto, ≈0.66 swing; desvio em ms mostra tendência adiantada/atrasada (da mistura, não do baixo isolado).
- Para isolar o baixo de um arquivo cujo uso permita: `python -m demucs --two-stems=bass arquivo` e compare de ouvido.
