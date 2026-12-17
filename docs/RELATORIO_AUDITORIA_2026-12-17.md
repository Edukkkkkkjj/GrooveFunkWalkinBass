# Relatório Final — Auditoria, Correções, Design e Áudio Real — Groove Lab

**Data:** 17/12/2026  
**Projeto:** `C:\GrooveFunkWalkinBass` (`groove-lab@0.1.0`)  
**Atalho verificado:** `C:\Users\Pichau\Desktop\Groove Lab.lnk` → `iniciar.bat`  
**Endereço local:** `http://localhost:5178` (`127.0.0.1:5178`)  
**Navegador usado:** Google Chrome `159.0.8154.107`

---

## 1. O que foi testado diretamente na interface

- **Abertura pelo atalho da Área de Trabalho:** `Groove Lab.lnk` abriu `Groove Lab - Google Chrome` em `http://localhost:5178` (HTTP 200).
- **Início:** cartão "Próxima aula", barra de progresso do nível, botão "Ver a trilha completa" e alternância de tema **Noturno / Edição clara**.
- **Aprender (Níveis 1 a 10):** Trilha completa (10 níveis, 80 aulas), teste de nivelamento, navegação direta pelas **80/80 aulas** (315 passos e quizzes), verificação ao vivo de `GainNode` no `AudioContext` após mutar a linha-guia no Praticar, verificação visual das barras de 6/8 (`2.12`) e baixo ascendente (`3.8`), e ausência de erros de console React.
- **Praticar:** todas as 5 atividades, troca de BPM (`70 → 85`) e alternância entre variações confirmando **preservação do BPM**, painel *Por quê* (Mapa + Roda das quintas), botão *Silenciar a linha e tocar sozinho(a)*.
- **Laboratório:** visão avançada, partitura VexFlow (clave de fá + digitações sem corte em notas graves como `D2` / `1·C`), braço do violoncelo, mixer (6 canais), `Walking bass`, `Minha linha`, transposição (`D → G`) + `↶ Desfazer` / `↷ Refazer`, troca pelos 7 compassos (`4/4`, `3/4`, `2/4`, `5/4`, `6/8`, `12/8`, `7/8`), gravador (tratamento gracioso sem microfone), e exportações válidas de **JSON**, **MIDI** (`MThd`), **MusicXML** (`score-partwise`) e **WAV** (`RIFF`).
- **Fases e conceitos & Técnica:** 4 sub-abas (`Fases`, `Harmonia e inversões`, `Walking e groove`, `Licks`), 18 botões/exercícios nos 4 grupos de Técnica, loop, registro `Saiu limpo` liberando `+4 BPM`, e Drone.
- **Ritmos (19 ritmos):** todos os **19 cartões** testados ao vivo — **6 gravações reais (CC BY 3.0)** + **13 sequenciadores com samples reais acústicos (CC0 1.0)**, carregando 40+ arquivos `.flac` de `/library/instruments/drums/` e os 6 loops de `/library/playbacks/drums/` com HTTP 200, **0 fallback sintético**, indicador visual `.step-strip` sincronizado e seletor `100% / 75% / 50%`.
- **Biblioteca, Importar e Configurações:** busca, renomeação, exclusão com cancelar/confirmar, 6 loops acústicos na Biblioteca, 10 playbacks gravados no catálogo, importação de cifra + estimativa de tom/estilo, importação de MusicXML (`.mxl` recusado, sem `<harmony>` avisado, válido em `Bb` importado com armadura `Bb`), importação de `.groovelab.json` e tela de Configurações/backup/reset.
- **Responsividade:** 0 transbordamentos horizontais em `390×844` e `1280×820`; **0 erros de console** e **0 erros 404** (inclusive favicon resolvido).

---

## 2. O que realmente funciona

- Toda a trilha de aprendizagem (Níveis 1 a 10, 80 aulas) com áudio desacoplado do mute do mixer do Estúdio/Praticar.
- Agrupamento rítmico correto de compassos compostos (`6/8` em 2 grupos de 3 colcheias; `12/8` em 4 grupos de 3) e cálculo exato de pulso composto.
- Praticar mantendo o BPM ao alternar variações, com Mapa e Roda das quintas.
- Laboratório completo com gerador de linhas (inclusive power chords `C5` e extensões `maj9`/`maj13`/`7+5`), transposição, desfazer/refazer, graus diatônicos corretos em tons maiores e menores na Grade, e exportação JSON / MIDI / MusicXML (com `<tied>` visual) / WAV.
- Aba Ritmos com 100% de áudio real (6 loops CC BY 3.0 + 46 one-shots acústicos FLAC CC0 1.0) e visualização de pulso em tempo real.
- CRUD completo de Biblioteca (`Minhas músicas`), limpeza de blobs órfãos no IndexedDB e reimportação de `.groovelab.json`.

---

## 3. Problemas encontrados (relatório pré-correção) e correções realizadas

### Críticos corrigidos
- **C1 (Áudio mudo em Aprender após silenciar linha no Praticar/Estúdio):** criado barramento dedicado `demoBus` em `src/audio/engine.ts` independente de `gains.guia` + restauração de `defaultMix()` ao desmontar `Studio`.
- **C2 (Barras erradas em 6/8 e 12/8 e colchete duplo em tercina isolada):** corrigido `beamGroups` em `src/learn/RhythmStaff.tsx` usando unidade de `1.5` quando `view.compound` é verdadeiro e colchete simples para `t`.
- **C3 (Crash ~1/3 das vezes no quiz da Aula 9.11):** adicionada 3ª célula em `src/learn/ritmos.ts` e proteção por tamanho real em `which()` (`src/learn/level2.ts`).
- **C4 (`parseChord` apagando extensões `maj9`/`maj13` e rejeitando `7+5`):** corrigido em `src/core/music.ts`, restaurando o contraste real `Cmaj7` vs `Cmaj9` na Aula 7.6.
- **C5 (Crash de power chord `C5` no gerador e erro de `analyzeBass('C5/G')`):** corrigidos `third()`, `fifth()` e `analyzeBass()` por papel de grau em `src/core/music.ts`.
- **C6 (Erro factual `Dm7/C = C6` na Aula 7.5):** corrigido para o par real `Am7/C = C6` em `src/learn/level7.ts`.
- **C7 (Erro teórico na Aula 2.10 sobre `s e s`):** corrigido texto para `"começa no 'i' (segunda semicolcheia)"` e removida sintaxe interna `(sr)`/`(e~e)` em `src/learn/solfejo.ts`.
- **C8 (`▶ Reproduzir` em 6/8 e 12/8 sem `sounds` tocando em 3/4):** passado `time: step.staff.time` no fallback em `src/learn/Lesson.tsx`.
- **C9 (Aba Ritmos: Ijexá em 6/8 chamado de "ternário", código `q. e e e` exposto e BPM composto errado):** Ijexá corrigido para `2/4`, removida notação interna crua e corrigido `stepSeconds()` para pulso composto em `src/core/rhythms.ts` (e `src/learn/ritmos.ts`).

### Altos e Médios corrigidos
- **A1 (58 erros React de chaves duplicadas em `LessonStage`):** separadas chaves `lead-${index}` e `tap-${index}` em `src/learn/Lesson.tsx` → **0 erros de console**.
- **A2 (Quiz `entryQ` da Aula 2.8 com resposta trivial "no 1" e "vale 0 tempos"):** ajustado para perguntar pela nota logo após a pausa de colcheia em `src/learn/solfejo.ts`.
- **A3 (Inconsistências texto/pauta/áudio nas aulas 1.4, 2.5, 5.2, 5.4, 5.5, 5.6, 6.4, 6.5, 8.5, 8.6, 9.2, 9.5, 9.6, 9.8, 9.11, 9.14, 10.1, 10.2, 10.3, 10.6):** todas corrigidas nos respectivos arquivos de `src/learn/`.
- **A4 (Graus rápidos da Grade errados em tons menores):** adicionados graus diatônicos menores (`i, ii°, III, iv, v, V7, VI, VII`) em `src/ui/Grid.tsx`.
- **A5 (`positionLabel` imprimindo `+480 ticks` em 6/8 e 12/8):** adicionada formatação `"la"` / `"li"` em `src/core/music.ts`.
- **A6 e A7 (Importação):** adicionada reimportação de `.groovelab.json`, campo `BPM` no card de cifra, isolamento da importação de áudio (sem herdar tom/estilo da cifra acima) e melhorias no MusicXML (`<forward>`, `.trim()`, `<sound tempo>`, `meter` real em `suggestStyle`) em `src/ui/pages.tsx`.
- **A8 (Sincronia com gravação):** corrigido atraso da contagem inicial (`lead * 1000`) e atualização de `media.playbackRate` no `+BPM por volta` em `src/audio/engine.ts`.
- **A9 (Vazamento de microfone e `ObjectURL`):** limpeza no unmount do `Recorder` e revogação/estabilização de `ObjectURL` ao ajustar offset/shiftBeats em `src/ui/Studio.tsx`.
- **A10 (Corte inferior na partitura VexFlow e cursor em compasso composto):** aumentado `lineH` para `172` com margem inferior, `StaveTie` seguro em quebras de linha e cursor usando `beatTicks(meter)` em `src/ui/Score.tsx`.
- **M1–M10 e B1–B4:** baixo ascendente na Aula 3.8 (`src/learn/level3.ts`), loop exato de 16 semínimas no exercício `e3` (`src/data/bases.ts`), MusicXML com `<tied>` e `sus2`/`6` (`src/core/export.ts`), `%` multi-acorde e `ignored` em `src/core/cifra.ts`, `Lento (70%)` não cumulativo em importadas, levada `bossa` com `rim` e bumbo característico em `src/core/backing.ts`, enarmonia de `Licks` e cleanup de preview em `Harmony`/`Licks`, rotação de caminho curto em `Wheel.tsx`, limpeza de áudio no IndexedDB ao apagar projeto (`deleteAudio` em `src/ui/store.ts`), favicon SVG em `index.html`.

### Renovação visual e Áudio real nos Ritmos
- **Design editorial (`src/styles.css`, `src/App.tsx`, `index.html`):** tema **Noturno** padrão (carvão `#14120F`, azul-noite `#0F1A22`, creme `#F2EBDD`, laranja queimado `#C56A2E`, névoa sutil nas bordas inferiores e grade de assinatura de 20px dissolvida nas 4 bordas atrás do bloco principal) + alternador para **Edição clara** (`#F2EBDD` com tinta `#2A2620`), tipografia serifada (`Cormorant Garamond`) + sans-serif limpa (`Plus Jakarta Sans`), pautas em papel creme editorial e `.step-strip` visual na aba Ritmos.
- **Áudio real na aba Ritmos (100% CC0 / CC BY 3.0 verificados):**
  - **6 loops reais gravados (CC BY 3.0):** Bossa nova (`drums-bossanova`), Funk (`drums-keeprunning`), Jazz (`drums-jazztaketwo`), Big band (`drums-bigband`), **Reggae** (`drums-reggae`, Lote 2 cortado em 8 compassos exatos) e **Disco** (`drums-house`, Lote 2 cortado em 4 compassos exatos).
  - **13 ritmos com sequenciador de samples reais acústicos (CC0 1.0):** 46 one-shots FLAC (23 peças × 2 round-robins) de **Virtuosity Drums** e **VSCO 2 CE** em `library/instruments/drums/` (gerados por `scripts/fetch_drums.py`, registrados em `library/metadata/licenses.json` com cópias locais dos `LICENSE`), com dinâmica real, micro-humanização orgânica e preservação de timbre em 100%, 75% e 50%.

---

## 4. O que precisa de validação humana

- **Escuta de ouvido (timbre e equilíbrio):** conferir os novos 13 ritmos de samples reais (especialmente Samba, Samba-reggae, Baião, Xote, Maracatu, Ijexá e Afrobeat) e os 2 loops importados do Lote 2 (`drums-reggae` e `drums-house`) em fones ou caixas reais.
- **Aproximações de percussão brasileira:** como registrado em `docs/PENDENCIAS.md`, tamborim, surdo, zabumba e atabaque usam peças acústicas aproximadas de kits CC0 (ex.: timbal/mallet/conga); um percussionista deve validar se soam didáticos o suficiente para o ouvido.
- **Microfone físico:** testar ao vivo o gravador do Laboratório e o afinador da aba Técnica com o violoncelo real.
- **Timbre do arco (`BOW_TONE`) e gravações do Lote 1/2 (`Just Foolish`, `Winter Fusion`):** seguem pendentes de validação humana de ouvido conforme `docs/PENDENCIAS.md`.

---

## 5. Resultado dos testes, typecheck e build

- `npx tsc --noEmit`: **0 erros** (exit code 0).
- `npm test` (Vitest 5.1.2): **9 arquivos, 177/177 testes passando** (inclui 9 novos testes de regressão em `tests/audit_fixes.test.ts` e validação de SHA-256/licenças em `tests/ritmos.test.ts`).
- `npm run build`: **sucesso** (`dist/index.html` 1,18 kB, CSS 20,58 kB, JS 1.945,89 kB; aviso conhecido do Vite sobre chunk > 500 kB devido ao VexFlow).

---

## 6. Backup e estado do progresso de aprendizagem

- **Backup verificável criado:** `C:\GrooveFunkWalkinBass\backups\groovelab-backup-2026-12-17.json` (9.945 bytes, formato nativo restaurável em `Configurações › Restaurar`, ignorado no Git via `.gitignore`).
- **Dados confirmados no backup e preservados no seu Chrome (`http://localhost:5178`):**
  - `groovelab.projects`: **preservado intacto** — contém seu projeto salvo **`Love Theory`** (`id: imp-1797484244199`, tom `Bbm`, 98 compassos, 90 BPM).
  - `groovelab.progress`: **preservado intacto** (`mod1-re`, fase 1, 0 repetições, `done: []`).
  - `groovelab.theme`: **preservado** (`"dark"`).
  - IndexedDB `groovelab`: sem arquivos de áudio importados cadastrados.
- **Estado do progresso de aulas (`groovelab.lessons`):** na leitura verificada do perfil `Default` do Chrome (`http://localhost:5178`), a chave `groovelab.lessons` já se encontrava removida/zerada (`tombstone`, `done: []`). Nenhum arquivo binário do Chrome em execução foi alterado à força (para evitar risco de corrupção do perfil); além disso, foi adicionado o botão seguro **"Zerar somente progresso das aulas"** em **Configurações**, que altera exclusivamente `groovelab.lessons` via Web Storage API preservando integralmente projetos e biblioteca.
