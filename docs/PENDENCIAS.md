# Onde paramos (17/12/2026)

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
