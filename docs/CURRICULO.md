# Currículo do Groove Lab

## Auditoria do que existia (12 fases + Módulo 1)

- As 12 fases são um **roteiro de estudo de uma música**, não uma formação: pressupõem leitura em clave de fá, figuras, acordes e arpejos. Passaram para Praticar / "Fases e conceitos".
- Módulo 1 (Ré maior) exige armadura, sustenidos, figuras e tríades. É aplicação do Nível 4, não primeira aula.
- Versões de linha (raiz, two, walking…) eram oferecidas juntas, sem ordem. Nas atividades de Praticar aparece só o necessário.

## Correções na proposta inicial (pré-requisitos)

| Mudança | Motivo |
|---|---|
| Nova aula "grave e agudo" antes do pentagrama | A pauta representa altura; é preciso ouvi-la primeiro. |
| Nova aula "tom, semitom e acidentes" no Nível 1 | Faltava; escalas e Ré maior dependem dela. |
| Armadura de clave no Nível 3, depois da escala maior | Faltava. |
| Fórmula de compasso vai do Nível 1 para o 2, depois das figuras | "4/4" não se explica sem semínima. |
| "O que é uma nota" (3.1) removido | Repetia 1.1 e 1.4. |
| "Pulsação" do Nível 5 removida | Repetia 1.8. |
| Síncope só no fim do Nível 2; no 5 é aplicação | Evita aula duplicada. |
| "Fundamental, terça e quinta" só depois das tríades | Pré-requisito. |

Altura: usa-se a notação científica (Dó central = C4; muitos métodos brasileiros chamam de Dó3, e a aula 1.6 avisa).

## Nível 1 — Fundamentos da notação (implementado)

| Aula | Objetivo verificável | Pré-requisito | Aprovação |
|---|---|---|---|
| 1.1 Grave e agudo | Comparar a altura de duas notas | — | 5/6 |
| 1.2 Pentagrama | Localizar linhas e espaços | 1.1 | 7/8 |
| 1.3 Claves de fá e sol | Dizer a linha de referência | 1.2 | 4/5 |
| 1.4 Nomes e cordas soltas | Ler C2 G2 D3 A3 e achá-las no braço | 1.3 | 7/8 |
| 1.5 Notas da pauta | Ler G2–A3 (nome, pauta, braço) | 1.4 | 8/10 |
| 1.6 Linhas suplementares | Ler C2–F2, B3, C4 | 1.5 | 7/8 |
| 1.7 Tom, semitom, acidentes | Distinguir distâncias e sinais | 1.5 | 7/8 |
| 1.8 Pulsação | Marcar 16 pulsos a 70 BPM, erro médio ≤ 90 ms | 1.1 | 3/4 + ritmo |

Cada aula: ideia → visual progressivo → som → cello → interação → exercício sorteado → resumo. Erro mostra outra explicação e a pergunta volta uma vez. Cada prova inclui revisão das duas aulas anteriores (não conta na nota). Há teste de nivelamento (9/10) que marca 1.1–1.7; a 1.8 sempre é feita tocando.

## Níveis 2 a 4 (implementados; não testados com iniciante)
- Nível 2, ritmo (7 aulas, `src/learn/level2.ts`): figuras, compasso, pausas, colcheias, semicolcheias, ponto e ligadura, contratempo e síncope.
- Nível 3, harmonia (8 aulas, `level3.ts`): intervalos, escala maior, armadura, menores, tríades, qualidades, tétrades, campo harmônico.
- Nível 4, linhas de baixo (7 aulas, `level4.ts`): arpejo, fundamental, quinta, terça, uma nota por tempo, linha simples, aproximação.

## Níveis 5 a 10 (planejados, sem aulas)
- 5 Groove e ritmo aplicado · 6 Walking bass · 7 Harmonia aplicada ao baixo · 8 Vocabulário musical · 9 Estilos · 10 Criação e improvisação.
- As unidades de cada um estão em `PLANNED`, em `src/learn/lessons.ts`.

Validar os Níveis 2 a 4 com o aluno antes de continuar.

## Critérios antes de dar uma aula por pronta

Correção musical; pré-requisitos cumpridos; linguagem simples; visual legível; áudio igual ao conceito; exercício mede o que foi ensinado; cello correto; só o necessário na tela; ligação com a próxima. Os gabaritos são testados em `tests/learn.test.ts`; clareza para um iniciante real **ainda não foi validada com uma pessoa**.
