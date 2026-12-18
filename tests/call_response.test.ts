import { describe, expect, it } from 'vitest';
import { barTicks, parseChord, pcOf } from '../src/core/music';
import { playable } from '../src/core/cello';
import { VERSIONS, barRoleOf, isStudentTurn } from '../src/core/generator';
import { buildSong, filterCallResponseAudio, fromBase, lineFor } from '../src/core/project';
import { BASES, MODULE_1 } from '../src/data/bases';

describe('Laboratório — Estilo "Chamada e Resposta" (Call & Response)', () => {
  it('está registrado em VERSIONS como nível 2/3 e alterna compassos ímpares (chamada) e pares (resposta)', () => {
    const spec = VERSIONS.find(v => v.id === 'chamada');
    expect(spec).toBeTruthy();
    expect(spec!.name).toBe('Chamada e Resposta');
    expect(spec!.level).toBeGreaterThanOrEqual(2);
    expect(spec!.level).toBeLessThanOrEqual(3);

    expect([0, 1, 2, 3, 4, 5].map(barRoleOf)).toEqual([
      'chamada', 'resposta', 'chamada', 'resposta', 'chamada', 'resposta',
    ]);

    expect(isStudentTurn(0, 'completo')).toBe(false);
    expect(isStudentTurn(1, 'completo')).toBe(false);
    expect(isStudentTurn(0, 'voce-chamada')).toBe(true);
    expect(isStudentTurn(1, 'voce-chamada')).toBe(false);
    expect(isStudentTurn(0, 'voce-resposta')).toBe(false);
    expect(isStudentTurn(1, 'voce-resposta')).toBe(true);
  });

  it('gera chamadas abertas (terminando fora da fundamental) e respostas firmes ancoradas na fundamental', () => {
    const proj = { ...fromBase(MODULE_1), version: 'chamada' as const, seed: 1 };
    const bar = barTicks(proj.meter);
    const notes = lineFor(proj, 'chamada');
    expect(notes.length).toBeGreaterThan(8);

    // Compasso 1 (ímpar = Chamada): última nota termina em grau aberto (3ª, 5ª ou 7ª — fora da fundamental do acorde)
    const bar0 = notes.filter(n => Math.floor(n.tick / bar) === 0);
    const lastCall = bar0[bar0.length - 1];
    const callChordRootPc = pcOf(parseChord(lastCall.chord)!.root);
    expect(lastCall.midi % 12).not.toBe(callChordRootPc);

    // Compasso 2 (par = Resposta): primeira nota ancora firme na fundamental
    const bar1 = notes.filter(n => Math.floor(n.tick / bar) === 1);
    const firstResp = bar1[0];
    const respChordRootPc = pcOf(parseChord(firstResp.chord)!.root);
    expect(firstResp.midi % 12).toBe(respChordRootPc);

    // Mudar seed ("Gerar outra variação") altera o fraseado mantendo validade
    const varied = lineFor({ ...proj, seed: 5 }, 'chamada');
    expect(varied.map(n => `${n.tick}:${n.midi}`).join()).not.toBe(notes.map(n => `${n.tick}:${n.midi}`).join());
  });

  it('os 3 modos de prática filtram apenas o áudio do baixo na vez do aluno, mantendo bateria e teclado ativos', () => {
    const baseProj = { ...fromBase(MODULE_1), version: 'chamada' as const };
    const bar = barTicks(baseProj.meter);
    const fullNotes = lineFor(baseProj, 'chamada');

    // Modo 1: completo -> toca todas as notas
    expect(filterCallResponseAudio(fullNotes, bar, 'completo').length).toBe(fullNotes.length);

    // Modo 2: você faz a Chamada -> silencia baixo nos compassos ímpares (0, 2, 4, 6), toca nos pares (1, 3, 5, 7)
    const songUserCall = buildSong({ ...baseProj, callMode: 'voce-chamada' });
    const bassUserCall = songUserCall.events.filter(e => e.kind === 'bass');
    expect(bassUserCall.length).toBeGreaterThan(0);
    expect(bassUserCall.every(e => Math.floor(e.tick / bar) % 2 === 1)).toBe(true);
    // Bateria e teclado continuam tocando nos compassos ímpares (vez do aluno)!
    expect(songUserCall.events.some(e => e.kind === 'drum' && Math.floor(e.tick / bar) === 0)).toBe(true);
    expect(songUserCall.events.some(e => e.kind === 'key' && Math.floor(e.tick / bar) === 0)).toBe(true);

    // Modo 3: você faz a Resposta -> toca baixo nos compassos ímpares, silencia nos pares
    const songUserResp = buildSong({ ...baseProj, callMode: 'voce-resposta' });
    const bassUserResp = songUserResp.events.filter(e => e.kind === 'bass');
    expect(bassUserResp.length).toBeGreaterThan(0);
    expect(bassUserResp.every(e => Math.floor(e.tick / bar) % 2 === 0)).toBe(true);
    expect(songUserResp.events.some(e => e.kind === 'drum' && Math.floor(e.tick / bar) === 1)).toBe(true);
  });

  it('todas as bases do app geram Chamada e Resposta com digitação válida no violoncelo e sem sobreposição', () => {
    for (const b of BASES) {
      const p = { ...fromBase(b), version: 'chamada' as const };
      const line = lineFor(p, 'chamada');
      expect(line.length, b.id).toBeGreaterThan(0);
      line.forEach((n, i) => {
        expect(playable(n.midi), `${b.id} midi ${n.midi}`).toBe(true);
        expect(n.fingering, `${b.id} fingering`).toBeTruthy();
        expect(n.why.length, `${b.id} why`).toBeGreaterThan(5);
        if (i > 0) expect(n.tick, `${b.id} ordem`).toBeGreaterThan(line[i - 1].tick);
      });
    }
  });
});
