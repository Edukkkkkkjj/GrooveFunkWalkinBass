---
name: playback-acquisition
description: Procedimento para pesquisar, auditar, baixar e catalogar playbacks licenciados. Use sempre que entrar arquivo externo no projeto.
---

1. `python scripts/playback_scout.py pesquisar "termos"` ou preencha `library/metadata/research-candidates.json`.
2. Auditar cada faixa na página de origem; marcar `approved`.
3. `npm run playbacks:baixar` (só CC0/PD/BY/BY-SA, com link direto, autor e evidência).
4. `npm run playbacks:analisar`, `npm run duplicados`, `npm run licencas`, `npm test`.

Registro: `library/metadata/actions.log`. YouTube: apenas link/descoberta.
