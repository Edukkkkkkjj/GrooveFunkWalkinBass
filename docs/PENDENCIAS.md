# Onde paramos (17/12/2026)

## Pronto
- Revisão do Nível 1 e do Praticar (itens 1 a 5) e Níveis 2, 3 e 4. Último estado verificado: 81 testes e build passando.
- Rodar: `npm run dev -- --port 5178`.

## Esteira de playbacks, Lote 1 (parada a pedido, para poupar uso)
- Fila: `library/metadata/pipeline_queue.json`; análises em `library/metadata/analyses/`; quarentena em `library/inbox/`.
- Retomar na estação 5 (QA independente), depois 6 (importação). Conferir antes se há itens ainda em BAIXADO.
- `src/data/masters.ts` não está ligado ao app; revisar antes (textos de Ron Carter e Duck Dunn).
- O trabalho dos agentes interrompidos não passou pela checagem de segurança: conferir licenças e arquivos antes de integrar.
- Depois do Lote 1: mostrar a tabela e esperar aprovação antes do Lote 2.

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
