---
name: music-theory
description: Regras de teoria do projeto: cifras, grafia, inversões, graus romanos, compassos. Use ao criar ou revisar harmonia.
---

- Parser: `src/core/music.ts` (`parseChord`, `analyzeBass`, `romanToChord`, `transposeChord`).
- Preserve a grafia (F# em Ré maior, nunca Gb).
- Inversão = terça, quinta ou sétima no baixo. Pedal, passagem, antecipação e acorde híbrido (F/G) não são inversão.
- Cifra desconhecida deve ser recusada, não adivinhada.
- Teste: `npx vitest run`.
