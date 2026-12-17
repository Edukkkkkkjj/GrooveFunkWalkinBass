# Arquitetura e decisões (2026-12-16)

A pesquisa comparativa com fontes está em `PESQUISA-TECNOLOGIAS.md`. Aqui está o que foi adotado.

## Módulos
    src/core    teoria, violoncelo, gerador, acompanhamento, notação/MIDI, cifras, transporte (puro, testável)
    src/audio   instrumentos, motor (relógio/mixer), render offline
    src/ui      React: estúdio, grade, partitura, braço, páginas, persistência
    src/data    bases, fases, licks, exercícios
    scripts     Python: samples, aquisição com trava de licença, análise
    library     instrumentos, playbacks, metadados (servida pelo Vite em /library)

A música é uma lista de eventos em ticks (480 por semínima): a mesma linha do tempo alimenta áudio, cursor, grade, braço, MIDI e WAV.

## Decisões
| Tema | Escolha | Motivo | Como foi verificado |
|---|---|---|---|
| Interface | React + Vite + TypeScript, local | sem servidor próprio; vira site estático no futuro (a biblioteca precisaria ser copiada) | build e uso no Chrome |
| Áudio | Web Audio + sampler próprio | controle do agendamento; o mesmo código renderiza o WAV | WAV renderizado com sinal; reprodução no Chrome |
| Relógio | AudioContext; em gravações, o próprio arquivo | um timer só acorda o agendador, não marca tempo | testes de loop; posição observada no navegador |
| Time-stretch | `preservesPitch` do navegador | suficiente para estudar; não exporta | tocado; qualidade em andamento baixo não avaliada de ouvido |
| Partitura | VexFlow 5 | desenho por nota, permite cursor próprio | visto no Chrome |
| Instrumentos | samples CC0 (FLAC) | sem VST no navegador; SFZ/SF2 não são carregados | altura de cada sample medida com pYIN |
| Análise | librosa 1.1 (Python 3.14) | instalou e rodou | clipe sintético: BPM, tom e acordes corretos |
| Dados | localStorage + IndexedDB + JSON | volume pequeno; sem banco | backup/restauração não testados à mão |

Não adotados agora: Tone.js (o motor próprio cobre o necessário), FastAPI/SQLite (sem necessidade), Essentia e madmom (ver pesquisa).

## Limites conhecidos
- Em gravações, a precisão depende do mapa de pulsos estimado; faixas que aceleram precisam de conferência de ouvido.
- A barra usa a latência informada pelo navegador.
- O loop de uma gravação tem um pequeno salto ao reposicionar o arquivo.
- O pacote principal tem ~1,7 MB (VexFlow); aceitável localmente.

## Ambiente de aprendizagem (`src/learn/`)
`lessons.ts` (aulas como dados e sorteio de exercícios), `theory.ts` (pauta e nomes), `Staff.tsx` (pauta em camadas), `motion.ts` (coreografia pura), `useStage.ts` (anima só o que mudou, lendo o relógio de áudio), `Lesson.tsx` e `pages.tsx`. Uma aula nova é um objeto em `lessons.ts`. O palco hoje cobre linhas, espaços, clave, referência e notas; ritmo (figuras, barras de compasso) e acordes empilhados precisarão de novas camadas nos Níveis 2 e 3.
