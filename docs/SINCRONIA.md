# Andamento e sincronia: o que foi medido e corrigido

## Causas encontradas

| Causa | Efeito | Correção |
|---|---|---|
| Qualquer mudança (trocar de linha, editar, comparar, +BPM) reancorava a grade com folga de 50 ms + latência | Tranco no pulso a cada troca | Agendador próprio (`src/core/scheduler.ts`): trocar o material não mexe na grade |
| Troca de linha no "comparar" decidida pela interface, depois de a volta já estar agendada | Primeiras notas da linha antiga e salto | Decidida no agendador, na virada exata do loop |
| Campo de BPM aplicava a cada tecla ("9" virava 30 antes de "90") | Saltos de andamento | Só aplica com Enter ou ao sair do campo |
| "Lento (70%)" reduzia de novo a cada clique | Andamento caía sozinho na percepção do usuário | Parte sempre do andamento original |
| Gravações estáveis usavam cada pulso detectado | Clique tremendo | Grade constante quando o resíduo é menor que 40 ms |
| 6 gravações de jazz aceleram de propósito ("tempo 60 à 120") | Andamento muda dentro do arquivo | Marcadas como "andamento variável"; o BPM único delas não é confiável |

Descartado: atraso de ataque dos samples (mediana de 2 a 9 ms).

Mudança de BPM pedida por você entra no próximo pulso ainda não agendado, para todos os instrumentos juntos.

## Medições

- Testes com relógio simulado e despertares irregulares (5 a 200 ms): 5 minutos a 80 BPM sem deriva, perda ou repetição; troca de variação, virada de loop, 80→90 BPM, posição do cursor e reinício.
- Chrome, 24 s com 14 trocas de versão: 0 ms de deriva, 224 eventos, 0 atrasados.
- Desvio das gravações em relação a uma grade constante: Out of Step 108,0 BPM (desvio padrão 16 ms); Outta Sight 97,0 BPM (11 ms); as 6 de jazz, 1,9 a 3,4 s.

## Limites

- Não houve escuta humana nem gravação da saída de áudio; as medidas são dos instantes agendados.
- Em gravações, o loop depende do "seek" do elemento de áudio: há uma pequena emenda audível.
