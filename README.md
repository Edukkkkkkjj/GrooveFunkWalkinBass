# Groove Lab

Aplicativo local para estudar linhas de baixo, harmonia e groove no violoncelo (C2 G2 D3 A3).

## Iniciar
Duplo clique em `iniciar.bat`, ou:

    npm install
    npm run instrumentos     # só na primeira vez (samples CC0; precisa de Python e git)
    npm run dev

Use Chrome ou Edge. O áudio só começa depois de um clique seu (regra do navegador).
Atalhos: espaço toca/pausa; Ctrl+Z / Ctrl+Y desfaz/refaz.

## Requisitos
Node 24, Python 3.14 (`pip install -r requirements.txt`), FFmpeg no PATH, git.

## Onde está cada coisa
| Tela | O que faz |
|---|---|
| Início | a próxima aula e o progresso |
| Aprender | trilha com aulas animadas (Nível 1: 8 aulas), exercícios, teste de nivelamento |
| Praticar | atividades focadas sobre o Módulo 1 (só o que cada uma precisa) |
| Laboratório | estúdio completo: versões de linha, comparar, partitura, braço, mixer, grade, exportação |
| Mais… | 12 fases e conceitos, Técnica, Biblioteca (8 gravações e 31 bases originais), Importar, Agentes, Configurações |

Currículo: `docs/CURRICULO.md`. Andamento e sincronia: `docs/SINCRONIA.md`.

## Áudio
Cello solo (pizzicato/arco) da Karoryfer x bigcat; contrabaixo e piano do VSCO 2 CE (todos CC0). Bateria, piano elétrico e cliques são sintetizados.
Se o som sair atrasado em fones Bluetooth, use fones com fio: o cursor compensa só a latência que o navegador informa.

## Playbacks
    python scripts/playback_scout.py pesquisar "funk backing track"
    npm run playbacks:baixar      # só baixa o que foi auditado e aprovado
    npm run playbacks:analisar
    npm run licencas
    npm run duplicados
    npm run catalogo

Regras: só CC0, domínio público, CC BY e CC BY-SA; YouTube apenas como descoberta. Toda ação fica em `library/metadata/actions.log`.
CC BY / BY-SA exigem crédito (ver a ficha na Biblioteca); se publicar algo derivado de CC BY-SA, use a mesma licença.
Depois de uma nova análise, apague o projeto salvo daquela faixa para receber o novo mapa de pulsos.

## Exportação
MIDI, WAV, MusicXML, projeto JSON e PDF (impressão do navegador). O WAV não inclui a gravação original.
Backup de projetos e progresso: tela Configurações (os dados ficam no navegador). Áudios importados não entram no backup.

## Agentes e skills (Claude Code)
13 agentes em `.claude/agents/`, 9 skills em `.claude/skills/`. Abra o Claude Code nesta pasta (sessão nova) e peça, por exemplo, "use o playback-scout para procurar bases de soul". Nenhum MCP server é necessário.

## Testes
    npm test
    npm run build

## Ainda NÃO implementado
- Aulas dos Níveis 5 a 10 (só planejadas). Os Níveis 1 a 4 ainda não foram testados com um iniciante de verdade.
- Análise do vídeo de referência (o arquivo não foi enviado; o script já aceita vídeo).
- 10 gravações por gênero (ver contagem na Biblioteca); hoje são 6 de jazz (andamento variável), 2 de funk e nenhuma de soul/R&B.
- Importar MIDI, MXL, PDF e imagens (Audiveris não instalado).
- Exportar MP4; separar stems pela interface.
- Avaliação automática de ritmo/afinação da sua execução.
- Samples de baixo elétrico, guitarra, órgão e percussão; contagem falada.
- Tercinas na notação; detecção automática de seções, inversões e mudanças dentro do compasso.
- Gêneros além de jazz, funk, soul/R&B e bossa.
- Edições de métodos (Dotzauer, Popper etc.).
