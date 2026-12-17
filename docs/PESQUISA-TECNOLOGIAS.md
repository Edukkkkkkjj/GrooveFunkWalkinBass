# Pesquisa de tecnologias

Consulta feita em 16/12/2026 (registros npm e PyPI, GitHub e documentação oficial). Nada foi instalado nem testado em execução: "compatível com Python 3.14" significa que existe wheel ou pacote que aceita essa versão, não que foi executado.

Marcas usadas: **[NV]** = não verificado; **[INF]** = inferência a partir das fontes, sem teste.

## Resumo das decisões

| Decisão | Recomendação |
|---|---|
| Partitura | Manter VexFlow 5.11.0 (já é dependência) e desenhar o cursor no próprio app |
| Sampler | Manter o sampler Web Audio próprio; trocar o cello de naipe pelo cello solo Karoryfer x bigcat |
| Render WAV | `OfflineAudioContext` (já usado em `src/audio/render.ts`) |
| Análise de áudio | Scripts Python offline: librosa (batida, chroma, tonalidade) + lv-chordia (acordes), com correção manual |
| Time-stretch | `preservesPitch` para estudar; Signalsmith Stretch (MIT) para exportar WAV |
| MIDI/MusicXML | Exportador próprio em TypeScript; music21 ou partitura nos scripts |

## 1. Partitura em clave de fá com cursor

| Biblioteca | Última versão | Licença | Entrada | Cursor/reprodução | Fontes |
|---|---|---|---|---|---|
| VexFlow | 5.11.0 (24/11/2026) | MIT | API própria / EasyScore | Sem cursor pronto **[INF]**; SVG ou Canvas | [repo](https://github.com/vexflow/vexflow), [npm](https://registry.npmjs.org/vexflow/latest) |
| OpenSheetMusicDisplay | 3.0.0 (21/11/2026) | BSD-3-Clause | MusicXML | Cursor incluído; player de áudio só em acesso antecipado para patrocinadores. O `devDependencies` aponta VexFlow 1.2.93 | [repo](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay), [npm](https://registry.npmjs.org/opensheetmusicdisplay/latest) |
| Verovio | 6.4.1 (03/11/2026) | LGPL-3.0 | MEI, MusicXML e outros **[NV quanto à lista]** | `renderToMIDI` e `getElementsAtTime` permitem sincronizar o cursor | [repo](https://github.com/rism-digital/verovio), [guia](https://book.verovio.org/interactive-notation/playing-midi.html) |

As três rodam no navegador (JS/WASM), portanto não dependem do Python. Verovio também tem wheel Windows `abi3` que cobre o 3.14 ([PyPI](https://pypi.org/project/verovio/)). O pacote npm do Verovio tem cerca de 28 MB descompactado, contra 5,6 MB do VexFlow e 2,6 MB do OSMD (tamanho do pacote, não do bundle final).

**Recomendação:** ficar no VexFlow. A clave de fá é nativa, e o cursor pode ser um elemento sobreposto, posicionado pelas coordenadas das notas e pelo relógio do `AudioContext`. Reavaliar OSMD se o app passar a abrir MusicXML de terceiros; Verovio se a qualidade de gravação musical for prioridade.

## 2. Reprodução amostrada (cello, contrabaixo, piano)

| Opção | Última versão | Licença | Formatos | Render offline | Windows / navegador / Py 3.14 | Fontes |
|---|---|---|---|---|---|---|
| Sampler próprio | já no projeto | do projeto | WAV + manifesto | Sim (`BaseAudioContext`) | Navegador | `src/audio/instruments.ts` |
| Tone.js (`Sampler`) | 15.1.22 (npm 27/04/2025) | MIT | arquivos por nota | `Tone.Offline` | Navegador | [repo](https://github.com/Tonejs/Tone.js), [Offline](https://github.com/Tonejs/Tone.js/blob/dev/Tone/core/context/Offline.ts) |
| smplr | 1.3.0 (30/11/2026) | MIT | SF2, SoundFont JS, instrumentos prontos | `renderOffline` devolve WAV | Navegador | [repo](https://github.com/danigb/smplr) |
| SpessaSynth (`spessasynth_lib`) | 4.4.13 (07/12/2026) | Apache-2.0 | SF2, SF3, SFOGG, DLS, MIDI | Sim, via `OfflineAudioContext` | "Todos os navegadores modernos", segundo o README | [repo](https://github.com/spessasus/spessasynth_lib) |
| FluidSynth | 2.6.4 (13/12/2026) | LGPL-2.1 | SF2/SF3 | Sim (render para arquivo) **[NV nesta pesquisa]** | Zip `win10-x64`; Python via `pyfluidsynth` 1.4.0 (pacote puro). No navegador, só por WASM (`js-synthesizer` 1.13.0, BSD-3) | [releases](https://github.com/FluidSynth/fluidsynth/releases/tag/v2.6.4), [pyfluidsynth](https://pypi.org/project/pyfluidsynth/) |
| sfizz | 1.2.3 (14/01/2024) | BSD-2-Clause | SFZ | `sfizz_render` **[NV]** | Instalador `win64`; não usado direto no navegador | [sfizz](https://github.com/sfztools/sfizz), [sfizz-ui](https://github.com/sfztools/sfizz-ui/releases/tag/1.2.3) |
| sforzando | versão **[NV]** | proprietário, gratuito | SFZ 2.0 (converte SF2/DLS) | Dentro de um host | Windows 10+ x64, VST3 | [Plogue](https://www.plogue.com/products/sforzando.html) |
| Hospedar VST3 em Python | pedalboard 0.9.26; DawDreamer 0.9.0 | pedalboard GPL; DawDreamer **[NV]** | plugins VST3 | Sim **[INF]** | Ambos têm wheel `cp314 win_amd64` | [pedalboard](https://pypi.org/project/pedalboard/), [dawdreamer](https://pypi.org/project/dawdreamer/) |

Notas:

- O navegador não carrega VST3. Usar VST3 exigiria um processo nativo à parte. O VST3 SDK está hoje sob MIT ([LICENSE](https://github.com/steinbergmedia/vst3sdk/blob/master/LICENSE.txt)).
- O smplr busca amostras por padrão em `smpldsnds.github.io` e `gleitz.github.io`. Para funcionar sem internet é preciso espelhar os arquivos (há opção `baseUrl` em alguns instrumentos e cache via `CacheStorage`). Ele já traz o contrabaixo de D. Smolken (arco e pizz).

**Recomendação:** manter o sampler próprio. Ele é pequeno, funciona em tempo real e offline e não depende de CDN. Melhorias úteis: round-robin, mais camadas de dinâmica, amostras separadas de staccato (hoje é só a nota encurtada). Se precisar de um banco General MIDI completo, usar SpessaSynth com um SF3.

## 3. Amostras livres

O download atual (`scripts/fetch_samples.py`) usa para "cello" o **naipe** de cellos do VSCO 2 CE (`Strings/Cello Section/pizzT` e `susvib`), não um cello solo. O VSCO 2 CE não tem pasta de cello solo ([pastas](https://github.com/sgossner/VSCO-2-CE/tree/master/Strings)).

### Cello

| Biblioteca | Solo? | Pizzicato / arco / staccato | Licença exata | URL | Observação |
|---|---|---|---|---|---|
| **Karoryfer x bigcat cello** | Sim | Sim / sustain / sim | CC0 1.0 (arquivo `LICENSE`) | [GitHub](https://github.com/sfzinstruments/karoryfer-bigcat.cello) | Melhor opção. Sem vibrato. O texto da página pede Sforzando/Kontakt, mas as amostras são WAV ([pasta](https://github.com/sfzinstruments/karoryfer-bigcat.cello/tree/master/Samples)), legíveis pelo sampler próprio **[INF]**. Uma listagem de terceiros no Polyphone indica "give credit"; vale o `LICENSE` do repositório |
| VSCO 2 CE | Não (naipe) | Sim / sim / spiccato | CC0 1.0 | [GitHub](https://github.com/sgossner/VSCO-2-CE) | Já usado no projeto |
| University of Iowa MIS | Sim | Sim / sim / não encontrado | Texto próprio: "may be downloaded and used for any projects, without restrictions" (não é uma licença CC) | [cello](https://theremin.music.uiowa.edu/MIScello.html), [termos](https://theremin.music.uiowa.edu/MIS.html) | Arquivos com várias notas cada; exigem recorte |
| Philharmonia | Sim **[NV]** | articulações **[NV]** | Termos próprios: uso livre, inclusive comercial, mas não podem ser vendidas nem redistribuídas "as is" como amostras ou instrumento | [página](https://philharmonia.co.uk/resources/sound-samples/) | Não incluir no repositório nem distribuir com o app |
| Sonatina Symphonic Orchestra | Sim | Sim / sim / sim | Creative Commons Sampling Plus 1.0 (licença descontinuada pela CC **[NV nesta pesquisa]**) | [GitHub](https://github.com/peastman/sso) | Vibrato gravado nas amostras |
| Virtual Playing Orchestra | **[NV]** | **[NV]** | Mista: Sampling Plus 1.0, CC BY-SA 3.0, CC0 e termos das fontes | [página](https://virtualplaying.com/virtual-playing-orchestra/) | Licença difícil de rastrear por amostra |
| FluidR3_GM (midi-js) | Não dá para afirmar **[NV]** | programa GM de cello; pizzicato GM é de cordas em geral **[INF]** | CC BY 3.0 | [GitHub](https://github.com/gleitz/midi-js-soundfonts) | Qualidade General MIDI |
| MusyngKite (midi-js) | idem | idem | CC BY-SA 3.0 | [GitHub](https://github.com/gleitz/midi-js-soundfonts) | Compartilha-igual; fonte padrão do `Soundfont` no smplr **[INF]** |

Não encontrei cello solo sob **CC BY** com as três articulações e licença confirmada. VCSL é CC0, mas não vi cello na listagem de cordofones ([repo](https://github.com/sgossner/VCSL)). Freepats não pôde ser consultado (HTTP 403) **[NV]**. Os cellos mais novos da Karoryfer (Merciful Cello, Vengeful Cello) são comerciais, segundo o [índice SFZ Instruments](https://sfzinstruments.github.io/strings/). O site da loja Karoryfer não resolveu por DNS nesta sessão **[NV]**.

### Contrabaixo e piano

| Biblioteca | Conteúdo | Licença | URL |
|---|---|---|---|
| VSCO 2 CE Solo Contrabass (já usado) | pizz, spic, sustain com e sem vibrato, tremolo | CC0 1.0 | [GitHub](https://github.com/sgossner/VSCO-2-CE/tree/master/Strings/Solo%20Contrabass) |
| Karoryfer Meatbass (mesmo contrabaixo Rubner 1958 de D. Smolken, da linha abaixo) | arco e pizz, com round-robin | `LICENSE` CC0 1.0 | [GitHub](https://github.com/sfzinstruments/karoryfer.meatbass) |
| D. Smolken double bass | arco e pizz | `LICENSE` CC0 1.0 (o `readme.txt` antigo diz "royalty-free") | [GitHub](https://github.com/sfzinstruments/dsmolken.double-bass) |
| VSCO 2 CE Upright Piano (já usado) | piano de armário | CC0 1.0 | [GitHub](https://github.com/sgossner/VSCO-2-CE) |
| VCSL | pianos Kawai e Steinway B; armários Knight e Yamaha | CC0 | [GitHub](https://github.com/sgossner/VCSL/tree/master/Chordophones/Zithers) |
| Salamander Grand Piano | piano de cauda | CC BY 3.0 | [GitHub](https://github.com/sfzinstruments/SalamanderGrandPiano) |
| Splendid Grand Piano | piano de cauda | domínio público (amostras AKAI), segundo o README | [GitHub](https://github.com/sfzinstruments/SplendidGrandPiano) |

## 4. Acordes, batida e tonalidade

| Ferramenta | Versão | Licença | Windows + Python 3.14 | Faz | Fontes |
|---|---|---|---|---|---|
| librosa | 1.1.0 (14/12/2026) | ISC | Sim: pacote puro, exige Python >= 3.13; numba, llvmlite, numpy, scipy, scikit-learn e soxr têm wheel | batida, tempo, chroma; tonalidade e acordes você implementa | [PyPI](https://pypi.org/project/librosa/) |
| Essentia | 2.1b6.dev1438 (19/05/2026) | AGPL-3.0 | **Não via pip**: wheels `cp314` só para macOS e Linux | batida, tonalidade, acordes | [PyPI](https://pypi.org/project/essentia/#files) |
| essentia.js | 0.1.3 (24/06/2021) | AGPL-3.0 | WASM no navegador | idem, parcial | [repo](https://github.com/MTG/essentia.js) |
| madmom | 0.16.1 (14/11/2018) | código BSD; **modelos CC BY-NC-SA 4.0** | PyPI sem wheel; o beat_this informa que o pacote do PyPI só aceita Python < 3.10. Compilar do GitHub no 3.14 **[NV]** | batida, downbeat, acordes, tonalidade | [LICENSE](https://github.com/CPJKU/madmom/blob/main/LICENSE) |
| lv-chordia (ISMIR 2019) | 1.1.0 (11/07/2026) | MIT | Dependências com wheel (torch, h5py), mas a combinação com librosa 1.1.0 é **[NV]**: exige apenas `librosa>=0.7.2`. Se falhar, usar ambiente separado com librosa < 1.0. Usa `pydub`, que pode exigir `audioop-lts` no 3.13+ **[NV]** | acordes com vocabulário grande (inclui jazz) | [PyPI](https://pypi.org/project/lv-chordia/), [repo](https://github.com/music-x-lab/ISMIR2019-Large-Vocabulary-Chord-Recognition) |
| BTC-ISMIR19 | sem release (último push 23/05/2020) | MIT | Código de pesquisa; exige adaptação **[INF]** | acordes (maj/min ou vocabulário grande) | [repo](https://github.com/jayg996/BTC-ISMIR19) |
| autochord | 0.1.4 (07/10/2021) | MIT | Arriscado **[INF]**: depende de `vamp` (só código-fonte, 2015), plugin NNLS e TensorFlow; binário do plugin para Windows **[NV]** | 25 classes (maj, min, N); acurácia informada pelo autor: 67,33% | [PyPI](https://pypi.org/project/autochord/) |
| Chordino (NNLS-Chroma) | sem release no GitHub (push 24/04/2020) | GPL-2.0 | Plugin Vamp; binário Windows e host no 3.14 **[NV]**. Wrapper `chord-extractor` 0.1.3 é GPL-2.0 | acordes | [repo](https://github.com/c4dm/nnls-chroma), [wrapper](https://github.com/ohollo/chord-extractor) |
| Beat This! (ISMIR 2024) | 1.1.0 (14/04/2026) | MIT (código e pesos); o autor alerta sobre o material de treino | torch 2.15.0 tem wheel `cp314`; torchaudio 2.11.1 tem wheel `py3-none-win_amd64`. Combinação das versões **[NV]** | batida e downbeat (não faz acordes) | [repo](https://github.com/CPJKU/beat_this) |

**Recomendação:** rodar a análise offline em Python e gravar JSON para o app. Começar com librosa (batida, tempo, tonalidade por perfis de Krumhansl sobre o chroma) e lv-chordia (acordes). Se o downbeat sair ruim, acrescentar Beat This!. Tratar tudo como sugestão editável: não comparei acurácia entre os modelos. Evitar madmom (modelos não comerciais) e Essentia (sem wheel Windows, AGPL). O librosa 1.1.0 tem dois dias; se algo quebrar, fixar a versão anterior.

## 5. Time-stretch das bases gravadas

| Opção | Versão | Licença | Navegador / Windows | Serve para exportar WAV? | Fontes |
|---|---|---|---|---|---|
| `HTMLMediaElement.preservesPitch` | nativo | sem custo | Chrome/Edge 86+, Firefox 101+, Safari 17.2+ (antes, com prefixo `webkit`) | **Não**: `createMediaElementSource` existe só no `AudioContext` de tempo real **[INF para o render offline]** | [compat](https://github.com/mdn/browser-compat-data/blob/main/api/HTMLMediaElement.json), [MDN](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/createMediaElementSource) |
| Rubber Band Library | 4.0.0 (25/10/2024) | GPL-2.0+ ou comercial | CLI para Windows; no navegador, `rubberband-wasm` 3.3.0 (GPLv2) ou `rubberband-web` 0.2.1 (GPL-2.0+, 2022); `pyrubberband` 0.4.0 chama o CLI | Sim | [site](https://breakfastquay.com/rubberband/), [repo](https://github.com/breakfastquay/rubberband), [wasm](https://www.npmjs.com/package/rubberband-wasm) |
| SoundTouch / SoundTouchJS | `soundtouchjs` 0.3.0; `@soundtouchjs/audio-worklet` 2.1.1 (03/08/2026) | original em C++: LGPL-2.1. Porta JS: o `LICENSE` atual do repositório é MPL-2.0 e o README diz que deixou a LGPL; o pacote npm antigo `soundtouchjs` 0.3.0 ainda declara LGPL-2.1 | AudioWorklet | Sim **[INF]** | [original](https://www.surina.net/soundtouch/), [JS](https://github.com/cutterbl/SoundTouchJS) |
| Signalsmith Stretch | 1.3.2 (npm 27/06/2025) | MIT | WASM/AudioWorklet | Sim **[INF, testar em `OfflineAudioContext`]** | [repo](https://github.com/Signalsmith-Audio/signalsmith-stretch), [npm](https://www.npmjs.com/package/signalsmith-stretch) |

**Recomendação:** manter `preservesPitch` (já em `src/audio/engine.ts`) para o estudo em tempo real. Para exportar o mix com a base alterada, processar o `AudioBuffer` com Signalsmith Stretch. Rubber Band só se a licença GPL for aceitável para o app inteiro ou com licença comercial. Comparar a qualidade de ouvido com as suas bases; não testei.

## 6. MIDI e MusicXML

| Biblioteca | Versão | Licença | Uso | Fonte |
|---|---|---|---|---|
| `@tonejs/midi` | 2.0.28 (2022) | MIT | ler e gravar MIDI em JS | [npm](https://www.npmjs.com/package/@tonejs/midi) |
| `midi-file` | 1.2.4 (2023) | MIT | MIDI de baixo nível | [npm](https://www.npmjs.com/package/midi-file) |
| mido | 1.3.3 | MIT | MIDI em Python (puro) | [PyPI](https://pypi.org/project/mido/) |
| music21 | 10.5.2 | BSD-3-Clause | MusicXML e MIDI, análise; Python >= 3.11 | [PyPI](https://pypi.org/project/music21/) |
| partitura | 1.9.1 | Apache-2.0 | MusicXML, MIDI, MEI; Python >= 3.10 | [PyPI](https://pypi.org/project/partitura/) |

**Recomendação:** gerar MIDI e MusicXML no próprio app a partir do modelo de notas (o subconjunto de uma linha de baixo é pequeno **[INF]**). Usar music21 nos scripts para validar ou importar.

## Pendências para verificar

1. Baixar o Karoryfer x bigcat, conferir formato e tamanho dos arquivos e ouvir pizzicato, sustain e staccato.
2. Criar um ambiente virtual no 3.14 e testar `librosa` e `lv-chordia` (inclusive a questão do `pydub`).
3. Testar Signalsmith Stretch dentro de `OfflineAudioContext`.
4. Consultar a loja Karoryfer e o Freepats quando estiverem acessíveis.
5. Antes de distribuir o app, revisar as licenças GPL/AGPL/LGPL e juntar os créditos das amostras CC BY.
