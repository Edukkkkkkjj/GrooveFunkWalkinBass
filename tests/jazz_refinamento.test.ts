import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { JAZZ_THEMES } from '../src/data/jazzClub';
import {
  MAX_JAZZ_THEME_BARS,
  StorageLike,
  appendFourBarsWithHarmony,
  assignSoloWithAccomp,
  cloneAsCustomTheme,
  createBlankCustomTheme,
  loadCustomJazzThemes,
  removeFourBars,
  resolveControlMode,
  saveCustomJazzTheme,
  transposeJazzTheme,
} from '../src/core/jazzCustomThemes';
import { countSoloChannels, evaluateSoloMapAtBar } from '../src/core/spotlightEngine';
import { BAND_PRESETS } from '../src/core/arrangementEngine';
import { hornArticulationPlan } from '../src/core/hornArticulation';

function makeMemStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
  };
}

describe('Refinamento Clube de Jazz — Expansão até 64 Compassos e Autopreenchimento', () => {
  it('expande a grade até 64 compassos e preenche automaticamente os 4 novos compassos com harmonia', () => {
    expect(MAX_JAZZ_THEME_BARS).toBe(64);

    // Começa com Blues em F (12 compassos)
    const expanded16 = appendFourBarsWithHarmony(JAZZ_THEMES[0]);
    expect(expanded16.bars).toBe(16);
    const bars16 = expanded16.chart.split('|').map(b => b.trim());
    expect(bars16).toHaveLength(16);
    // Os 4 novos compassos copiam os últimos 4 compassos do Blues (Gm7 | C7 | F7 D7 | Gm7 C7) e nunca ficam vazios
    expect(bars16.slice(12)).toEqual(['Gm7', 'C7', 'F7 D7', 'Gm7 C7']);

    // Expande repetidamente até o teto exato de 64 compassos
    let cur = expanded16;
    for (let i = 0; i < 20; i++) {
      cur = appendFourBarsWithHarmony(cur);
    }
    expect(cur.bars).toBe(64);
    expect(cur.chart.split('|').map(b => b.trim()).every(b => b.length > 0)).toBe(true);

    // Tema novo em branco também aceita até 64 compassos e removeFourBars reduz preservando mínimo 4
    const blank64 = createBlankCustomTheme({ title: 'Forma Longa', key: 'C', bpm: 120, bars: 64 });
    expect(blank64.bars).toBe(64);
    expect(removeFourBars(blank64).bars).toBe(60);
  });

  it('resolve "%" ao copiar padrão harmônico de temas modais ao adicionar +4 compassos', () => {
    const modal = JAZZ_THEMES[2]; // Jazz Modal em Dm com muitos '%'
    const expanded = appendFourBarsWithHarmony(modal);
    expect(expanded.bars).toBe(20);
    const added = expanded.chart.split('|').map(b => b.trim()).slice(16);
    expect(added).toEqual(['Dm7', 'Dm7', 'Dm7', 'A7']);
  });
});

describe('Refinamento Clube de Jazz — Acompanhamento Customizado por Solo & Exclusividade dos 4 Níveis', () => {
  it('salva acompanhamento básico ou personalizado junto ao tema no localStorage e executa no motor', () => {
    const storage = makeMemStorage();
    let custom = cloneAsCustomTheme(JAZZ_THEMES[0], 'Blues com Solo Personalizado');

    // Bloco 1 (comp. 0..3): Trompete acompanhado APENAS por Bateria e Baixo (sem piano)
    custom = assignSoloWithAccomp(custom, 0, 3, 'trumpet', ['drums', 'bass']);
    // Bloco 2 (comp. 4..7): Aluno com "Manter o básico" (null)
    custom = assignSoloWithAccomp(custom, 4, 7, 'student', null);

    saveCustomJazzTheme(custom, storage);
    const loaded = loadCustomJazzThemes(storage)[0];
    expect(loaded.soloMap?.[0]).toBe('trumpet');
    expect(loaded.soloAccompMap?.[0]).toEqual(['drums', 'bass']);
    expect(loaded.soloMap?.[4]).toBe('student');
    expect(loaded.soloAccompMap?.[4]).toBeUndefined();

    // Preserva soloAccompMap ao transpor
    const transposed = transposeJazzTheme(loaded, 'Bb');
    expect(transposed.soloAccompMap?.[0]).toEqual(['drums', 'bass']);

    // SpotlightEngine aplica exatamente os canais escolhidos no bloco 1, mantendo SOLO <= 1
    const baseRoles = BAND_PRESETS[3].roles;
    const snap = evaluateSoloMapAtBar(1, loaded.bars, loaded.soloMap, baseRoles, 'open', loaded.soloAccompMap)!;
    expect(snap.roles.trumpet).toBe('SOLO');
    expect(snap.roles.drums).toBe('COMP');
    expect(snap.roles.bass).toBe('COMP');
    expect(snap.roles.keys).toBe('MUTED');
    expect(snap.roles.guitar).toBe('MUTED');
    expect(snap.roles.sax).toBe('MUTED');
    expect(countSoloChannels(snap.roles)).toBe(1);
  });

  it('garante exclusividade clara entre os 4 Níveis de Controle e limpeza visual sem dropdowns duplicados', () => {
    const l1 = resolveControlMode(1);
    const l2 = resolveControlMode(2);
    const l3 = resolveControlMode(3);
    const l4 = resolveControlMode(4);

    // Apenas Nível 1 permite Passa a Bola automático; apenas Nível 3 executa Mapa de Solos manual
    expect(l1.allowAutoTrading).toBe(true);
    expect(l1.allowManualSoloMap).toBe(false);
    expect(l2.allowAutoTrading).toBe(false);
    expect(l2.allowManualSoloMap).toBe(false);
    expect(l2.disarmAutoTradingOnEnter).toBe(true);
    expect(l3.allowAutoTrading).toBe(false);
    expect(l3.allowManualSoloMap).toBe(true);
    expect(l3.disarmAutoTradingOnEnter).toBe(true);
    expect(l4.authority).toBe('piano-roll');

    // UI limpa: sem dropdown duplicado gsolo-select na Grade e barra fixa presente
    const gridCode = readFileSync(resolve(process.cwd(), 'src/ui/JazzClubGrid.tsx'), 'utf8');
    expect(gridCode).not.toContain('gsolo-select');
    expect(gridCode).toContain('Aplicar ao Bloco (4 comp.)');
    expect(gridCode).toContain('Compasso Único');
    expect(gridCode).toContain('Manter o básico');
    expect(gridCode).toContain('Personalizar acompanhamento');

    const clubCode = readFileSync(resolve(process.cwd(), 'src/ui/JazzClub.tsx'), 'utf8');
    expect(clubCode).toContain('jazz-sticky-bar');
    expect(clubCode).toContain('Abrir Mesa de Som');
    expect(clubCode).toContain('<b>Dica do Clube:</b> {activeTheme.tip}');
  });
});

describe('Refinamento Clube de Jazz — Timbre Orgânico de Trombone e Trompete', () => {
  it('abre o brilho do filtro dinamicamente nos primeiros 30–60 ms conforme a velocity', () => {
    const tptLoud = hornArticulationPlan({ inst: 'trumpet', artic: 'normal', vel: 0.9 }, 0.8, 'open', 0.5);
    const tptSoft = hornArticulationPlan({ inst: 'trumpet', artic: 'normal', vel: 0.4 }, 0.8, 'open', 0.5);

    expect(tptLoud.lowpassEnv[0].v).toBeLessThan(tptLoud.lowpassEnv[1].v);
    expect(tptLoud.lowpassEnv[1].t).toBeGreaterThanOrEqual(0.03);
    expect(tptLoud.lowpassEnv[1].t).toBeLessThanOrEqual(0.06);
    expect(tptLoud.lowpass).toBeGreaterThan(tptSoft.lowpass);
  });

  it('dá corpo quente ao Trombone (180–350 Hz), suaviza agudos (< 2,5 kHz), tem transiente de ar (15–30 ms) e vibrato tardio (>= 1.5 tempos)', () => {
    const beatSec = 0.5; // 120 BPM -> 1.5 tempos = 0.75 s
    const tbnLong = hornArticulationPlan({ inst: 'trombone', artic: 'normal', vel: 0.85 }, 1.0, 'open', beatSec);
    const tptNormal = hornArticulationPlan({ inst: 'trumpet', artic: 'normal', vel: 0.85 }, 1.0, 'open', beatSec);
    const tbnShort = hornArticulationPlan({ inst: 'trombone', artic: 'normal', vel: 0.85 }, 0.4, 'open', beatSec);

    // Corpo quente em 180–350 Hz + brilho metálico quente até 3,2–3,8 kHz (sem excesso de abafamento)
    expect(tbnLong.warmth.hz).toBeGreaterThanOrEqual(180);
    expect(tbnLong.warmth.hz).toBeLessThanOrEqual(350);
    expect(tbnLong.warmth.db).toBeGreaterThanOrEqual(3.5);
    expect(tbnLong.lowpass).toBeGreaterThanOrEqual(2800);
    expect(tbnLong.lowpass).toBeLessThanOrEqual(3800);
    // Ataque do trombone mais arredondado que o do trompete
    expect(tbnLong.gain[1].t).toBeGreaterThan(tptNormal.gain[1].t);

    // Transiente de ar curto (15–30 ms)
    expect(tbnLong.breath.dur).toBeGreaterThanOrEqual(0.015);
    expect(tbnLong.breath.dur).toBeLessThanOrEqual(0.03);
    expect(tptNormal.breath.dur).toBeGreaterThanOrEqual(0.015);
    expect(tptNormal.breath.dur).toBeLessThanOrEqual(0.03);

    // Vibrato tardio só em notas longas (>= 1.5 tempos)
    expect(tbnLong.vibrato).not.toBeNull();
    expect(tbnLong.vibrato!.delaySec).toBeGreaterThan(0.15);
    expect(tbnShort.vibrato).toBeNull();
  });
});
