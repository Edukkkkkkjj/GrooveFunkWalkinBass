import { describe, expect, it } from 'vitest';
import { computeHalfPageTurn, recommendedWindowSystems } from '../src/core/scoreTurn';

describe('Virada Antecipada de Sistemas (Half-Page Turn)', () => {
  it('com janela de 4 sistemas (8 no total), troca a metade superior ao entrar no sistema 3 e cicla no Loop', () => {
    // Sistemas 1 e 2 (índices 0 e 1): exibe 1, 2 no topo e 3, 4 embaixo em ordem natural
    for (const active of [0, 1]) {
      const s = computeHalfPageTurn({ totalSystems: 8, activeSystem: active, windowSize: 4, loop: true });
      expect(s.halfTurnActive).toBe(true);
      expect(s.top.map(x => x.systemIndex)).toEqual([0, 1]);
      expect(s.bottom.map(x => x.systemIndex)).toEqual([2, 3]);
      expect(s.topIsUpcoming).toBe(false);
      expect(s.bottomIsUpcoming).toBe(false);
      expect(s.dividerLabel).toBeNull();
    }

    // Ao entrar no sistema 3 (índice 2) e 4 (índice 3): topo (1 e 2 já tocados) vira antecipadamente para 5 e 6!
    for (const active of [2, 3]) {
      const s = computeHalfPageTurn({ totalSystems: 8, activeSystem: active, windowSize: 4, loop: true });
      expect(s.top.map(x => x.systemIndex)).toEqual([4, 5]);
      expect(s.bottom.map(x => x.systemIndex)).toEqual([2, 3]);
      expect(s.topIsUpcoming).toBe(true);
      expect(s.bottomIsUpcoming).toBe(false);
      expect(s.dividerLabel).toContain('Próximos');
    }

    // Ao voltar ao topo nos sistemas 5 e 6 (índices 4 e 5): metade de baixo vira antecipadamente para 7 e 8!
    for (const active of [4, 5]) {
      const s = computeHalfPageTurn({ totalSystems: 8, activeSystem: active, windowSize: 4, loop: true });
      expect(s.top.map(x => x.systemIndex)).toEqual([4, 5]);
      expect(s.bottom.map(x => x.systemIndex)).toEqual([6, 7]);
      expect(s.topIsUpcoming).toBe(false);
      expect(s.bottomIsUpcoming).toBe(true);
      expect(s.dividerLabel).toContain('Próximos');
    }

    // Nos sistemas 7 e 8 (índices 6 e 7) COM loop: topo já antecipa 1 e 2 (volta ao início)!
    for (const active of [6, 7]) {
      const s = computeHalfPageTurn({ totalSystems: 8, activeSystem: active, windowSize: 4, loop: true });
      expect(s.top.map(x => x.systemIndex)).toEqual([0, 1]);
      expect(s.bottom.map(x => x.systemIndex)).toEqual([6, 7]);
      expect(s.topIsUpcoming).toBe(true);
      expect(s.top.every(x => x.wrappedLoop)).toBe(true);
      expect(s.dividerLabel).toContain('volta ao início');
    }

    // Nos sistemas 7 e 8 SEM loop: topo mantém 5 e 6 já tocados sem saltar
    const noLoop = computeHalfPageTurn({ totalSystems: 8, activeSystem: 6, windowSize: 4, loop: false });
    expect(noLoop.top.map(x => x.systemIndex)).toEqual([4, 5]);
    expect(noLoop.topIsUpcoming).toBe(false);
    expect(noLoop.top.every(x => x.status === 'played')).toBe(true);
  });

  it('em telas menores (celular, janela de 2 sistemas), aplica a virada antecipada 1-a-1', () => {
    const s0 = computeHalfPageTurn({ totalSystems: 4, activeSystem: 0, windowSize: 2, loop: true });
    expect(s0.top.map(x => x.systemIndex)).toEqual([0]);
    expect(s0.bottom.map(x => x.systemIndex)).toEqual([1]);

    const s1 = computeHalfPageTurn({ totalSystems: 4, activeSystem: 1, windowSize: 2, loop: true });
    expect(s1.top.map(x => x.systemIndex)).toEqual([2]); // topo já carrega sistema 3!
    expect(s1.bottom.map(x => x.systemIndex)).toEqual([1]);
    expect(s1.topIsUpcoming).toBe(true);

    const s2 = computeHalfPageTurn({ totalSystems: 4, activeSystem: 2, windowSize: 2, loop: true });
    expect(s2.top.map(x => x.systemIndex)).toEqual([2]);
    expect(s2.bottom.map(x => x.systemIndex)).toEqual([3]);
    expect(s2.bottomIsUpcoming).toBe(true);

    const s3 = computeHalfPageTurn({ totalSystems: 4, activeSystem: 3, windowSize: 2, loop: true });
    expect(s3.top.map(x => x.systemIndex)).toEqual([0]); // volta ao início preparada no topo!
    expect(s3.bottom.map(x => x.systemIndex)).toEqual([3]);
    expect(s3.top[0].wrappedLoop).toBe(true);
  });

  it('lida com quantidade ímpar de sistemas, partituras curtas e modo rolagem livre', () => {
    // 5 sistemas com janela 4: no sistema 5 (índice 4) com loop, baixo antecipa [0, 1]
    const odd = computeHalfPageTurn({ totalSystems: 5, activeSystem: 4, windowSize: 4, loop: true });
    expect(odd.top.map(x => x.systemIndex)).toEqual([4]);
    expect(odd.bottom.map(x => x.systemIndex)).toEqual([0, 1]);
    expect(odd.bottomIsUpcoming).toBe(true);

    // Partitura que já cabe inteira (3 sistemas em janela de 4): sem virada
    const short = computeHalfPageTurn({ totalSystems: 3, activeSystem: 2, windowSize: 4, loop: true });
    expect(short.halfTurnActive).toBe(false);
    expect(short.top.map(x => x.systemIndex)).toEqual([0, 1, 2]);
    expect(short.bottom).toEqual([]);

    // Modo rolagem livre: mostra todos os 8 sistemas em ordem contínua
    const free = computeHalfPageTurn({ totalSystems: 8, activeSystem: 3, windowSize: 4, loop: true, mode: 'scroll' });
    expect(free.halfTurnActive).toBe(false);
    expect(free.top.map(x => x.systemIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('adapta a janela de sistemas visíveis à altura da tela (celular, desktop, monitor alto)', () => {
    expect(recommendedWindowSystems(680)).toBe(2);   // celular
    expect(recommendedWindowSystems(1020)).toBe(4);  // desktop / 27"
    expect(recommendedWindowSystems(1440)).toBe(6);  // monitor vertical alto
  });
});
