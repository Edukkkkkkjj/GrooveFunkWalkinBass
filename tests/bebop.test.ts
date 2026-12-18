import { describe, expect, it } from 'vitest';
import {
  BEBOP_KEYS, BEBOP_SCALES, BebopScaleKind, ENCLOSURE_STYLES, EnclosureStyle,
  buildBebopContour, buildBebopIiVI, buildBebopScale, buildBebopTurnaround, buildEnclosure,
} from '../src/core/bebop';
import { playable } from '../src/core/cello';
import { LEVEL8_BEBOP } from '../src/learn/bebop';
import { ALL } from '../src/learn/curriculum';
import { examQuestions } from '../src/learn/lessons';

const ALL_KINDS: BebopScaleKind[] = ['dominante', 'maior', 'dorica', 'menor-melodica', 'menor-harmonica'];

describe('Bebop Instrumental no Violoncelo (C2–G2–D3–A3)', () => {
  it('todas as 5 escalas bebop têm exatamente 8 notas e alinham notas do acorde nas cabeças dos tempos', () => {
    expect(Object.keys(BEBOP_SCALES)).toHaveLength(5);

    for (const kind of ALL_KINDS) {
      const spec = BEBOP_SCALES[kind];
      expect(spec.steps, kind).toHaveLength(8);

      for (const key of BEBOP_KEYS) {
        const asc = buildBebopScale(key, kind, { descending: false, includeOctave: false });
        const desc = buildBebopScale(key, kind, { descending: true, includeOctave: true });
        expect(asc, `${key} ${kind}`).toHaveLength(8);
        expect(desc, `${key} ${kind} desc`).toHaveLength(9);

        // Todas as notas tocáveis no violoncelo com digitação validada
        for (const n of [...asc, ...desc]) {
          expect(playable(n.midi), `${key} ${kind} ${n.name}`).toBe(true);
          expect(n.fingering).toBeTruthy();
        }
        // Dominante, Maior (6th Dim), Menor Melódica e Menor Harmônica alinham os 4 tons do acorde nos tempos fortes (índices pares)
        if (kind !== 'dorica') {
          const chordToneDownbeats = asc.filter((n, idx) => idx % 2 === 0 && n.isChordTone);
          expect(chordToneDownbeats.length, `${key} ${kind}`).toBe(4);
        } else {
          // Bebop Dórica (1-2-b3-3-4-5-6-b7) é a rotação exata da Bebop Dominante do V7 irmão
          expect(asc.map(n => n.degree)).toEqual(['1', '2', 'b3', '3', '4', '5', '6', 'b7']);
          expect(asc.filter(n => n.isChordTone).length).toBe(4);
        }
      }
    }
    // D Bebop Dórica compartilha exatamente as mesmas 8 classes de altura de G Bebop Dominante
    const dDorPcs = new Set(buildBebopScale('D', 'dorica').map(n => n.midi % 12));
    const gDomPcs = new Set(buildBebopScale('G', 'dominante').map(n => n.midi % 12));
    expect(dDorPcs).toEqual(gDomPcs);
  });

  it('usa extensão 1-2-4 correta na escala Bebop em Ré (D2–E2–F#2 na corda Dó)', () => {
    const dDom = buildBebopScale('D', 'dominante', { includeOctave: true });
    // D2 (38), E2 (40), F#2 (42) -> corda Dó (string 0), dedos 1, 2, 4 (extensão!)
    expect(dDom.slice(0, 3).map(n => n.midi)).toEqual([38, 40, 42]);
    expect(dDom.slice(0, 3).map(n => n.fingering.string)).toEqual([0, 0, 0]);
    expect(dDom.slice(0, 3).map(n => n.fingering.finger)).toEqual([1, 2, 4]);
  });

  it('gera contorno clássico (arpejo ↑ / escala bebop ↓) e enclosures válidos no violoncelo', () => {
    for (const key of BEBOP_KEYS) {
      for (const kind of ALL_KINDS) {
        const contour = buildBebopContour(key, kind);
        expect(contour.length).toBe(13); // 4 notas de arpejo + 9 da descida (8..1)
        expect(contour[0].role).toContain('arpejo');
        expect(contour[contour.length - 1].role).toContain('escala');
        contour.forEach(n => expect(playable(n.midi)).toBe(true));
      }
    }

    const styles = Object.keys(ENCLOSURE_STYLES) as EnclosureStyle[];
    for (const style of styles) {
      for (const target of [41, 43, 45, 48, 50]) {
        const enc = buildEnclosure(target, style);
        const last = enc[enc.length - 1];
        expect(last.midi).toBe(target);
        expect(last.role).toBe('nota-alvo');
        // Deve cercar por cima (> target) e por baixo (< target)
        expect(enc.some(n => n.midi > target)).toBe(true);
        expect(enc.some(n => n.midi < target)).toBe(true);
        enc.forEach(n => expect(playable(n.midi)).toBe(true));
      }
    }
  });

  it('progressões ii–V–I e turnarounds em C, G, D e F têm digitação 100% válida no violoncelo', () => {
    for (const key of BEBOP_KEYS) {
      const iivi = buildBebopIiVI(key);
      const turn = buildBebopTurnaround(key);
      expect(iivi.notes.length).toBe(16);
      expect(turn.notes.length).toBe(16);
      for (const n of [...iivi.notes, ...turn.notes]) {
        expect(playable(n.midi), `${key} ${n.name}`).toBe(true);
        expect(n.fingering.finger).toBeGreaterThanOrEqual(0);
        expect(n.fingering.finger).toBeLessThanOrEqual(4);
      }
    }
  });

  it('aulas 8.7, 8.8 e 8.9 estão integradas na trilha e seus quizzes são íntegros', () => {
    expect(LEVEL8_BEBOP.map(l => l.id)).toEqual(['8.7', '8.8', '8.9']);
    for (const l of LEVEL8_BEBOP) {
      expect(ALL.some(x => x.id === l.id)).toBe(true);
      for (let seed = 1; seed <= 30; seed++) {
        for (const q of examQuestions(l, seed)) {
          if (!q.find) {
            expect(q.options, `${l.id} ${q.prompt}`).toContain(q.answer);
            expect(new Set(q.options).size).toBe(q.options!.length);
          }
        }
      }
    }
  });
});
