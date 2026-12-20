# Onde paramos (20/12/2026)

## Correção Definitiva dos Playbacks Gravados — 404 no Pages, Player Assíncrono, Schema v2 e `multiMeasureRest` (20/12)
- **Correção do HTTP 404 no GitHub Pages (`.gitignore`, `.github/workflows/deploy.yml`, `scripts/verify_playbacks_bundle.mjs`, `src/core/playbackV2.ts`):**
  - Liberadas no `.gitignore` exclusivamente as 10 faixas licenciadas do catálogo (`CC0`, `CC BY 3.0`, `CC BY-SA 4.0`) e os 6 loops de bateria acústica (`CC BY 3.0`), mantendo arquivos brutos e `library/inbox/` ignorados.
  - Workflow `.github/workflows/deploy.yml` passa a empacotar `library/playbacks/` em `dist/library/playbacks/` e executar `node scripts/verify_playbacks_bundle.mjs dist/library` (falhando o deploy se qualquer faixa/loop estiver ausente ou com `sha256` divergente).
  - Resolução normalizada de URLs (`resolveLibraryUrl`) aplicada em `Studio.tsx`, `pages.tsx` e `Ritmos.tsx` compatível com `/` (local) e `/GrooveFunkWalkinBass/` (GitHub Pages).
- **Máquina de estados assíncrona segura no player (`src/core/playbackV2.ts`, `src/audio/engine.ts`, `src/ui/Studio.tsx`):**
  - `MediaPlaybackController` cobre `idle`, `loading`, `playing`, `paused` e `error`, aguardando `loadedmetadata`/`canplay`, `seeked` e resolução de `await media.play()` com token de cancelamento para pausas, trocas de faixa e loops sem race conditions.
  - Em caso de 404 / `MediaError` / rejeição de `play()`, interrompe o metrônomo, reverte o botão imediatamente para **`▶ Tocar`** e exibe mensagem clara de erro ao usuário (nunca mais trava em `⏸ Pausar` com cursor congelado).
- **Schema v2, dados reais auditados e pausa de múltiplos compassos (`library/metadata/catalog.json`, `src/core/project.ts`, `src/ui/MultiMeasureRestBanner.tsx`, `src/ui/Studio.tsx`, `src/ui/pages.tsx`):**
  - Adicionados em todas as 10 faixas os campos `audioOffsetSec`, `leadingSilenceSec`, `anacrusisSec`, `introBars`, `multiMeasureRest`, `sections` e `tempoMap` (`constant` com `stableSegments` vs `variable` preservando curvas reais sem avisos falsos nas faixas constantes).
  - **Just Foolish:** compensados os 2 compassos (`6,857 s`) de silêncio inicial, removidos acordes fictícios `Db7`/`Bmaj7` sobre silêncio e corrigida a seção B (`G`/`Dm7`).
  - **Winter Fusion (Instrumental):** grade ancorada em `0,600 s` (anacruse de bateria `0,439 s`, entrada de baixo/banda no compasso 2 em `2,395 s`), pausa de introdução de 1 compasso e harmonia real `Bm` (`Bm7`/`Em7`).
  - **Exibição visual de `multiMeasureRest`:** novo `MultiMeasureRestBanner` no Estúdio exibindo barra musical numerada `[ N ] compassos de espera · cue`, contagem regressiva ao vivo em compassos/tempos e seção ativa.
- **Testes e validação:** **337 testes passando em 30 arquivos** (`tests/playbacks_v2.test.ts` + suíte completa), `npx tsc --noEmit`, `npm run build` e `scripts/verify_playbacks_bundle.mjs` verdes.

## Tela "Início" como Hub Inteligente por Instrumento (20/12)
- **Hub "Início" (`src/ui/HomeHub.tsx`, `src/App.tsx`, `src/styles.css`):**
  - Clicar em **`Início`** ou abrir o aplicativo abre o Hub (nunca mais redireciona direto para a Aula 1.1), mantendo o foco exclusivo no Clube de Jazz quando **`Treino Livre`** estiver marcado.
  - Seletor visual **"O que você toca?"** no topo com os 9 instrumentos (`Violoncelo`, `Contrabaixo`, `Trompete`, `Trombone`, `Saxofone`, `Bateria`, `Teclado / Piano`, `Guitarra`, `Voz`), check visual (`✓`) no perfil ativo e sincronização instantânea dos cartões de módulos e dos botões da barra superior.
- **Matriz de módulos por instrumento (`src/core/userProfile.ts`):**
  - **Violoncelo:** `Aprender` (com atalho **"Continuar lição" / "Continuar de onde parei"**), `Praticar`, `Laboratório`, `Canto`, `Ritmos` e `Clube de Jazz`.
  - **Contrabaixo:** `Clube de Jazz`, `Laboratório` (Walking Bass), `Praticar` e `Ritmos`.
  - **Voz:** `Canto` (em destaque), `Clube de Jazz` e `Ritmos`.
  - **Bateria:** `Clube de Jazz` e `Ritmos`.
  - **Trompete, Trombone, Saxofone, Teclado/Piano e Guitarra:** `Clube de Jazz` (em destaque), `Laboratório` e `Ritmos`.
- **Continuar de onde parei (`src/core/userProfile.ts`, `src/learn/pages.tsx`, `src/App.tsx`):**
  - Salva o ID da última lição aberta em `Aprender` (`groovelab.lastLessonId`), gravando em `localStorage` **somente se o consentimento local estiver `granted`** (em `denied`/pendente mantém apenas em memória na sessão).
  - Clicar em **"Continuar lição"** no Hub ou reabrir `Aprender` retoma a última lição em andamento em vez de voltar à Aula 1.1.
- **Testes e validação:** **331 testes passando em 29 arquivos** (`tests/home_hub.test.ts` + suíte completa), `npx tsc --noEmit` e `npm run build` verdes.

## Tour Interativo com Spotlight no Clube de Jazz (20/12)
- **Módulo de lógica e componente Spotlight (`src/core/jazzTour.ts`, `src/ui/JazzClubTour.tsx`, `src/styles.css`):**
  - Camada guiada passo a passo que escurece o fundo sem apagá-lo (`box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.68)` + contorno luminoso suave) destacando exclusivamente o controle atual via `getBoundingClientRect()`, com `scrollIntoView({ block: 'center', behavior: 'smooth' })` quando fora da tela e reposicionamento automático em `resize`, `scroll` e `ResizeObserver` (desktop e mobile `390×844`, respeitando `prefers-reduced-motion`).
  - Cartão flutuante com contador (`1 / 7` até `7 / 7`), descrição funcional + bloco **Quando usar** por estilo musical, pontos clicáveis de progresso, botões **`Anterior`**, **`Próximo`** / **`Concluir`**, **`Pular tour`** e navegação por teclado (`←` / `→` e `Esc`), com fallback centralizado caso algum elemento-alvo esteja desmontado.
- **Integração e consentimento local (`src/ui/JazzClub.tsx`, `src/ui/JazzRecorder.tsx`):**
  - Atributos `data-tour` nos 7 controles reais: Barra de Transporte (`transport`), Níveis 1 a 4 (`level-1`..`level-4`), Mesa de Som (`mixer`) e Gravador de Sessão & Exportação (`recorder`).
  - Abertura automática na **primeira visita** ao Clube de Jazz, gravando `groove_lab_jazz_tour_seen` no `localStorage` **somente quando o consentimento local está `granted`** (em `undecided`/`denied`, mantém apenas em memória na sessão atual).
  - Botão discreto e fixo no topo do Clube de Jazz (**`? Dica / Tour`**) para reabrir o tutorial a qualquer momento.
- **Testes e validação:** **327 testes passando em 28 arquivos** (`tests/jazz_tour.test.ts` + suíte completa), `npx tsc --noEmit` e `npm run build` verdes.

## Correções da Auditoria — Parte 1 (10 Achados) e Parte 2 (Biblioteca, Lições e Visual/Mobile) (20/12)
- **Auditoria Parte 1 (10 achados — Consentimento, Nível 4 / Piano Roll e UX):**
  1. **Salvamento manual de 1 take sem alterar consentimento global (`src/ui/JazzRecorder.tsx`):** salvar manualmente um take no IndexedDB quando o consentimento está `denied` salva apenas aquele take sem alterar o estado global para `granted`.
  2. **Tema claro/escuro respeitando consentimento (`src/core/userProfile.ts`, `src/App.tsx`):** `canPersistUiPreference` só grava o tema no `localStorage` quando o consentimento está `granted` (em `undecided`/`denied`, mantém apenas em memória).
  3. **Importação de canal `piano_roll` em Configurações (`src/core/exportImport.ts`, `src/ui/pages.tsx`, `src/ui/JazzClub.tsx`):** `applyExportBundleToStorage` aplica e persiste o canal importado no tema correspondente (sem mutar os 4 temas de fábrica), sincroniza com o `jazzEngine` ativo e só exibe sucesso após atualização confirmada.
  4. **`LH_BASS_FALLBACK` ativo no Nível 4 (`src/audio/jazzEngine.ts`):** quando o baixo virtual está mutado e o usuário não toca baixo/violoncelo, a mão esquerda grave do teclado (`< MIDI 52`, HPF `40 Hz`) entra no plano do Nível 4 igual ao Nível 3.
  5. **Dinâmica real de `accent` e `ghost` na Bateria (`src/core/pianoRoll.ts`, `src/audio/jazzEngine.ts`):** `effectiveDrumMidiVelocity` aplica multiplicador real (`accent × 1.25` até `127`; `ghost × 0.45`, mínimo `20`) no playback e no preview.
  6. **Padrões Gospel no Piano Roll (`src/core/pianoRoll.ts`):** temas `style: 'gospel'` materializam padrões Gospel (teclado, bateria e punches de sopros) ao abrir o Nível 4.
  7. **Barra `.jazz-sticky-bar` sem cobrir `<nav>` (`src/styles.css`):** `nav` em `z-index: 40`, `.jazz-sticky-bar` em `z-index: 15` abaixo de `--sticky-offset` (e `position: static` em mobile `<= 680px`).
  8. **Toque vs. rolagem no Piano Roll mobile (`src/ui/JazzPianoRoll.tsx`):** criação de nota em célula vazia exige toque curto sem arrasto (`< 8 px` entre `pointerdown` e `pointerup`).
  9. **Acompanhamento do cursor (`Seguir cursor`) no Piano Roll (`src/ui/JazzPianoRoll.tsx`):** toggle ligado por padrão que acompanha o cursor laranja suavemente e pausa ao rolar manualmente.
  10. **Título transposto sem ambiguidade (`src/core/jazzCustomThemes.ts`, `src/ui/JazzClub.tsx`):** `formatThemeBannerTitle` exibe `Blues de Jazz · Tom: Bb (original: F)` ao transpor e evita duplicação quando no tom original.
- **Auditoria Parte 2 (Biblioteca/Laboratório, Lições/Canto/Técnica e Visual/Animações/Mobile):**
  - **Biblioteca & Laboratório (`src/core/project.ts`, `src/core/backing.ts`, `src/core/generator.ts`, `src/ui/Grid.tsx`, `src/ui/Studio.tsx`, `src/ui/pages.tsx`):**
    - `buildRecordingAlignment` detecta compasso (`3/4`, `6/8`) e tom de gravações (ex.: `Jazz à 3 temps - Bb`), mapeia acordes pelos timestamps reais (`c.time` + `beats`) e alerta compassos/tom de baixa confiança ou divergência ao transpor.
    - `transposeProject` preserva e transpõe `pins` e `myLine` dentro da tessitura do violoncelo (`C2–A4`); `prunePinsForChordEdit` preserva `pins` nos compassos cuja cifra não mudou.
    - Arranjo com **Entrada gradual** (`introMode: 'gradual' | 'direto'`) nos 2 primeiros compassos, **Valsa Jazz 3/4** e **6/8 composto** reais em `backing.ts`, e condução sem saltos > 1 oitava (`13–19 st`) em `generator.ts`.
  - **Lições, Canto & Técnica (`src/learn/level6.ts`, `src/learn/level10.ts`, `src/learn/lessons.ts`, `src/learn/Lesson.tsx`, `src/learn/ritmos.ts`, `src/learn/solfejo.ts`, `src/core/vocal.ts`, `src/ui/pages.tsx`):**
    - `walkBar` (`level6.ts`) conduz pelo grave quando a fundamental seguinte está abaixo (eliminando o salto de 15 semitons `G3 → E2` em `C → F` e `D → G`).
    - Lição `10.1` com 100% dos 3 exemplos dentro de `lineFits` (e `cerco` explicado como variação cromática); lição `10.3` com antecipação real de Fá em `at: 3.5, dur: 1.5` ligada sobre o tempo 1 sem re-atacar; lição `10.4` esclarecida como exercício simplificado.
    - Lição `9.13` com células audíveis em `6/8`, `12/8` e `4/4` (backbeat 2 e 4); lição `2.12` e `TapExercise` exibindo unidade explícita `♩.` em compassos compostos; `vocal.ts` explicitando registros como guias pedagógicos aproximados; Técnica (`pages.tsx`) fazendo clamp `[30, 240]` no `log()`.
  - **Animações, Visual e Mobile `390×844` (`src/App.tsx`, `src/ui/Fingerboard.tsx`, `src/ui/pages.tsx`, `src/ui/Studio.tsx`, `src/styles.css`):**
    - Cabeçalho mobile colapsável (`☰ Menu`), eliminação de overflow horizontal (`overflow-x: clip`, `min-width: 0`, `overflow-wrap: anywhere`), créditos/licenças recolhíveis (`<details className="attr-details">`) na Biblioteca, área de toque ampliada (`.dot-hit`) no `Fingerboard`, leitura textual do pulso (`Comp. X · Tempo Y`) no Estúdio e cobertura completa de `@media (prefers-reduced-motion: reduce)`.
- **Testes e validação:** **321 testes passando em 27 arquivos** (`tests/audit_parte1.test.ts` + `tests/audit_parte2.test.ts` + suíte completa), `npx tsc --noEmit` e `npm run build` verdes.

## Exportação e Importação (.json) de Todas as Customizações (20/12)
- **Módulo versionado e validado (`src/core/exportImport.ts`):**
  - Envelope `GrooveLabExportBundle` (`app: 'groove-lab'`, `schemaVersion: 1`, `exportedAt` ISO, `scope: 'full' | 'theme' | 'piano_roll' | 'spotlight' | 'mixer_profile'`, `payload`).
  - Validação e sanitização estrita na importação (`parseExportBundle`, `applyExportBundleToStorage`): rejeita JSON inválido, `app` ou `schemaVersion` incompatíveis, sanitiza tessitura MIDI, `scoop < E4` no Trompete, `bars (4..64)`, `velocity (1..127)`, `pan`, `volume`, `latencyOffsetMs (-150..+150)` e **protege os 4 temas originais de fábrica** (reatribuindo ID personalizado se um arquivo tentar usar ID de fábrica).
  - Persistência auxiliar em `localStorage` para fila do Passa a Bola (`groovelab.spotlightConfig`), Mesa de Som (`groovelab.mixerState`) e compensação de latência (`groovelab.latencyOffsetMs`).
- **Integração na UI (`src/ui/JazzClub.tsx`, `src/ui/JazzPianoRoll.tsx`, `src/ui/JazzRecorder.tsx`, `src/ui/pages.tsx`, `src/App.tsx`):**
  - **Configurações:** **Exportar Tudo (.json)**, **Exportar Perfil & Mixer (.json)** e **Importar (.json)** (aceita qualquer um dos 5 escopos e aplica ao vivo).
  - **Clube de Jazz:** **Exportar fila (.json)** no Nível 1 (Passa a Bola), **Exportar tema (.json)** no Nível 3 (Grade & Solos), **Exportar canal (.json)** no Nível 4 (Piano Roll), **Exportar Mixer (.json)** na Mesa de Som e **Importar (.json)** com aplicação imediata no motor e `localStorage`.
- **Testes e validação:** 305 testes passando em 25 arquivos (`tests/export_import.test.ts` + suíte completa), `npx tsc --noEmit` e `npm run build` verdes.

## Correção Crítica do Nível 4 — Piano Roll como Fonte Única de Verdade no Áudio (20/12)
- **Sincronia 1:1 entre Piano Roll e `jazzEngine` (`src/core/pianoRoll.ts`, `src/audio/jazzEngine.ts`):**
  - Unificado o seed determinístico (`PIANO_ROLL_BASE_SEED = 1`) e o fluxo de eventos: no **Nível 4**, `buildPlanForChorus` gera os eventos de todos os 7 canais diretamente de `getEffectivePianoRollNotes` (`buildPianoRollPlaybackEvents(..., { includeAllDefaults: true })`), garantindo que o *comping* sincopado real do piano/guitarra, as frases de trompete/trombone/sax, o *walking bass* e a bateria exibidos no Piano Roll sejam 1:1 os mesmos eventos disparados pelo `AudioContext`.
  - Corrigido o closure estático de `theme` em `this.sched.onBoundary` (agora lê sempre a referência viva `this.theme` e atualiza `loopEnd`), além de re-agendar imediatamente ao trocar de nível (`setControlLevel`) ou editar/mover/redimensionar notas ao vivo (`updateThemeLive`) sem precisar dar Stop e Play.
  - Desligado 100% o `SpotlightEngine` e filtros de alternância/cap de fundo no Nível 4: qualquer canal não explicitamente mutado na Mesa de Som com notas no Piano Roll soa na íntegra (com indicador visual e botão de ativação rápida em `src/ui/JazzPianoRoll.tsx` se estiver mudo na Mesa de Som).
- **Compassos dinâmicos até 64 compassos (`src/ui/JazzPianoRoll.tsx`, `src/ui/JazzClub.tsx`):**
  - Adicionados controles **`+ 4 compassos`** / **`− 4 compassos`** direto no Piano Roll (até `MAX_JAZZ_THEME_BARS = 64`), com timeline e cabeçalho de cifras dinâmicos acompanhando todo o tamanho do tema sem truncamento.
- **Testes e validação:** 301 testes passando em 24 arquivos (`tests/piano_roll.test.ts` ampliado para 9 testes cobrindo sincronia 1:1, edição ao vivo sem silenciamento e 64 compassos), `npx tsc --noEmit` e `npm run build` verdes.

## Nível 4 · Piano Roll Interativo (Estilo FL Studio) no Clube de Jazz (20/12)
- **Modelo puro de dados (`src/core/pianoRoll.ts`):**
  - Estrutura `PianoRollNote` (`id`, `channel`, `midi` em concert pitch `C4 = 60`, `startBeat`, `durationBeats`, `velocity 1–127`, `articulation` e `slideToMidi`) com operações puras de criação, movimentação com *snap* (`2`, `1`, `0.5`, `0.25`), redimensionamento, atualização e remoção.
  - Trava de tessitura MIDI nos 7 canais (incluindo Piano `>= 52`, Trompete bloqueando `scoop < E4`, 9 peças de bateria GM) e validação física de `slideToMidi` no Trombone via `isValidTromboneSlide` com aviso visual quando cruza parcial.
  - **Pré-preenchimento automático musical (`generateDefaultPianoRollChannel`):** nunca abre vazio — materializa imediatamente frases idiomáticas de Trompete/Trombone/Sax, *comping* de Teclado/Guitarra, *walking bass* ou bateria jazz a partir do tema atual, com restauração em 1 clique (**"Restaurar padrão do canal"**).
- **Interface interativa estilo FL Studio (`src/ui/JazzPianoRoll.tsx`, `src/ui/JazzClub.tsx`, `src/styles.css`):**
  - Seletor dos 7 canais no topo, barra lateral de teclas com destaque da tessitura recomendada, *snap* (`2` Mínima, `1` Semínima, `0.5` Colcheia, `0.25` Semicolcheia), zoom e scroll horizontal fluido até **64 compassos** com cifras no cabeçalho.
  - Interações diretas (mouse + toque): clicar cria nota com preview curto no timbre real do instrumento; arrastar move (horizontal com *snap*, vertical com trava de tessitura e destaque na barra lateral); borda direita redimensiona duração; botão **◢ Slide** desenha rampa diagonal SVG até `slideToMidi`; inspetor de `velocity`, `articulation`, `slideToMidi` e `Excluir` (ou clique direito / duplo clique); cursor laranja ao vivo sincronizado ao `AudioContext.currentTime`.
- **Motor de áudio e persistência (`src/audio/jazzEngine.ts`, `src/core/jazzCustomThemes.ts`, `src/data/jazzClub.ts`):**
  - Prioridade automática por canal editado no Piano Roll no relógio único (com swing dinâmico por BPM nas subdivisões `0.5`, articulações e rampa suave de pitch/portamento em `slideToMidi`), mantendo os demais canais tocando normalmente pela banda.
  - Persistência de `pianoRollNotes` em temas personalizados no `localStorage` (com suporte a transposição e corte de compassos), preservando intactos os 4 temas originais, o Ambiente do Clube, os Níveis 1–3, o motor melódico e o gravador do Marco 2.
- **Testes e validação:** 298 testes passando em 24 arquivos (`tests/piano_roll.test.ts` + suíte completa), `npx tsc --noEmit` e `npm run build` verdes.

## Motor Melódico de Jazz Definitivo — Gramática Melódica, Identidade Física dos Sopros e 3 Modelos de Background (20/12)
- **Gramática Melódica Real (`src/core/melodicGrammar.ts`, `src/core/symbolicBlocks.ts`):**
  - **Esqueleto de Notas-Guia (`resolveGuideToneStep`):** resoluções por semitom entre 3ª e 7ª nas trocas de acorde (`C → B`, `F → E`, `Eb → D`, `A → Ab`) em tempos fortes ou antecipações de `0.5` tempo.
  - **Enclosures (`buildEnclosure`):** cercamentos clássicos (`acima diatônico + abaixo cromático → alvo`, ex.: `C → Bb → B` em `G7`, `F → Eb → E` em `Cmaj7`) aplicados em ~1/3 dos pousos em notas-guia.
  - **Alinhamento Bebop (Barry Harris / David Baker):** `>= 80%` dos tempos fortes em notas do acorde ou cores (`9, 13`), com notas de passagem cromáticas nos contratempos (`"e"`).
  - **Fim da "Síndrome do Tempo 1" + Respiração:** `>= 45–50%` das frases de solo começam fora do `beat 0.0` (`0.5`, `1.5`, `3.5`) sem jamais repetir a posição inicial de duas frases consecutivas; no máximo 5–6 notas seguidas por grau conjunto na mesma direção; `>= 20%` de silêncio/respiração por bloco de 4 compassos; fechamento em nota do acorde (`1, 3, 5, 7`) em tempo forte com duração `>= 1.0` tempo + pausa.
- **Identidade Física e DSP por Instrumento (`src/core/hornArticulation.ts`, `src/audio/jazzEngine.ts`):**
  - **Trombone:** validador físico de slide contínuo (`isValidTromboneSlide`, harmônicos da 1ª posição `[46, 53, 58, 62, 65, 70]`), fallback automático para lip slur limpo quando inválido, `scoop` de `2–3` semitons em `80–150 ms`, `slide_to` (~`100 ms`), `fall`, frases cantáveis (`>= 35%` com `dur >= 1.0` tempo) e saltos expressivos de `4ª / 5ª / 6ª`.
  - **Sax Tenor:** linhas swingadas com arpejos `3-5-7-9`, inflexões de blues (`b3 → 3`), `10–20%` de `ghost` notes reais no contratempo antes de acentos (`vel 25–45` + abafamento transitório no filtro low-pass) e vibrato tardio (`vib_late`: `~5 Hz`, `±25 cents` após `55–60%` em notas `>= 1.5` tempos).
  - **Trompete:** motivos rítmicos curtos (2–4 notas), notas repetidas no mesmo pitch com contraste obrigatório `>= 10` pontos (`scoop → staccato → marcato`), `scoop` fisicamente bloqueado abaixo de `E4` (`MIDI 64`) e `fall` sustentando metade da nota com queda de `~4` semitons nos últimos `0.4` tempos + decrescendo.
- **Três Modelos Coerentes de Background (`buildHornBackgroundComping` em `src/data/jazzClub.ts` + `src/audio/jazzEngine.ts`):**
  - Um modelo coerente por ciclo, máximo 2 sopros ativos simultaneamente em `BACKGROUND` (exceto `Naipe Cheio / Tutti`), `velocity <= solista - 15` e voicings 100% sem fundamental (*rootless*):
  - **`PAD`:** pads de notas-guia (2–4 tempos) caminhando por semitom com `swell` e DSP de `fp_swell` (ataque nítido → recuo para `~55%` em `0.25` tempo → crescendo suave).
  - **`PUNCH`:** ataques curtos `staccato` (~45% gate) nos contratempos (`1.5`, `3.5`) / Charleston (`0.0`, `1.5`) com antecipações harmônicas no `"e"` do 4 (`3.5`).
  - **`RIFF`:** motivo Count Basie / Blues de 2 compassos (`5 → 5 → b7 → 3 → 5`) com `>= 45%` de silêncio e **"Regra do Três"** (variação de remate na 3ª/4ª repetição).
- **Preservados intactos:** Ambiente do Clube, Nível 2 (acompanhamento gradativo sem solo virtual) e relógio único (`AudioContext.currentTime` com lookahead).
- **Testes e validação:** 292 testes passando em 23 arquivos (`tests/melodic_grammar.test.ts` + suíte completa), `npx tsc --noEmit` e `npm run build` verdes.

## Correção do Nível 2 (Banda Gradativa — Só o Usuário Sola) e Presença/Solos de Trombone e Sax Tenor (20/12)
- **Nível 2 redefinido (`src/core/arrangementEngine.ts`, `src/audio/jazzEngine.ts`, `src/ui/JazzClub.tsx`):**
  - `SpotlightEngine` fica **100% desligado** no Nível 2 — nenhum instrumento virtual entra em `SOLO` (apenas o usuário sola; todos os canais ativos tocam exclusivamente em `COMP` / `BACKGROUND`).
  - **Sem auto-mute forçado no Nível 2:** escolher presets ou trocar perfil no Nível 2 não muta automaticamente o instrumento do usuário, dando autonomia total na Mesa de Som.
  - **8 presets gradativos em ordem crescente de densidade:** `Só Cozinha`, `Piano + Bateria`, `Trio Clássico`, `Cozinha + Trombone`, `Cozinha + Sax Tenor`, `Cozinha + Trompete`, `Naipe Cheio (Tutti)` e `Break de Bateria`.
  - **Acompanhamento vivo `BACKGROUND` (`buildHornBackgroundComping` em `src/data/jazzClub.ts`):** acompanhamento expressivo dedicado (notas-guia, contracantos, respostas em surdina com dinâmica variada) para cada um dos 3 sopros quando ativos em `BACKGROUND`.
  - **Ambiente do Clube:** mantido 100% intacto.
- **Presença, Ducking e Frases Melódicas de Trombone e Sax Tenor (`src/core/hornArticulation.ts`, `src/core/symbolicBlocks.ts`, `src/core/instrumentEngine.ts`, `src/audio/jazzEngine.ts`):**
  - **Trombone:** removido o excesso de abafamento (low-pass dinâmico abrindo até `3,2–3,8 kHz`, presença reforçada em `1250 Hz` dentro de `800 Hz–1,8 kHz`, corpo quente em `240 Hz`, ganho de solo nivelado ao Trompete e nova articulação **`slide`** para glissandos longos de vara).
  - **Sax Tenor:** presença reforçada em `1420 Hz` (`700 Hz–2,2 kHz`), low-pass aberto até `3,95 kHz` e ganho de solo nivelado ao Trompete.
  - **Ducking do Teclado/Piano (`computeKeysDuckingScale`):** atenuação automática de **`-5,68 dB`** (faixa `-5 a -6 dB`) quando Trombone ou Sax Tenor estão em `SOLO`.
  - **Fim dos silêncios nos solos:** corrigido o passo de blocos de 2 compassos no agendador (`b += block.bars`) e enriquecidos os 4 blocos de Trombone e 4 blocos de Sax Tenor para ocuparem **`~68–73%`** do turno com frases cantáveis e **`~27–32%`** de respiração natural.
- **Testes e validação:** 281 testes passando em 22 arquivos (`tests/nivel2_horns.test.ts` + suíte completa), `npx tsc --noEmit` e `npm run build` verdes.

## Marco 2 — Perfil Multi-Instrumento, Consentimento Local, Gravação Sincronizada e Exportação WAV (20/12)
- **Perfil "O que você toca?" + Separação do Modo Violoncelo (`src/core/userProfile.ts`, `src/App.tsx`, `src/ui/pages.tsx`, `src/audio/tuner.ts`, `src/ui/JazzClub.tsx`):**
  - Seletor de instrumento no cabeçalho e em Configurações (9 perfis: `Violoncelo`, `Contrabaixo`, `Trompete`, `Trombone`, `Saxofone`, `Bateria`, `Teclado / Piano`, `Guitarra`, `Voz`), salvo localmente em `localStorage` quando permitido.
  - **Modo Violoncelo (`cello`):** mantém visíveis todas as abas/trilhas exclusivas de violoncelo (`C2–G2–D3–A3`, braço, digitação, `Aprender`, `Praticar`, `Laboratório`, `Técnica`).
  - **Outros instrumentos:** oculta abas exclusivas de violoncelo, calibra a faixa do detector YIN para a tessitura do instrumento (ou ativa foco em pulso/ataques para `Bateria`) e dispara **`HUMAN_TAKEOVER`** automaticamente no Clube de Jazz (ex.: humano no Trompete → muta Trompete virtual, liga Baixo virtual automaticamente, coloca Sax/Trombone em `BACKGROUND`).
- **Banner Discreto de Consentimento Local (`src/ui/ConsentBanner.tsx`, `src/core/userProfile.ts`):**
  - Informa claramente que preferências (`localStorage`) e gravações (`IndexedDB`) ficam **100% no dispositivo do usuário**, com botões *Permitir salvamento local* e *Recusar salvamento automático* (reconfigurável em Configurações).
- **Gravador Sincronizado + Compensação de Latência + Biblioteca IndexedDB + Exportação WAV (`src/core/recordingMath.ts`, `src/audio/recordingsDb.ts`, `src/audio/sessionRecorder.ts`, `src/ui/JazzRecorder.tsx`):**
  - Botão **● Gravar Sessão** sincronizado ao relógio único (`AudioContext.currentTime`) capturando 2 stems PCM separados (**Seu Instrumento** + **Banda** direto do master do `BandAudioGraph`).
  - Estimativa automática de latência (`outputLatency` / `baseLatency`) + controle fino manual **`-150 ms` a `+150 ms`** com alinhamento sample-accurate.
  - Painel pós-gravação: ouvir o take, regular volumes **Seu Instrumento vs. Banda**, ver feedback de afinação/pulso, renomear, salvar/apagar no **`IndexedDB`** local e exportar 100% no navegador em WAV PCM 16-bit: **Mix Completo (WAV)**, **Stem: Só Seu Instrumento (WAV)** e **Stem: Só a Banda (WAV)**.
- **Testes e validação:** 275 testes passando em 21 arquivos (`tests/marco2_profile_recorder.test.ts` + suíte completa), `npx tsc --noEmit` e `npm run build` verdes.
- **Limites honestos:** a captura PCM no gravador usa `ScriptProcessorNode` (amplamente suportado em navegadores desktop/mobile sem exigir arquivos externos de Worklet em subpaths do GitHub Pages) e depende do uso de fones de ouvido para evitar vazamento da banda no microfone; testes com microfone físico real e exportação WAV audível por humano continuam recomendados.

## Refinamento do Clube de Jazz — 4 Níveis de Controle, 64 Compassos, Pop-up de Solo e Timbre dos Metais (20/12)
- **Interface organizada em 4 Níveis de Controle exclusivos (`src/core/jazzCustomThemes.ts`, `src/ui/JazzClub.tsx`, `src/audio/jazzEngine.ts`):**
  - **Barra superior fixa (`jazz-sticky-bar`)** com Play/Parar, Tom, BPM, Velocidade, Swing dinâmico e Baixo virtual; abaixo, apenas o Nível selecionado + **Mesa de Som recolhível** (aberta automaticamente no Nível 2).
  - **Nível 1 · Passa a Bola (Automático):** `SpotlightEngine` com legenda de 1 linha (`Tempo Aberto`, `Stop-Time`, `Break Total`), fila reordenável e turnos de 4 ou 8 compassos.
  - **Nível 2 · Combinações Rápidas:** 5 presets quantizados do `ArrangementEngine` + Mesa de Som.
  - **Nível 3 · Grade de Compassos & Solos (Manual):** sem conflito com o Passa a Bola automático.
  - **Nível 4 · Piano Roll (Notas Individuais):** estruturado com estado *"Em breve"* pronto para a próxima etapa dedicada.
- **Melhorias na Grade (Nível 3) (`src/ui/JazzClubGrid.tsx`, `src/core/jazzCustomThemes.ts`, `src/core/spotlightEngine.ts`):**
  - Limite ampliado de 32 para **64 compassos** (`MAX_JAZZ_THEME_BARS = 64`), com **autopreenchimento harmônico** ao clicar em `+ 4 compassos` (copia os últimos 4 compassos resolvendo `%`, nunca deixando compassos vazios).
  - Limpeza visual (sem dropdown duplicado): seletor claro **`Aplicar ao Bloco (4 comp.)`** vs **`Compasso Único`** + botão único de solo em cada compasso abrindo **pop-up rápido** com escolha **`Manter o básico`** vs **`Personalizar acompanhamento`** (checkboxes dos instrumentos que acompanham), salvo no tema personalizado em `localStorage` (`soloAccompMap`).
- **Timbre orgânico de Trombone e Trompete (`src/core/hornArticulation.ts`, `src/audio/jazzEngine.ts`):**
  - Envelope dinâmico de filtro (`lowpassEnv`) abrindo o brilho proporcionalmente à velocity nos primeiros `30–60 ms`;
  - Corpo quente do Trombone reforçado em `180–350 Hz` (`240 Hz, +5.2 dB`), harmônicos ásperos suavizados abaixo de `2,5 kHz` (`roll-off` + `triangle` dominante) e ataque mais arredondado;
  - Transiente curto de ar/embocadura (`15–30 ms` de ruído filtrado `bandpass`) e **vibrato tardio leve** apenas em notas longas (`>= 1.5` tempos).
- **Testes e validação:** 269 testes passando em 20 arquivos (`tests/jazz_refinamento.test.ts` + suíte completa), `npx tsc --noEmit` e `npm run build` verdes.

## Ajuste do Marco 1 — Limpeza do Clube de Jazz, Grade Editável + Mapa de Solos, Tom, Treino Livre e Web MIDI (20/12)
- **Clube de Jazz unificado:** removido o palco/modo separado de "Gospel Pentecostal" de dentro do Clube de Jazz (mantendo intactos `src/ui/Ritmos.tsx`, `src/core/gospelLab.ts` e `src/core/rhythms.ts`), mantendo o **Passa a Bola** 100% integrado ao Clube de Jazz.
- **Checkbox `Treino Livre` no cabeçalho (`src/App.tsx`, `src/core/jazzCustomThemes.ts`):** salvo em `localStorage`; quando marcado, oculta as abas didáticas (`Aprender`, `Canto`, `Praticar`) e deixa visível apenas o **Clube de Jazz**, com retorno em 1 clique.
- **Transposição + Rodízio Livre (4 ou 8 compassos) (`src/core/jazzCustomThemes.ts`, `src/core/spotlightEngine.ts`, `src/core/symbolicBlocks.ts`):**
  - Seletor de tonalidade (12 tons) transpondo todos os 4 temas originais e temas personalizados em tempo real sem mutar os originais.
  - Rodízio personalizável com inclusão, remoção e reordenação livre (`←`/`→`) de qualquer músico (`Aluno`, `Trompete`, `Trombone`, `Sax`, `Piano`, `Guitarra`, `Baixo`, `Bateria`), blocos simbólicos de solo Jazz para Piano/Guitarra/Baixo e duração configurável de **4 ou 8 compassos** (em 8 compassos, cozinha/acompanhantes — baixo e contratempos leves de trombone — entram sutilmente na 2ª metade a partir do compasso 5).
- **Grade de Compassos Editável + Mapa de Solos + Temas Personalizados (`src/ui/JazzClubGrid.tsx`, `src/core/jazzCustomThemes.ts`):**
  - Reaproveita o padrão visual e cursor laranja (`.cell.now`) da Grade do Laboratório sincronizado ao relógio único de áudio.
  - Editar acordes, `+ 4 compassos / − 4 compassos`, **Salvar como personalizado** (cópia em `localStorage` preservando os 4 temas originais) e **`+ Novo Tema`** do zero.
  - **Mapa de Solos por compasso/bloco:** marcação direta na grade com troca automática de solista sincronizada ao cursor laranja, preservando a intervenção ao vivo via presets ou Passa a Bola.
- **Entrada de Teclado MIDI (Web MIDI API opcional) (`src/audio/midiInput.ts`, `src/core/midiChordDetect.ts`):** fallback silencioso em navegadores sem suporte; toca ao vivo no timbre de teclado/piano do motor e captura cifras de acordes tocados diretamente na célula selecionada da grade (estilo Piano Roll).
- **Testes e validação:** 263 testes passando em 19 arquivos (`tests/jazz_ajuste_marco1.test.ts` + suíte completa), `npx tsc --noEmit` e `npm run build` verdes.

## Marco 1 — Banda Independente (7 Canais), Presets ao Vivo e "Passa a Bola" (Jazz & Gospel) (20/12)
- **Arquitetura em 3 camadas puras + grafo Web Audio:**
  - **`InstrumentEngine` (`src/core/instrumentEngine.ts`, `src/audio/bandGraph.ts`):** 7 canais independentes (`trumpet`, `trombone`, `sax`, `keys`, `guitar`, `bass`, `drums`) com `GainNode` + `BiquadFilterNode` HPF permanente (`200 / 100 / 100 / 80 / 90 / 35 / 30 Hz`; Violoncelo `50 Hz`; Teclado `40 Hz` em `LH_BASS_FALLBACK`) + `StereoPannerNode` + papéis (`SOLO | COMP | BACKGROUND | MUTED`). Mutar 1 canal não afeta os outros 6; rampas suaves de `20–60 ms` com zero atribuição seca de `.gain.value = 0` durante playback.
  - **Trava de tessitura MIDI (concert pitch `C4 = 60` no motor):** Trompete Acomp `60–79` / Solo `65–84` (surdinas Aberto, Harmon, Cup), Trombone Acomp `45–65` / Solo `53–72`, Sax Tenor `48–72`, Teclado Comp `52–72` (nunca `< 52` com baixo ativo), Guitarra Comp `52–76` (regra anti-colisão com Piano na faixa `48–64` subindo para tríades agudas `>= 64`), Baixo `28–55` (walking `31–48`) e Violoncelo `36–64` (`>= 48` se baixo ligado). Transposição de Trompete B♭ (`+2 st`) e Sax Tenor B♭ (`+14 st`) apenas na exibição visual.
  - **Bateria, Swing Dinâmico e Humanização:** Hierarquia Jazz (Ride `80–100` > Chimbal 2 e 4 `70–90` > Bumbo *feathering* `25–40` > Caixa nas pausas) com curva contínua monotônica de swing por BPM (`~2.00:1` em 120 BPM → `~1.55:1` em 190+ BPM); Hierarquia Gospel (Bumbo e Caixa no 2 e 4 `100–118` > Ghost notes `35–55` > Tons tribais + *gospel chops* lineares `RLK`, `RLRK`, `RLRLKK`). Microtiming limitado a `±10 ms` (`0 ms` no tempo 1 de *band hits*) e velocity sempre variado.
  - **Blocos Modulares Simbólicos (`src/core/symbolicBlocks.ts`):** blocos relativos ao acorde de 2 e 4 compassos (+ fills de 1 compasso e anacruses de 1 tempo), Ring Buffer anti-repetição (`N = 3` por instrumento) e respiração obrigatória dos sopros (`<= 6 s` trompete/trombone, `<= 8 s` sax, pausa `>= colcheia`).
  - **`ArrangementEngine` (`src/core/arrangementEngine.ts`):** 10 presets ao vivo (5 Jazz: *Só Cozinha*, *Trio Intimista*, *Quarteto Clássico*, *Naipe Cheio (Tutti)*, *Break de Bateria*; 5 Gospel: *Núcleo Louvor*, *Gospel Groove*, *Shout / Clímax*, *Bateria Tribal / Chops*, *Oração / Altar*) quantizados estritamente na cabeça do próximo compasso; salvaguarda `LH_BASS_FALLBACK` (mão esquerda do teclado assume 1 e 5 e HPF cai para `40 Hz` se baixo virtual mudo sem baixista humano) e função `applyHumanTakeover` pronta para o Marco 2.
  - **`SpotlightEngine` (`src/core/spotlightEngine.ts`, `src/audio/jazzEngine.ts`, `src/ui/JazzClub.tsx`):** exclusividade garantida (`count(role === 'SOLO') <= 1`) e quantização estrita na cabeça do próximo compasso/bloco (`barPosition === 0`). No **Jazz (*Trading Fours* direcionado)**: ordem configurável (padrão `Aluno → Só Trompete → Só Trombone → Só Sax → Só Bateria`), 3 modos de acompanhamento (`Tempo Aberto`, `Stop-Time`, `Break Total`) e regra especial do turno **Só Bateria** (piano/baixo calam nos comp. 1–3 e fazem chamada no tempo 4 do comp. 4). No **Gospel (`Gospel Spotlight`)**: vamp de 2 ou 4 compassos com subida de energia (`1..5`), botão **"Passar a Bola"** (`Teclado/Órgão` com runs, *palm smear* terminando no tempo 1 e Leslie lento→rápido → `Bateria` tribal/chops → `Guitarra` double stops/pentatônica → `Baixo` groove/slap/running → `Todos (Shout)`), além de 3 temas Gospel em `src/data/jazzClub.ts`.
- **Testes e validação:** 254 testes passando em 18 arquivos (`tests/band_marco1.test.ts` + 241 testes anteriores sem regressão), `npx tsc --noEmit` e `npm run build` verdes.
- **Próximo passo (aguardando aprovação):** **Marco 2** — Perfil "O que você toca?" + separação do modo Violoncelo (`localStorage` + `HUMAN_TAKEOVER` na UI), banner de consentimento local e gravador sincronizado (`IndexedDB`, compensação de latência automática + manual `-150..+150 ms`, mixer pós-gravação e exportação WAV Mix + Stems).
- **Limites honestos:** Guitarra, Órgão Leslie e Metais usam síntese Web Audio (sem samples pesados) para manter 100% client-side e responsivo em qualquer tom/BPM; validação auditiva humana das mixagens de 7 canais, do *palm smear* e dos *gospel chops* continua recomendada.

---

# Histórico (18/12/2026)

## Clube de Jazz — aprofundamento (18/12)
- **Sopros** (`src/core/hornArticulation.ts`): plano puro de articulação consumido pelo motor; Scoop, Rip em degraus, Fall, **Doit** (novo), fp/Swell; surdinas **Harmon** (fina e anasalada), **Cup** (nova) e Aberto; brilho do filtro acompanha a dinâmica. Continua sendo síntese (não há samples de sopro).
- **Fraseado** (`src/data/jazzClub.ts`): frases de 1 a 3 compassos com respiração, contratempos acentuados, pouso em 3ª/7ª nas trocas, b9/b13 no dominante que resolve em menor; trombone em linha de notas-guia (Mib3–Mi4); piano com condução de vozes (9ª/13ª); caixa responde nas respirações; microvariação de ±4 a 7 ms só em ride e caixa.
- **Conversa 4×4**: entra e sai na virada de um compasso ainda não agendado (antes o lookahead podia vazar os sopros); na vez da banda um sopro responde por bloco (trompete → sax → trombone).
- **Prova Final**: compensa o atraso do microfone, ignora o transiente, tolera vibrato, conta ataques (nota presa não vale pulso), avalia o ataque adiantado do compasso 1, mostra trocas no meio do compasso (informativo) e o trecho que mais escapou. Não grava com o guia de baixo ligado.
- **Correções**: câmera/microfone não ficam ligados se a tela fecha durante o pedido de permissão; Ctrl+C não dispara a Conversa; veredito atrasado cancelado ao parar; emenda do ambiente sem clique.
- **Testes**: 241 passando (`tests/jazz_palco.test.ts`); `tsc` e build limpos. Verificado no Chrome: as articulações renderizam e a banda toca com a Conversa, sem erro no console.
- **Falta (honesto)**: nada foi julgado de ouvido; sem revisão independente do `musical-qa`; microfone com violoncelo real e gesto na câmera não testados. O microfone não separa a banda do aluno: usar fones.

## Fase Final — Clube de Jazz (Improviso Livre ao Vivo, Prova Final YIN e Gestos de Bandleader) (18/12)
- **Degrau 1 — Banda de Jazz, Articulações Humanas, 4 Temas Originais e Validador Harmônico** (`src/data/jazzClub.ts`, `src/core/jazzValidator.ts`, `src/audio/jazzEngine.ts`):
  - Nova aba principal **Clube de Jazz** no relógio único de áudio (`AudioContext` + `Scheduler`), com **guia de baixo mudo por padrão** (botão opcional *"Ouvir guia de baixo"*) para deixar o espaço 100% livre para o aluno tocar *walking bass* ou improvisar.
  - Bateria acústica real CC0 (swing ride `ting — ting-ta-ting`, chimbal pisado no 2 e 4, *feathering* de bumbo 1-2-3-4 e caixa solta conversando), piano *comping* real CC0 (voicings abertos sempre ≥ F3 sem brigar com o grave) e sopros com papéis reais: **Trompete** (chave **Aberto / Surdina Harmon mute**) e **Sax Tenor** alternando solos em chorus separados com pausas naturais + **Trombone** na cola harmônica (3ª/7ª nos médios-graves).
  - Motor de articulação expressiva em Web Audio: *pitch bend* real para **Scoop**, **Fall** e **Rip**, envelope dinâmico **fp / Swell**, **staccato / marcato** e notas **ghost**, além de controle de volume independente **Ambiente de Clube**.
  - 4 temas originais (`Blues de Jazz em F`, `Standard ii–V–I em C`, `Jazz Modal em Dm`, `Rhythm Changes estudo em B♭`), **Validador Harmônico Automático** (`validateJazzChorus` verificando zero *avoid notes*, zero solos simultâneos, pausas naturais e piano acima do grave) e modo **Conversa (*Trading Fours* 4×4)** agendado na virada exata do próximo compasso.
- **Degrau 2 — Prova Final ao Vivo com Microfone (YIN)** (`src/core/jazzValidator.ts`, `src/ui/JazzClub.tsx`):
  - Acompanha o *walking bass* do aluno em tempo real via detector YIN (`G1–E5`), avaliando **Cabeça do compasso (Tempo 1)** e **Constância de pulso**, com veredito final e selo **★ Aprovado no Palco!**.
- **Degrau 3 — Câmera e Gestos de Bandleader (100% Local)** (`src/core/gestures.ts`, `src/audio/handGesture.ts`, `src/ui/JazzClub.tsx`):
  - MediaPipe Hands carregado **sob demanda** somente ao clicar em *"Ativar Câmera (Sinais de Bandleader)"*, rodando 100% local no navegador: **punho cerrado levantado** agenda a Conversa (*Trading Fours*) para o próximo compasso. Inclui atalho de teclado/pedal (**Espaço** ou **`C`**) e desligamento automático de câmera e microfone ao sair da tela.
- **Limites honestos:** os sopros do Clube de Jazz usam síntese expressiva em Web Audio (em vez de samples estáticos) para permitir *pitch bends* contínuos (Scoop, Fall, Rip) e filtro de surdina Harmon; o ambiente de barzinho é gerado em Web Audio para manter 100% livre de direitos autorais; o modo de gestos por câmera carrega o modelo MediaPipe Hands via CDN na primeira ativação (requer internet; o atalho `Espaço`/`C` funciona 100% offline).

## Melhorias de UX & Laboratório (18/12)
- **Leitura Contínua de Partitura (`src/core/scorePaging.ts`, `src/ui/Score.tsx`):** Virada Antecipada (*Half-Page Turn*) sincronizada ao relógio único de áudio, Auto-Scroll ao dar Play com barra sticky sem cobrir a pauta e botão **Modo Partitura Ampla** ocultando o braço do violoncelo em 1 clique.
- **Laboratório — Estilo "Chamada e Resposta" (`src/core/generate.ts`, `src/ui/Studio.tsx`):** novo estilo de diálogo musical (compassos ímpares = Chamada, pares = Resposta) com 3 modos ao vivo (*Ouvir completo*, *Você faz a Chamada*, *Você faz a Resposta*) e badge de vez sincronizado ao áudio.
- **Ilustrações Outline Animadas (`src/ui/VocalIllustrations.tsx`) & Deploy GitHub Pages (`.github/workflows/deploy.yml`).**

## Expansão Integrada: Canto de Quarteto, Bebop Instrumental e Black Gospel / Pentecostal (18/12)
- **Fase 1 — Módulo Canto de Quarteto (Baixo Vocal)** (`src/core/vocal.ts`, `src/audio/vocalEngine.ts`, `src/learn/vocal/{protocols,arrangements,curriculum}.ts`, `src/ui/Canto.tsx`):
  - Nova aba principal **Canto** (sem braço nem dedilhado de violoncelo), com palco didático em Clave de Fá exibindo altura científica + notação brasileira (`A2 · Lá1 BR`), função harmônica (`T`, `3ª`, `5ª`, `7ª`, `passagem`), sílabas vocais (`dum`, `bop`, `da-ba`, `hm`, `pah`) e indicador de registro esperado (`M0 · Fry`, `M1 · Peito`, `Mix / Passaggio`, `M2 · Cabeça/Falsete`, `Sub-harmônico F0/2`).
  - Trava de tessitura grave: piso padrão seguro `C2 (65,4 Hz) – E4`, com chave opcional **“Liberar extensão gravíssima (A1 / G1)”** liberando `B1`, `A1 (55 Hz)` e `G1 (49 Hz)` com orientação de baixo fluxo de ar, *chest-fry mix* e sub-harmônicos (`F0/2`).
  - Âncora fixa obrigatória **"Lá de Referência (Decorar Altura)"** em todas as telas vocais: padrão `A2 = 110,00 Hz (Lá1 BR)`, alternância rápida para `A3 = 220,00 Hz (Lá2 BR · corda Lá do cello)` e `A4 = 440,00 Hz (Lá3 BR · escuta instrumental)`, botão **"♪ Ouvir e cantar o Lá"** (~2,5 s) e chave **"Tocar Lá de referência antes do exercício"** (ligada por padrão) exibindo o intervalo até a 1ª nota e emendando contagem no relógio único (`AudioContext`).
  - Protocolos guiados de **Aquecimento (5–8 min)** (Appoggio/Farinelli, SOVT, calibração grave + Âncora de Lá), **Desaquecimento / Cool-Down (5–7 min)** (humming `1–3–1`, glissandos descendentes, pré-bocejo `/u/` `/o/`, *yawn-sigh*, lista do que evitar) e **Travas de Saúde Vocal** (lembrete de hidratação a cada 15–20 min + aviso permanente de avaliação médica/fonoaudiológica se rouquidão > 2 semanas).
  - Trilha curricular **V1–V6** (12 aulas) e motor **Quarteto Minus-One** com mixer de 4 canais (`Tenor 1`, `Tenor 2`, `Barítono`, `Baixo guia` — Volume, Mute, Solo), 4 arranjos originais (Barbershop, Jubilee, Hard Gospel Vamp, Jazz Vocal) e alternância real em Hz entre **12-TET** e **Afinação Justa 7-Limit (`4:5:6:7` · `0`, `+1,96`, `−13,69`, `−31,17` cents)**.
- **Fase 2 — Bebop Instrumental (Violoncelo `C2–G2–D3–A3`)** (`src/core/bebop.ts`, `src/learn/bebop.ts`, `src/ui/BebopLab.tsx`, `src/data/bases.ts`):
  - As 5 escalas bebop de 8 notas (Dominante, Maior / Barry Harris *Major 6th Diminished*, Dórica, Menor Melódica e Menor Harmônica), contorno clássico (arpejo ↑ / escala bebop ↓), *targeting*, aproximações cromáticas e 3 estilos de *enclosures* (rotações), com progressões `ii–V–I` e *turnarounds* em `C`, `G`, `D` e `F`, andamento `50% / 75% / 100%` e digitação 100% validada por `src/core/cello.ts` (extensão `1-2-4`).
  - Integrado na trilha de violoncelo (aulas `8.7`–`8.9` no Nível 8), novas bases (`bb01`, `bb02`) e licks bebop (`l6`, `l7`), além do painel interativo **Bebop** em *Fases e conceitos*.
- **Fase 3 — Black Gospel, Worship e Corinho de Fogo** (`src/core/rhythms.ts`, `src/core/gospelLab.ts`, `src/audio/rhythmLoop.ts`, `src/ui/Ritmos.tsx`, `src/learn/ritmos.ts`):
  - Aba **Ritmos** expandida com grupo **Gospel & Culto** (Spirituals & Dr. Watts, Gospel Tradicional / Shuffle, Balada Gospel 12/8, Shout / Praise Break, Gospel Contemporâneo com semicolcheia swingada, Urban / Hip-Hop Gospel, Worship "Parede Preta" reto e Corinho de Fogo 2/4 com pandeiro e síncope reta brasileira), mantendo 100% de samples reais CC0 1.0 e loops reais CC BY 3.0.
  - Bloco comparativo **"Quadrado vs. Redondo vs. Balanço Brasileiro"**, exercício interativo de **"Troca de Subdivisão em Tempo Real"** (Reto marcha → Gospel Shuffle → Balada 12/8 sobre o mesmo hino base `C | F | C/E | G7` no relógio único `Scheduler`), demonstrações das 4 ferramentas transversais de culto (**Vamp**, **Chamada e Resposta**, **Walk-ups** e **Step Up +½ tom via V7**) e aula `9.15` na trilha.
- **Fase 4 — Acabamento Visual, Ilustrações Interativas, Animações e Detector de Afinação YIN (Voz + Cello)** (`src/core/pitch.ts`, `src/audio/tuner.ts`, `src/ui/PitchTuner.tsx`, `src/ui/VocalIllustrations.tsx`, `src/ui/NoteHighway.tsx`, `src/styles.css`):
  - **Cards Ilustrados Interativos no Canto:** carregam imagens de `public/assets/illustrations/` (`vocal_posture.png`, `vocal_diaphragm.png`, `vocal_throat_safety.png`) com fallback SVG editorial fluido — comparativo *Em Pé vs. Sentado*, animação respiratória *Appoggio / Farinelli* e indicador *Verde (relaxada) vs. Vermelha (tensionada)*.
  - **Animações e Direção de Arte:** nova **Pista Fluida de Notas (`NoteHighway`)** com rastro luminoso (*motion blur* sutil), pulso no tempo forte e destaque no ataque exato da nota (integrada no Canto, Quarteto Minus-One e BebopLab), pulso luminoso na partitura SVG e transições suaves entre abas.
  - **Detector de Afinação em Tempo Real (Microfone — YIN):** calibrado de `G1 (49 Hz)` até `E5 (659,25 Hz)` com `getUserMedia` + `AnalyserNode` (`fftSize = 8192`), barra luminosa de cents (`abaixo` / `cravado em verde` / `acima`) e validação da nota-alvo (12-TET e 7-Limit JI). Integrado na Âncora de Lá (`A2`), nas aulas e no Quarteto do **Canto**, no **BebopLab**, na **Técnica** (substituindo o afinador básico anterior) e no **Laboratório / Estúdio**. Pede permissão apenas ao clicar e desliga automaticamente ao sair da tela.
- **Testes e validação:** 205 testes automatizados passando em 13 arquivos (`tests/pitch.test.ts`, `tests/vocal.test.ts`, `tests/bebop.test.ts`, `tests/gospel_ritmos.test.ts` + suíte completa), `tsc --noEmit` e `vite build` limpos.
- **Backlog futuro (não implementado agora):**
  - **Importação de Partituras em PDF (leitura automática / OMR):** reconhecimento óptico de partituras em PDF para conversão em linha do tempo editável no Estúdio (item registrado para rodada futura).
- **Limites honestos:** as vozes do Quarteto Minus-One usam síntese vocal por formantes (não samples vocais gravados) justamente para permitir afinação contínua exata em Hz no 7-Limit JI (`−31,17 cents` etc.); as ilustrações PNG opcionais em `public/assets/illustrations/` ainda podem ser adicionadas futuramente (enquanto ausentes, o fallback SVG editorial interativo assume automaticamente); validação auditiva humana das mixagens gospel, do *ring* de barbershop e do afinador YIN em microfone real continua recomendada.

---

# Histórico anterior (17/12/2026)

## Pronto
- Revisão do Nível 1 e do Praticar (itens 1 a 5) e Níveis 2, 3 e 4. Último estado verificado: 81 testes e build passando.
- Rodar: `npm run dev -- --port 5178`.

## Esteira de playbacks, Lote 1 (FECHADO em 17/12; Lote 2 não iniciado)
- Fila: `library/metadata/pipeline_queue.json` (cada item tem `historico` por estação); análises em `library/metadata/analyses/`; acervo em `library/playbacks/`.
- Aprovados e importados: Just Foolish (soul 70 BPM, sem baixo), Winter Fusion (funk shuffle 133 BPM, sem baixo; tom/acordes estimados são rascunho) e 4 loops de bateria acústica CC BY 3.0 (`catalog.json` → `drumLoops`, normalizados a pico 0,7; originais ficam em `library/inbox/drums/`).
- Reprovados (REPROVADO_QA, adequação musical): ccmixter-64107 (Rhodes faz linha de baixo), In The Pot e Angry Mind (graves harmônicos no nível de uma mixagem COM baixo; sem stems para separar). Podem ser reabertos se alguém confirmar de ouvido.
- Honestidade: a estação 5 foi feita pela mesma sessão que analisou (sem agente independente), contra a regra "nenhum agente aprova o próprio trabalho". Pedir revisão do `musical-qa` antes de tratar como definitivo. A medida de baixo (graves harmônicos 40-200 Hz) é indício, não prova: ouvir os 2 aprovados.
- Loops de bateria na Biblioteca (seção própria, com atribuição visível). NÃO viraram a camada de bateria das bases do Praticar: os loops têm andamento fixo (106, 130, 150, 156 BPM) e as bases vão de 60 a 120; só o `drums-jazztaketwo` (106) chegaria perto das bases de swing, e esticar além de ±10% soa errado. Fazer exigiria camada opcional no `engine` (loop a `playbackRate`) e escolha por base.
- Itens que dependiam de login (Freesound) continuam fora.
- Antes do Lote 2: decidir se o motor ganha a camada de bateria real; garantir QA independente.

## Mestres e importador (17/12)
- `src/data/masters.ts` agora está em `BASES` (campo `master: true`), 12 estudos; aparecem em Praticar e Biblioteca. Teste confere tessitura de todas as versões.
- Textos corrigidos: Ron Carter (B2 em vez do B abaixo do C2, e a alternativa uma oitava acima A3→B2) e Duck Dunn (C#3 pede extensão do 4º dedo; 2ª posição como alternativa). Cordas soltas citadas em todos os acordes conferidas por script contra os acordes (só Abm7/Gb7 e inversões não citam).
- Importador: tom estimado pelos acordes (`estimateKey` em `cifra.ts`, com confiança e alternativas), seletor de tom antes de abrir; MusicXML usa a armadura escrita. Estimativa é heurística: relativos (C/Am) podem se confundir.
- Grade: "Tom da música" só muda a armadura e a grafia; "Transpor para" muda os acordes.
- Braço do cello e notas inseridas escrevem bemóis (Bb, Eb, Ab, Db, Gb) em tons com bemóis (`prefersFlats`).
- Testes: 111 passando (`tests/library.test.ts`: acervo, mestres, tom, enarmonia).

## Trilha completa: Níveis 7-10 e escada de solfejo (17/12) — COMMITADO (4 commits)

**Criado por nível** (todos com áudio, pauta sem rolagem e quiz calculado, não escrito à mão):
- **Nível 7 · Harmonia aplicada ao baixo** (7.1-7.6): inversões, notas de passagem, condução suave, baixos alternativos, fundamental x baixo tocado, tensões.
- **Nível 8 · Vocabulário musical** (8.1-8.6): motivos, ostinatos, frases de ligação/fills, licks (do acervo `LICKS`), riffs, clichês e variação.
- **Nível 9 · Estilos** (9.1-9.13): blues, jazz, soul, funk, R&B, bossa, rock/pop/disco, reggae + quadro; novas 9.9 samba (surdo, baixo, partido alto, batuque, chamada), 9.10 samba-reggae (3+3+2), 9.11 tribais/ostinatos (4/4 e 6/8), 9.12 baião/xote/maracatu, 9.13 gospel/R&B/spiritual e ijexá (6/8, 12/8, apoio no 2 e 4).
- **Nível 10 · Criação e improvisação** (10.1-10.6): linhas próprias (regras verificadas pelo app), variar ritmos, antecipações, frases (aberta/fechada), improvisação guiada, identidade musical.

**Escada de solfejo rítmico, dentro do Nível 2** (2.8-2.12, depois das aulas 2.1-2.4 de pulso, pausas e colcheias): entradas no contratempo (pausa de colcheia + nota de 1 tempo, em todos os tempos), ligaduras e síncopes + antecipações do 1 e do 3, semicolcheias/células sincopadas/pausas curtas, tercinas e colcheia reta x suingada, compassos 6/8 e 12/8. Todas têm: contagem escrita sob a pauta (1 forte em negrito), metrônomo com o 1 acentuado (em composto, um clique por grupo de 3), botão "Ouvir o solfejo antes" e andamento normal/75%/50%.

**Motor:** `rhythm.ts` agora entende `t` (colcheia de tercina, contas exatas em 24 avos), `barInfo`, `solfege`, `entryName`; pauta mostra fórmula 6/8 e 12/8 e o "3" da tercina; `playRhythm` aceita pulso composto.

**Aprender:** os níveis 1 a 10 têm aula; a aula 9.14 (afrobeat e fusion) fechou o que faltava e a seção "O que ainda falta" some (`PLANNED` vazio).

**Limites honestos**
- Nada foi ouvido nem tocado por aluno iniciante; só testes automáticos (162) e conferência visual de amostras.
- As células de samba, samba-reggae, baião/xote, maracatu e ijexá são MODELOS DE ESTUDO simplificados; precisam de revisão por um percussionista antes de serem tratadas como referência.
- Swing e notas fantasma são aproximações no som de piano; "tocar atrás do tempo" não é demonstrado em áudio.
- Contagem das semicolcheias: "1 i e a" (o "e" fica no meio do tempo, igual à colcheia), não "1 e u a" como no pedido; fácil de trocar em `syllable()`.
- A nota do solfejo é sempre um Ré (percussão simulada), não a linha do baixo; a aplicação no violoncelo é guiada por texto e braço.
- A aula 9.8 (quadro dos estilos) não inclui ainda as células brasileiras. As células de afrobeat/fusão (9.14) também são modelos de estudo.
- Nível 10 não tem widget de composição livre; "Minha linha" no Estúdio é o próximo passo.

## Aba Ritmos (menu "Mais", 17/12) — COMMITADO

Escuta e familiarização, separada da Biblioteca (que é para tocar junto). 19 ritmos em 3 grupos (Brasileiros, Percussivos, Internacionais): samba, samba-reggae, baião, xote, maracatu, ijexá, bossa, tribal 4/4 e 6/8, afrobeat, funk, soul, reggae one-drop, jazz, big band, gospel/spiritual 12/8, R&B, rock e disco. Cada cartão: nome, BPM (com seletor global 100/75/50%), fórmula de compasso, onde está o pulso/acento, aula da trilha e **Tocar/Parar** em loop (um som por vez; cala o preview e o playback do app).
- **Gravação real** (loops de bateria CC BY 3.0 já aprovados no acervo, com atribuição no cartão): bossa, funk, jazz e big band. O andamento lento usa `playbackRate` com altura preservada.
- **Sintetizada** (bateria do app; passo a passo em `src/core/rhythms.ts`, agendada no relógio de áudio em `src/audio/rhythmLoop.ts`; ganhou o som `tom`): os outros 15. Sem downloads.
- Não usei os loops de reggae/house do Lote 2: ainda estão só com QA provisória do próprio agente.
- Limites: as grades são modelos simples (uma bateria sintetizada não soa como percussão real de samba ou maracatu); o swing do jazz/blues vem só dos loops reais; nada foi ouvido por um percussionista.

## Aba Ritmos — substituição por áudio real (17/12, SEM commit ainda)

Bateria sintetizada da aba **Ritmos** substituída por **loops reais gravados** (6 ritmos, CC BY 3.0) e **sequenciador de samples reais de bateria acústica e percussão** (13 ritmos, CC0 1.0, em `library/instruments/drums/` + `manifest.json`, script `scripts/fetch_drums.py`, fallback sintético preservado para testes/offline).
- **Loops reais gravados (6 ritmos, todos CC BY 3.0 — `boxboy333`, ccMixter, verificados via API, normalizados a pico 0,7, atribuição visível no cartão):**
  1. `bossa` — Bossa nova (`drums-bossanova`, 150,7 BPM, 4 compassos, Lote 1)
  2. `funk` — Funk (`drums-keeprunning`, 129,9 BPM, 4 compassos, Lote 1)
  3. `jazz` — Jazz / Swing (`drums-jazztaketwo`, 105,7 BPM, 4 compassos, Lote 1)
  4. `bigband` — Big band (`drums-bigband`, 156,1 BPM, 4 compassos, Lote 1)
  5. `reggae` — Reggae (one-drop) (`drums-reggae`, 88,1 BPM, 8 compassos, cortado de `l2-drums-47940/mix.mp3` 21,081–42,874 s, ganho −1,5 dB)
  6. `disco` — Disco (`drums-house`, 120,1 BPM, 4 compassos, cortado de `l2-drums-47938/mix.mp3` 11,997–19,988 s, ganho −2,2 dB; análise dos stems confirmou padrão quatro-no-chão: bumbo em 1-2-3-4, caixa em 2 e 4, overheads nos contratempos)
- **Sequenciador de samples reais CC0 1.0 (13 ritmos — `sfzinstruments/virtuosity_drums` + `sgossner/VSCO-2-CE`, 23 peças × 2 round-robins = 46 FLACs mono 44,1 kHz, silêncio inicial aparado <2 ms, `playbackRate = 1` preservado em 100/75/50%, curva de velocity, microvariação ±5% de ganho e ±3 ms em condução/percussão):**
  7. `samba` (2/4) — `surdo_mute` (tempo 1), `surdo` (tempo 2), `tamborim`, `pandeiro`, `shaker`
  8. `samba-reggae` (4/4) — `surdo` (3+3+2), `surdo_mute`, `caixa`, `agogo_hi`
  9. `baiao` (2/4) — `surdo` (zabumba), `tamborim` (bacalhau), `triangulo_mute`, `triangulo`
  10. `xote` (2/4) — `surdo` (zabumba), `tamborim` (bacalhau), `triangulo_mute`, `triangulo`
  11. `maracatu` (2/4) — `surdo` (alfaia), `caixa` (caixa de guerra), `cowbell` (gonguê), `shaker`
  12. `ijexa` (2/4) — `tumba`, `conga`, `conga_mute`, `agogo_hi`, `agogo_lo`, `shaker`
  13. `tribal-44` (4/4) — `surdo`, `tumba`, `conga`, `conga_mute`, `shaker`
  14. `tribal-68` (6/8 composto) — `surdo`, `tumba`, `conga`, `agogo_hi`, `shaker`
  15. `afrobeat` (4/4) — `kick`, `snare`, `hat`, `hat_open` (com choke no `hat`), `conga`, `cowbell`, `shaker`
  16. `soul` (4/4) — `kick`, `snare`, `hat`, `pandeiro`
  17. `gospel-128` (12/8 composto) — `kick`, `snare`, `ride`, `pandeiro`
  18. `rnb` (4/4) — `kick`, `snare`, `rim` (cross-stick), `hat`
  19. `rock` (4/4) — `kick`, `snare`, `hat`
- **Notas honestas sobre aproximações acústicas (todos os timbres são gravações reais CC0, mas alguns instrumentos brasileiros usam equivalentes próximos):**
  - `surdo` / zabumba / alfaia: tambor grave étnico tocado com maceta (`EthnicLargeMallet` do VSCO 2 CE) e `surdo_mute` (bumbo sinfônico abafado `bdrum_muted` do VSCO 2 CE).
  - `tamborim` / bacalhau da zabumba: timbale agudo de 13" (`timb13` do Virtuosity Drums / Karoryfer, CC0), de ataque seco e agudo próximo ao tamborim.
  - `pandeiro`: tambourine acústico (`Tamb1-Hit` do VSCO 2 CE — pele + platinelas, sem a variedade de polegar/abafado do pandeiro brasileiro tradicional).
  - `caixa` (samba-reggae/maracatu): caixa marcial (`snare3` do VSCO 2 CE) no lugar de tarol/repique específicos.
  - `cowbell` (maracatu): cencerro metálico (`Cowbell1`) aproximando o gonguê.
  - Atabaques do ijexá e tribais: congas (`Conga_22` aberta, `Conga_17` abafada) e tumba (`Tumba_24`) do Virtuosity Drums (CC0).
  - Agogô (`agogo_hi`, `agogo_lo`), triângulo (`triangulo`, `triangulo_mute`), shaker/ganzá e bateria acústica (`kick`, `snare`, `rim`, `hat`, `hat_open`, `ride`, `crash`, `tom`, `htom`) são gravações reais dos próprios instrumentos.
  - Assim como antes, os loops do Lote 2 (`drums-reggae` e `drums-house`) e as mixagens de samples ainda precisam ser ouvidos por um humano/percussionista para validação subjetiva final.

## Ajustes após o teste visual (17/12) — feitos, SEM commit ainda
- "Projetos salvos:" saiu do topo do Laboratório (aparecia em qualquer música/base). Os salvos ficam só em Biblioteca › Minhas músicas (abrir, renomear, apagar com confirmação) e na Home.
- "Estilo recomendado" (borda vermelha + etiqueta) agora também aparece no cabeçalho da música aberta no Estúdio, nos cards das bases/mestres, nos playbacks gravados (sugestão pelo gênero do catálogo), em Minhas músicas e na tela de importação. Sempre mostra `levada · linha`; o motivo aparece como dica ao passar o mouse e, na importação, por escrito. Módulos 1-4 não têm sugestão.
- Importação: `suggestStyle` (`src/core/cifra.ts`) olha só os acordes: ii–V com 60% ou mais de sétimas e até 150 BPM → swing + walking; poucos acordes dominantes parados (70–125 BPM) → funk; sétimas sem ii–V e até 110 BPM → soul com condução suave; senão, levada simples com fundamental. Mais de um acorde por compasso → linha simples (walking não cabe); andamento fora de 50–170 BPM → simples. Há seletor "Estilo" na importação (automático ou escolha do aluno), e nada trava a troca depois.
- Limite honesto: a cifra não diz o gênero; é heurística. Uma cifra com ii–V e sétimas (como a de Love Theory colada de teste: Gm7 C7 Fmaj7 Bbmaj7) vai para swing/walking mesmo que a gravação original seja soul ou gospel; o motivo fica visível e o seletor corrige.
- Aprender › "Próximos níveis" agora é o texto pedido (níveis 1 a 6 com aula; lista simples dos níveis 7 a 10). O detalhe "já no app" por nível (`inApp` em `PLANNED`) continua nos dados, sem aparecer na tela.
- Testes: 131 passando; typecheck e build ok. Validado no navegador: Winter Fusion sem faixa de salvos e com etiqueta no cabeçalho e no card; importação com etiqueta e seletor.

## Lote 2 (garimpo, análise e QA)
- Feito pelo playback-scout em 17/12, a pedido do usuário; **a QA foi feita pelo mesmo agente que baixou** (contra a regra "ninguém aprova o próprio trabalho"): todo "aprovado" abaixo é provisório e precisa de revisão independente e de ouvido. Nada foi ouvido. Nada foi importado (`library/playbacks/`, `catalog.json` e `licenses.json` intactos; os 9 itens do Lote 1 da fila são idênticos ao HEAD). Fila: `library/metadata/pipeline_queue.json` (itens `l2-*`); análises: `library/metadata/analyses/l2-*.json`; mixagens sem baixo de QA: `library/inbox/lote2/<id>/<id>-sem-baixo.mp3`.
- Baixados: 12 (teto 15; só 2 novos). Novos: `l2-ccmixter-29684` (bossa instrumental, CC BY 3.0) e `l2-loc-67444` (jubileu a cappella de 1923, domínio público pelo texto de direitos do espelho do archive.org; o loc.gov devolve 403 Cloudflare e não foi contornado).
- Descartados/registrados: Golden Gate Quartet (MFP: PDM de uploader em LP comercial; OTRR: BY-NC-ND), Melody Boys (CC0 posta por quem digitalizou o LP), Commons Spiritual Four 1943 (PD-USGov errado; a nota cobre só a composição) e Edison/NPS (só aviso geral do site), `63222` (piano gospel: 43% das notas abaixo de E3, a mão esquerda faz o baixo), `62203` e `26682` (CANDIDATO: só com separação por IA, adiada), `41488` (155 BPM, não é carência), `59313` (voz), Fisk/Booker 1920 (CANDIDATO, não baixados).
- **Negro spiritual: nada utilizável.** O único achado com direitos da gravação explícitos (Bethel Jubilee Quartet, 1923) não tem pulso travável. **Gospel e soul limpos: sem faixa nova** (continuam só Just Foolish e Winter Fusion do Lote 1; `62203` seria a única via, por IA).

| id | tipo | veredito | BPM medido (resíduo) | observações |
|---|---|---|---|---|
| l2-ccmixter-58293 Singer Bait | playback funk-blues | Aprovado | 120,0 (3,6 ms) | baixo removido sem remanescente tonal (-17,8 dB); tom C |
| l2-ccmixter-45470 Sh8z | playback shuffle | Aprovado, ressalvas | 120,0 (12,1 ms, solto) | stems entram em 6,0 s (baixo, piano) e 68,0 s (guitarra); só bateria 48 s de 161 s |
| l2-ccmixter-45546 FunkyJazzy | playback funk-jazz | Aprovado, ressalva forte | 90,0 (4,5 ms) | Wurlitzer a 2,7 dB do baixo em 67% dos segundos (nota casa 39%): OUVIR |
| l2-ccmixter-29684 Auld Lang Syne (Bossa) | playback bossa | Aprovado, ressalva forte | 130,0 (3,8 ms) | violão de nylon com graves a 2,4 dB do baixo (nota casa 25%): OUVIR |
| l2-ccmixter-30491 balada | playback soul | REPROVADO_QA | 68,0 (3,3 ms) | Rhodes casa a nota do baixo em 76% dos pulsos, guitarra 62%: mesmo defeito do 64107 |
| l2-drums-47938 House | loop | Aprovado | 120,14 (17,2 ms; trecho 4,1) | 4 compassos: mix.mp3 11,997-19,988 s, ganho -2,2 dB |
| l2-drums-47940 Reggae | loop | Aprovado, ressalvas | 88,10 (44,4 ms na grade de colcheia; 15,7 ms em 1/6) | 8 compassos: mix.mp3 21,081-42,874 s, ganho -1,5 dB; padrão pouco repetitivo |
| l2-ia-rhythmace-080/090/100/120 | loops 1 compasso | REPROVADO_LICENCA | 79,79 / 89,77 / 99,74 / 119,69 | tecnicamente íntegros; CC0 só no campo do uploader, autoria não confirmada (o blog linka o item, sem licença) |
| l2-loc-67444 Bethel Jubilee Quartet | a cappella 1923 | REPROVADO_BPM | sem pulso (resíduo ≈ acaso) | ruído de disco; baixo vocal |

- Para a estação 6 (importação), se aprovada por revisão independente: (1) ouvir 45546, 29684, 45470 e 47940 antes; (2) cortar o sem-baixo conforme `qa.cortes` de cada análise (stems de 45546 e 29684 têm 2,054 s e 1,654 s a mais no início que a mix); (3) loops: cortar os trechos acima da mix.mp3 e normalizar a pico 0,7; (4) decidir se o motor ganha camada de bateria antes de importar loops; (5) os 4 Rhythm Ace só voltam se o license-auditor aceitar a corroboração (80/90/100 BPM cobrem andamentos que o acervo não tem).
- Alerta ao Lote 1: o `ccmixter-30769` (aprovado e importado, mesmo autor e kit do 30491) mostrou o mesmo padrão no teste de casamento de nota por pulso (dois stems com 72% e 83% de coincidência com o stem de baixo provável, `_6`); a identificação dos stems lá é por dedução. Vale reouvir antes de confiar nele.

## Rodada de 17/12 (destaque, Níveis 5-6, Biblioteca pessoal) — feita, SEM commit ainda
- "Estilo recomendado": `Project.rec` guarda o preset aplicado ao abrir (`fromBasePreset`); Levada virou botões e a sugestão (levada e linha) ganha borda vermelha fina e etiqueta. A etiqueta continua depois de o aluno trocar. Importadas recomendam levada simples + fundamental (gênero desconhecido). Projetos salvos antes desta versão não têm `rec` e não mostram etiqueta.
- Nível 5 · Groove (5.1 a 5.6: tempo forte/fraco, antecipação, ghost notes, espaço, articulação, construção de grooves) e Nível 6 · Walking (6.1 a 6.7: conceito, fundamental no 1, notas do acorde, aproximação, cromatismo e cerco, ii–V–I, blues de 12 compassos). Em `src/learn/level5.ts` e `level6.ts`; as linhas de walking são calculadas das cifras (`walkBar`). `Sound.soft` (nota fantasma) e `Sound.staccato` são novos e tocam via `engine.playRhythm` (`vel`, `ratio`).
- Limites honestos: nada disso foi ouvido nem validado por um iniciante; o fantasma é só mais baixo e curto (sem ruído de corda abafada) e a pauta não marca a nota fantasma com símbolo próprio. As aulas de 5.x usam um só timbre (piano em Ré) para o ritmo. Condução suave não ganhou aula própria (entra na 6.3 e na 4.7).
- Aprender › Próximos níveis lista só 7 a 10 (texto final em "Ajustes após o teste visual").
- Biblioteca: busca no topo (nome, estilo, tom; mestres também pelo nome do músico inspirador), "Minhas músicas" (abrir, renomear, apagar com confirmação Cancelar/Apagar) e nome ao importar cifra. Projetos salvos ficam no `localStorage` do navegador; apagar não tem desfazer (o aviso sugere exportar antes). "Salvar projeto" no Estúdio agora salva com o nome do campo Nome.
- Testes: 124 passando (`tests/levels56.test.ts`); typecheck e build ok. Validado no navegador: aulas 5.3 e 6.7 sem rolagem, etiqueta persistindo após troca de levada, fluxo importar → nomear → salvar → pesquisar → cancelar → renomear → apagar.

## Rodada anterior de 17/12 (presets e Aprender) — feita, SEM commit ainda
- Presets: `presetFor`/`fromBasePreset` em `src/core/project.ts`; `openBase` os usa para peças da Biblioteca, mestres e exemplos ainda não salvos. Swing → walking (cromático em nível 4 até 120 BPM, linha simples acima de 150 BPM); funk → espaços/antecipações/groove/ghost; soul → raiz/inversões/groove; bossa → two-feel. Andamento de abertura limitado (walking 132, groove 100, ghost 92); swing menor em andamento rápido; funk/soul/bossa sem swing. Projeto salvo volta como o aluno deixou e nada reaplica o preset. Módulos e botões com versão explícita não mudam.
- Arco: NÃO alterado nesta rodada. O estado atual (original sem filtro abaixo de Sol♯2, filtro suave + presença +4 dB acima, RMS 0,16, pico ≤ 0,85) foi o que o aluno aprovou de ouvido ("tá perfeito"). Mexer de novo sem queixa nova arrisca desfazer isso; se ainda soar abafado, ajustar `BOW_TONE` em `instruments.ts` (lowpass, presenceDb, ARCO_RMS) e conferir de ouvido contra pizzicato e piano.
- Aprender: "Próximos níveis" (`PLANNED` em `src/learn/lessons.ts`) agora diz, por nível, o que já existe no app sem aula e o que falta.
- Testes: 113 passando; typecheck e build ok.

## Rodada de 17/12 (áudio e pedagogia)
- Arco: causa medida por FFT (parciais 4º a 7º até 0 dB; nas graves o fundamental fica 16 dB abaixo). Agora cada amostra é refiltrada ao carregar (passa-baixa de 24 dB/oitava sem ressonância (Q = −3 dB: no Web Audio o Q do passa-baixa é em dB; a 1ª versão tinha pico de ~+3 dB) a 4,5× a altura da nota, entre 380 e 2400 Hz) em `softenBow` (`src/audio/instruments.ts`). Não foi julgado de ouvido: o aluno precisa confirmar.
- 2ª versão do filtro (ouvido: zumbido sumiu, mas abafado): passa-baixa de 2ª ordem a 8× a altura da nota (600 a 4500 Hz), corte de −4 dB a 5,5× (região nasal), reforço de até +5 dB (low-shelf a 2,2×) nas notas abaixo de Sol♯2, RMS-alvo 0,095 e pico limitado a 0,8. Parâmetros em `BOW_TONE`.
- 3ª versão (ouvido: sem brilho, pouco volume, grave sem som de cello): passa-baixa 14× (1200 a 9000 Hz), presença +4 dB a 2,4 kHz, corte nasal só −2 dB, grave +2 dB, RMS-alvo 0,16, pico até 0,85. Limite: nas amostras de origem só 0 a 2% da energia está acima de 2 kHz, então o brilho não vem de EQ; se faltar, trocar o sample ou somar excitador de harmônicos.
- 4ª versão (ouvido: agudo bom, grave embolado; "antes" = som original): notas abaixo de Sol♯2 (MIDI 55) tocam a amostra ORIGINAL, sem filtro nem reforço, com volume reduzido até 0,6× (`bassTrim`, até Dó3); de Lá2 em diante, filtro da 3ª versão misturando gradualmente. Parâmetros em `BOW_TONE` (`rawBelow`, `bassTrim`).
- Se ainda ficar ardido: baixar o fator 4,5 ou trocar por outro sample CC0 de arco.
- Nível 2: as demonstrações de duração agora tocam em piano (`engine.playRhythm`, parâmetro `inst`).
- 4.6: barras de compasso e figuras (semibreve no acorde, semínimas com haste no baixo) via `bar`, `tf`, `bf` nas colunas.
- 3.8 reescrita: Passo 2 em Sol maior; roda das quintas (`src/core/wheel.ts`, `src/learn/Wheel.tsx`), vii°/viiø, funções, quadro de estilos.
- Praticar: mapa mostra a volta uma vez só; alternância Mapa / Roda das quintas no painel "Por quê".
- Roda: o relógio é o do áudio (a bolinha só segue o acorde informado), mas a tela atualiza por quadro, então não é "0 ms" literal. Tom menor mostra o relativo maior.
- Palco de harmonia (4.6 etc.): estrutura entra junta, 1ª coluna já montada, cada coluna pousa no instante em que soa (`cues(..., colStarts)` em `motion.ts`, `useStage` com `soundColumns`); demos de linha a 72 BPM, campo a 64. Tabela da 3.8 em modo escuro; roda com mais contraste.
- Testes: 102 passando (21 novos em `tests/wheel.test.ts`, 12 tons).

## A conferir pelo aluno
- Timbre do arco (aulas 1.1, 1.3, 2.4): conferir de ouvido o novo filtro.
- Níveis 1 a 4 não foram testados com um iniciante.

## Ideias e limitações
- Roda: sem teste automático no navegador; só a geometria é testada.
- Walking com variações aleatórias: trocas de forma da mão pouco naturais e alguns saltos grandes.
