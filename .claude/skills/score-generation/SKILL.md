---
name: score-generation
description: Notação em clave de fá, MusicXML, MIDI, cursor e exportação.
---

- `notate()` em `src/core/export.ts` quebra em figuras com ligaduras; `src/ui/Score.tsx` desenha com VexFlow.
- O cursor lê `engine.position()` a cada quadro.
- MIDI aplica swing; a partitura mostra colcheias retas (convenção).
- PDF = imprimir do navegador.
