import { useEffect, useMemo, useRef, useState } from 'react';
import { PPQ, analyzeBass, chordTones, DEGREE_NAME, parseChord, pcOf, pitchName, spellPc, spelledName, chordTone, interval, Degree, third, seventhOrSixth, degreeSemis } from '../core/music';
import { chooseFingering, fingeringText, frameHand, playable } from '../core/cello';
import { nearest, VERSIONS } from '../core/generator';
import { ALL_KEYS, SUGGEST_STYLES, estimateKey, importChords, suggestStyle } from '../core/cifra';
import { RecTag } from './RecTag';
import { BebopLab } from './BebopLab';
import { PitchTuner } from './PitchTuner';
import { CelloHandOutline } from './CelloHandOutline';
import { BASES, Base, EXERCISES, Exercise, LICKS, MODULE_1, PHASES, SAFETY } from '../data/bases';
import { Project, buildRecordingAlignment, fromBase, fromBasePreset, recFor, recForGenre } from '../core/project';
import { PlaybackMetadataV2, resolveLibraryUrl } from '../core/playbackV2';
import { engine, Ev, metronomeEvents } from '../audio/engine';
import { Fingerboard } from './Fingerboard';
import { Progress, backup, deleteAudio, download, emptyProgress, loadProgress, deleteProject, loadProjects, putAudio, resetLearningProgress, saveProject, restore, saveProgress } from './store';

export interface CatalogItem {
  id: string; title: string; author: string; genre: string; pageUrl: string; license: string; licenseUrl: string;
  file: string; checkedAt: string; attribution: string; bassPresent: string; notes?: string;
  v2?: PlaybackMetadataV2;
  analysis?: { bpm: number; bpmConfidence: string; key: string; keyConfidence: number; firstBeatSec: number; durationSec: number; bars: number; meter?: { num: number; den: number }; beats?: number[]; constantTempo?: boolean; chords: { bar: number; time?: number; symbol: string; confidence: number | string }[] } | null;
}

export interface DrumLoop { id: string; title: string; author: string; style: string; bpm: number; bars: number; file: string; license: string; licenseUrl: string; attribution: string; pageUrl: string; checkedAt: string; matchesBases: string[]; notes: string }

type Open = (p: Project) => void;
export const openBase = (b: Base) => loadProjects()[b.id] ?? fromBasePreset(b);

export function Home({ open, go }: { open: Open; go: (tab: string) => void }) {
  const progress = loadProgress(), projects = Object.values(loadProjects());
  const recent = Object.entries(progress).slice(-6).reverse();
  return (
    <div>
      <h2>Comece por aqui</h2>
      <div className="card big">
        <h3>{MODULE_1.title}</h3>
        <p>{MODULE_1.teaches}</p>
        <div className="row"><button className="primary" onClick={() => go('Aprender')}>Abrir as fases</button><button onClick={() => open(openBase(MODULE_1))}>Ir direto ao estúdio</button></div>
      </div>
      <h3>Seu progresso</h3>
      {!recent.length && <p>Nenhuma sessão registrada ainda. O registro é feito por você, na tela Aprender.</p>}
      {recent.map(([id, p]) => {
        const last = p.log[p.log.length - 1];
        return (
          <div className="card" key={id}>
            <b>{BASES.find(b => b.id === id)?.title ?? id}</b>: fase {p.phase} · fases concluídas {p.done.length}/12 · máximo limpo {p.maxBpm || '—'} BPM · {p.reps} repetições
            {last && <p className="hint">Próxima sessão: {last.clean ? `repita a ${last.bpm} BPM e depois teste ${last.bpm + 5} BPM` : `volte a ${Math.max(40, last.bpm - 8)} BPM até sair limpo`} (fase {last.phase}).</p>}
          </div>
        );
      })}
      <h3>Projetos salvos</h3>
      <div className="row wrap">{projects.length ? projects.map(p => <button key={p.id} onClick={() => open(p)}>{p.title}</button>) : <span className="hint">Nenhum.</span>}</div>
    </div>
  );
}

export function Learn({ project, open }: { project: Project; open: Open }) {
  const [section, setSection] = useState('Fases');
  return (
    <div>
      <div className="row">{['Fases', 'Harmonia e inversões', 'Walking e groove', 'Bebop', 'Licks'].map(s => <button key={s} className={section === s ? 'active' : ''} onClick={() => setSection(s)}>{s}</button>)}</div>
      {section === 'Fases' && <Phases project={project} open={open} />}
      {section === 'Harmonia e inversões' && <Harmony open={open} />}
      {section === 'Walking e groove' && <Concepts open={open} />}
      {section === 'Bebop' && <BebopLab />}
      {section === 'Licks' && <Licks />}
    </div>
  );
}

function Phases({ project, open }: { project: Project; open: Open }) {
  const [baseId, setBaseId] = useState(BASES.some(b => b.id === project.baseId) ? project.baseId : MODULE_1.id);
  const base = BASES.find(b => b.id === baseId)!;
  const [prog, setProg] = useState<Progress>(() => loadProgress()[baseId] ?? emptyProgress());
  const [bpm, setBpm] = useState(base.slowBpm);
  useEffect(() => { setProg(loadProgress()[baseId] ?? emptyProgress()); setBpm(base.slowBpm); }, [baseId]);
  const update = (p: Progress) => { setProg(p); saveProgress(baseId, p); };
  const phase = PHASES[prog.phase - 1];
  const log = (clean: boolean) => update({ ...prog, lastBpm: bpm, maxBpm: clean ? Math.max(prog.maxBpm, bpm) : prog.maxBpm, reps: prog.reps + 1, log: [...prog.log, { date: new Date().toISOString().slice(0, 10), phase: prog.phase, bpm, clean }] });
  return (
    <div>
      <label>Música <select value={baseId} onChange={e => setBaseId(e.target.value)}>{BASES.map(b => <option key={b.id} value={b.id}>{b.genre} · {b.title}</option>)}</select></label>
      <p>{base.teaches} <span className="hint">Tom {base.key} · {base.meter.num}/{base.meter.den} · lento {base.slowBpm} / normal {base.bpm} BPM · {base.chart}</span></p>
      <div className="row wrap">{PHASES.map(p => <button key={p.n} className={prog.phase === p.n ? 'active' : ''} onClick={() => update({ ...prog, phase: p.n })}>{prog.done.includes(p.n) ? '✓ ' : ''}{p.n}. {p.title}</button>)}</div>
      <div className="card">
        <h3>Fase {phase.n}: {phase.title}</h3>
        <p><b>Objetivo:</b> {phase.goal}</p>
        <ol>{phase.todo.map(t => <li key={t}>{t}</li>)}</ol>
        <p><b>Por quê:</b> {phase.why}</p>
        <div className="row wrap">
          {phase.versions.map(v => <button key={v} className="primary" onClick={() => { const p = openBase(base); open({ ...p, version: v, bpm }); }}>Praticar: {VERSIONS.find(x => x.id === v)!.name}</button>)}
          {phase.mute && <span className="hint">No estúdio, silencie o violoncelo-guia quando for tocar sozinho(a).</span>}
        </div>
        <div className="row wrap">
          <label>BPM praticado (usado ao abrir o estúdio; normal desta base: {base.bpm}) <input type="number" value={bpm} onChange={e => setBpm(+e.target.value)} /></label>
          <button onClick={() => log(true)}>Registrar: saiu limpo</button>
          <button onClick={() => log(false)}>Registrar: ainda não</button>
          <label><input type="checkbox" checked={prog.done.includes(phase.n)} onChange={e => update({ ...prog, done: e.target.checked ? [...prog.done, phase.n] : prog.done.filter(n => n !== phase.n) })} /> Considero esta fase concluída</label>
        </div>
        <textarea placeholder="Dificuldades e observações" value={prog.notes} onChange={e => update({ ...prog, notes: e.target.value })} />
        <p className="hint">Nada avança sozinho: você escolhe a fase.</p>
      </div>
    </div>
  );
}

/** Acordes (região média) com baixo específico, um a cada `gap` segundos. */
async function playChordWithBass(chordSymbol: string, basses: number[], gap = 0.9) {
  const chord = parseChord(chordSymbol)!;
  await engine.playTimed(basses.flatMap((bass, i) => [
    { midi: bass, at: i * gap, dur: 1.4 },
    ...chordTones(chord).slice(0, 4).map(t => ({ midi: nearestAbove(pcOf(t.note), 57), at: i * gap, dur: 1.4, inst: 'piano' as const })),
  ]));
}
const nearestAbove = (pc: number, lo: number) => lo + ((pc - lo) % 12 + 12) % 12;

function Harmony({ open }: { open: Open }) {
  const [symbol, setSymbol] = useState('C');
  useEffect(() => () => engine.stopPreview(), []);
  const chord = parseChord(symbol);
  const so03 = BASES.find(b => b.id === 'so03')!;
  return (
    <div>
      <div className="card">
        <h3>Formação de acordes e inversões</h3>
        <label>Acorde <input value={symbol} onChange={e => setSymbol(e.target.value)} /></label>
        <div className="row wrap">{['C', 'Dm', 'G7', 'Cmaj7', 'Am7', 'Bm7(b5)', 'Bdim7', 'Caug', 'Dsus4', 'A7(b9)'].map(s => <button key={s} onClick={() => setSymbol(s)}>{s}</button>)}</div>
        {!chord ? <p className="warn">Cifra não reconhecida.</p> : (
          <>
            <p>Ouça o mesmo acorde com cada nota no baixo:</p>
            <div className="row wrap">{chordTones(chord).map(t => {
              const midi = nearest(pcOf(t.note), 43);
              const info = analyzeBass({ ...chord, bass: t.note });
              return <button key={t.degree} onClick={() => void playChordWithBass(symbol, [midi])}>{spelledName(t.note)} no baixo<small>{DEGREE_NAME[t.degree]} · {info.kind}</small></button>;
            })}</div>
            <p>Comparação extra: nota de aproximação (um semitom abaixo da fundamental), que resolve em seguida.{' '}
              <button onClick={() => { const r = nearest(pcOf(chord.root), 43); void playChordWithBass(symbol, [r - 1 >= 36 ? r - 1 : r + 1, r]); }}>Ouvir</button></p>
          </>
        )}
        <p><b>Por que a fundamental costuma funcionar:</b> ela nomeia o acorde e coincide com os primeiros harmônicos que o ouvido usa para agrupar as notas. Sem ambiguidade, os outros instrumentos podem fazer extensões por cima.</p>
      </div>
      <div className="card">
        <h3>C → G/B → Am → F/A: o baixo desce C – B – A – A</h3>
        <ul>
          <li><b>C</b> (tônica): fundamental no baixo, ponto de partida estável.</li>
          <li><b>G/B</b> (dominante): B é a terça de G, primeira inversão. Liga C a A por grau.</li>
          <li><b>Am</b> (relativo menor): fundamental; a descida chega a um apoio.</li>
          <li><b>F/A</b> (subdominante): A é a terça de F. O baixo fica, o acorde muda: a cor clareia sem movimento grave.</li>
        </ul>
        <p>Uma inversão ajuda quando cria movimento por grau ou mantém uma nota comum. Pode prejudicar em começos e finais de frase, ou quando a segunda inversão fica exposta em tempo forte sem resolver.</p>
        <button onClick={() => open(openBase(so03))}>Ouvir no estúdio (compare "Fundamental" e "Inversões")</button>
      </div>
      <div className="card">
        <h3>Sete coisas diferentes que se parecem</h3>
        <dl>
          <dt>Inversão</dt><dd>A nota mais grave do acorde é a terça, quinta ou sétima.</dd>
          <dt>Voicing</dt><dd>Como as notas acima do baixo são distribuídas. Mudar o voicing sem mudar o baixo não muda a inversão.</dd>
          <dt>Nota de passagem</dt><dd>Nota curta, em tempo fraco, que liga duas notas. Não redefine o acorde.</dd>
          <dt>Nota pedal</dt><dd>O baixo fica parado enquanto os acordes mudam, mesmo que a nota não pertença a eles (D – G/D – A/D).</dd>
          <dt>Antecipação</dt><dd>A nota do próximo acorde chega antes e é sustentada.</dd>
          <dt>Cifra com barra (G/B)</dt><dd>Instrução de baixo. Pode ser inversão (G/B) ou não (F/G).</dd>
          <dt>Movimento melódico independente</dt><dd>Linha pensada como melodia, em que cada nota não define a harmonia sozinha.</dd>
        </dl>
      </div>
    </div>
  );
}

function Concepts({ open }: { open: Open }) {
  const go = (id: string, version: Project['version']) => open({ ...openBase(BASES.find(b => b.id === id)!), version });
  return (
    <div>
      <div className="card">
        <h3>Walking bass: uma estratégia inicial (não é lei)</h3>
        <p>Tempo 1: fundamental. Tempos 2 e 3: notas do acorde ou da escala. Tempo 4: aproximação para a próxima fundamental. Depois: comece por outra nota do acorde, inverta a direção, cerque o alvo (enclosure: uma nota acima e uma abaixo).</p>
        <div className="row wrap">
          {(['jz01', 'jz02', 'jz03', 'jz04', 'jz06', 'jz08'] as const).map(id => <button key={id} onClick={() => go(id, 'walking')}>{BASES.find(b => b.id === id)!.title}</button>)}
          <button onClick={() => go('jz01', 'cromatico')}>Versão cromática no ii–V–I</button>
        </div>
      </div>
      <div className="card">
        <h3>Groove: o que muda a sensação</h3>
        <ul>
          <li><b>Travado</b>: ataques com o mesmo peso e duração, notas emendadas, corpo parado na subdivisão.</li>
          <li><b>Solto</b>: pulso interno constante, diferença clara entre acento e nota leve, silêncios cortados no lugar.</li>
          <li><b>Adiantado / atrasado</b>: a nota cai um pouco antes (urgência) ou depois (peso) do clique. Grave-se com o metrônomo para perceber.</li>
          <li><b>Menos é mais</b>: cada nota a menos deixa a caixa e o bumbo aparecerem.</li>
        </ul>
        <p className="hint">Estes são princípios gerais. A análise do seu vídeo de referência ainda não foi feita (arquivo não recebido).</p>
        <div className="row wrap">
          <button onClick={() => go('fk01', 'pulso')}>Reto</button><button onClick={() => go('fk01', 'groove')}>Sincopado</button>
          <button onClick={() => go('fk01', 'ghost')}>Com ghost notes</button><button onClick={() => go('fk01', 'espacos')}>Com espaço</button>
        </div>
      </div>
      <div className="card">
        <h3>Pizzicato no cello não é dedilhado de baixo elétrico</h3>
        <p>No cello a corda é mais curta e a nota decai mais rápido; a distância entre semitons é menor e as cordas são em quintas. Puxe de lado, perto do fim do espelho, com a polpa do dedo; polegar apoiado na borda do espelho para frases rápidas. Ghost note: mão esquerda encostada sem apertar. Slap de baixo elétrico não se transfere: substitua por acento, pizzicato mais vertical ou ghost.</p>
      </div>
    </div>
  );
}

const lickDegree: Record<string, [number, number]> = { '1': [0, 0], '2': [1, 2], 'b3': [2, 3], '3': [2, 4], '5': [4, 7], 'b6': [5, 8], '6': [5, 9], 'b7': [6, 10], '8': [0, 12] };

function Licks() {
  const [target, setTarget] = useState<Record<string, string>>({});
  useEffect(() => () => engine.stopPreview(), []);
  return (
    <div>
      <p><b>Lick</b>: frase curta reaproveitável. <b>Riff</b>: motivo recorrente que identifica a música. <b>Ostinato</b>: padrão repetido. <b>Frase de ligação</b>: trecho que conecta acordes ou seções. <b>Groove</b>: organização rítmica e sensação do conjunto. <b>Clichê estilístico</b>: fórmula comum num gênero.</p>
      {LICKS.map(l => {
        const symbol = target[l.id] ?? l.chord;
        const chord = parseChord(symbol);
        let root = chord ? nearest(pcOf(chord.root), 43, 36, 50) : 43;
        const notes = chord ? l.degrees.map(([d, len]) => {
          if (d === '-') return { rest: true as const, len };
          const own = d === '3' ? third(chord) : d === 'b7' ? seventhOrSixth(chord) ?? 'b7' : null;
          const [steps, semis] = own ? [0, degreeSemis(own)] : lickDegree[d];
          let midi = root + semis;
          if (!playable(midi)) midi -= 12;
          const spelled = own ? chordTone(chord, own) : interval(chord.root, steps, semis % 12);
          return { rest: false as const, len, midi, spelled };
        }) : [];
        return (
          <div className="card" key={l.id}>
            <h3>{l.name} <small>nível {l.level}</small></h3>
            <label>Sobre o acorde <input value={symbol} onChange={e => setTarget({ ...target, [l.id]: e.target.value })} /></label>
            <p className="mono">{notes.map((n, i) => (n.rest ? `(pausa ${n.len}/16) ` : `${pitchName(n.midi, n.spelled)}·${l.degrees[i][0]}·${n.len}/16  `)).join('')}</p>
            <p className="mono">{notes.filter(n => !n.rest).map(n => !n.rest && fingeringText(chooseFingering(n.midi)!).replace('corda ', '')).join(' → ')}</p>
            <p><b>Função:</b> {l.use} <b>Por que funciona:</b> {l.why} <b>Variação:</b> {l.vary}</p>
            <button disabled={!chord} onClick={() => {
              const step = 0.17; // semicolcheia
              let t = 0;
              void engine.playTimed(notes.flatMap(n => { const at = t; t += n.len * step; return n.rest ? [] : [{ midi: n.midi, at, dur: n.len * step * 0.95 }]; }));
            }}>Ouvir</button>
          </div>
        );
      })}
    </div>
  );
}
export type { Degree };
export const usedSpell = { chordTone, spellPc, DEGREE_NAME };

export function Technique() {
  const [sel, setSel] = useState<Exercise>(EXERCISES[0]);
  const [bpm, setBpm] = useState(EXERCISES[0].bpm);
  const [playing, setPlaying] = useState(false);
  const [drone, setDrone] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const key = 'tec-' + sel.id;
  const [prog, setProg] = useState<Progress>(() => loadProgress()[key] ?? emptyProgress());
  useEffect(() => { setBpm(sel.bpm); setProg(loadProgress()['tec-' + sel.id] ?? emptyProgress()); engine.stop(); setPlaying(false); }, [sel]);
  useEffect(() => () => { engine.stop(); void engine.setDrone(null); }, []);
  useEffect(() => {
    let raf = 0;
    const frame = () => { setActive(Math.floor(engine.position() / sel.step) % sel.pattern.length); raf = requestAnimationFrame(frame); };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [sel]);

  async function start(requested: number) {
    const speed = Math.max(30, Math.min(240, requested || sel.bpm));
    const meter = { num: 4, den: 4 };
    const total = Math.ceil((sel.pattern.length * sel.step) / (PPQ * 4)) * PPQ * 4;
    const events: Ev[] = [...metronomeEvents(meter, total, sel.step < PPQ ? PPQ / sel.step : 1)];
    for (let t = 0, i = 0; t < total; t += sel.step, i++) events.push({ tick: t, kind: 'bass', midi: sel.pattern[i % sel.pattern.length], dur: sel.step * 0.95, vel: 0.8, artic: 'normal' });
    engine.stop();
    await engine.init();
    const cello = sel.group === 'Arco' || sel.group === 'Afinação' ? 'cello-arco' : 'cello';
    await engine.load([cello]);
    engine.setRecording(null);
    engine.loop = { on: true, start: 0, end: total };
    engine.setSong({ events, meter, bpm: speed, swing: 0.5, totalTicks: total, cello, keys: 'piano' });
    await engine.play(1);
    setPlaying(true);
  }
  const log = (clean: boolean) => {
    const safeBpm = Math.max(30, Math.min(240, Math.round(bpm || sel.bpm)));
    if (safeBpm !== bpm) setBpm(safeBpm);
    const next: Progress = { ...prog, reps: prog.reps + 1, lastBpm: safeBpm, maxBpm: clean ? Math.max(prog.maxBpm, safeBpm) : prog.maxBpm, log: [...prog.log, { date: new Date().toISOString().slice(0, 10), phase: 0, bpm: safeBpm, clean }] };
    setProg(next); saveProgress(key, next);
  };
  const hand = frameHand(sel.pattern.map(m => chooseFingering(m)!));
  const midi = sel.pattern[active] ?? sel.pattern[0];
  return (
    <div>
      <h2>Cello Technique Lab</h2>
      <p className="warn">{SAFETY}</p>
      <p className="hint">Exercícios originais. Nenhuma edição de Dotzauer, Popper, Feuillard ou Schröder foi incorporada (licença de edição ainda não verificada).</p>
      <div className="split">
        <div className="main">
          {['Mão esquerda', 'Mão direita (pizzicato)', 'Arco', 'Afinação'].map(g => (
            <div key={g}><h4>{g}</h4><div className="row wrap">{EXERCISES.filter(e => e.group === g).map(e => <button key={e.id} className={e === sel ? 'active' : ''} onClick={() => setSel(e)}>{e.title}</button>)}</div></div>
          ))}
          <div className="card">
            <h3>{sel.title}</h3>
            <p>{sel.why}</p>
            <p className="mono">{sel.pattern.map((m, i) => { const f = hand[i]; return <span key={i} className={playing && i === active ? 'hl' : ''}>{pitchName(m, spellPc(m))} <small>{f.finger}·{'CGDA'[f.string]}</small>{'   '}</span>; })}</p>
            <div className="row wrap">
              <label>BPM <input type="number" value={bpm} onChange={e => setBpm(+e.target.value)} /></label>
              <button className="primary" onClick={() => { if (playing) { engine.stop(); setPlaying(false); } else void start(bpm); }}>{playing ? 'Parar' : 'Tocar em loop'}</button>
              <button onClick={() => log(true)}>Saiu limpo</button>
              <button onClick={() => log(false)}>Ainda não</button>
              <button disabled={!prog.log[prog.log.length - 1]?.clean} onClick={() => { setBpm(bpm + 4); if (playing) void start(bpm + 4); }}>+4 BPM</button>
            </div>
            <p className="hint">Início sugerido {sel.bpm} · máximo limpo {prog.maxBpm || '—'} · {prog.reps} registros. O "+4" só libera depois de uma execução limpa.</p>
          </div>
          <div className="card">
            <h4>Drone e afinador (YIN em tempo real)</h4>
            <div className="row wrap">{[36, 43, 50, 57].map(m => <button key={m} className={drone === m ? 'active' : ''} onClick={() => { const n = drone === m ? null : m; setDrone(n); void engine.setDrone(n); }}>Drone {pitchName(m, spellPc(m))}</button>)}</div>
            <PitchTuner
              mode="cello"
              targetMidi={drone ?? midi}
              targetLabel={drone ? `Drone ${pitchName(drone, spellPc(drone))}` : `Nota atual ${pitchName(midi, spellPc(midi))}`}
            />
          </div>
        </div>
        <aside>
          <Fingerboard active={hand[active] ?? chooseFingering(midi)} />
          <div style={{ marginTop: 12 }}>
            <CelloHandOutline />
          </div>
        </aside>
      </div>
    </div>
  );
}

const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Todas as palavras da busca precisam aparecer em algum dos campos (sem acento nem maiúsculas). */
export const matchesQuery = (q: string, ...fields: (string | undefined)[]) => { const hay = fold(fields.filter(Boolean).join(' ')); return fold(q).split(/\s+/).filter(Boolean).every(w => hay.includes(w)); };

function Confirm({ title, text, onCancel, onOk }: { title: string; text: string; onCancel: () => void; onOk: () => void }) {
  return (
    <div className="modal-bg" role="dialog" aria-modal="true" onClick={onCancel}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3>{title}</h3><p>{text}</p>
        <div className="row"><button autoFocus onClick={onCancel}>Cancelar</button><button className="danger" onClick={onOk}>Apagar</button></div>
      </div>
    </div>
  );
}

export function Library({ open }: { open: Open }) {
  const [genre, setGenre] = useState('Todos');
  const [q, setQ] = useState('');
  const [tick, setTick] = useState(0);
  const mine = useMemo(() => Object.values(loadProjects()), [tick]);
  const [asking, setAsking] = useState<Project | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[] | null>(null);
  const [loops, setLoops] = useState<DrumLoop[]>([]);
  useEffect(() => { fetch(resolveLibraryUrl(import.meta.env.BASE_URL, 'metadata/catalog.json')).then(r => r.json()).then(d => { setCatalog(d.items); setLoops(d.drumLoops ?? []); }).catch(() => setCatalog([])); }, []);
  const openRecording = (it: CatalogItem) => {
    const a = it.analysis;
    const v2 = it.v2;
    const saved = loadProjects()['pb-' + it.id];
    if (saved) return open(saved);
    const aligned = buildRecordingAlignment({ title: it.title, analysis: it.analysis ?? undefined, v2 });
    const baseBpm = v2?.tempoMap.bpm ?? a?.bpm ?? 90;
    const isConstant = v2 ? v2.tempoMap.mode === 'constant' : Boolean(a?.constantTempo);
    open({
      ...fromBase(MODULE_1),
      ...(rg => ({ style: rg.style, version: rg.version, swing: rg.style === 'swing' ? 0.62 : 0.5, rec: rg }))(recForGenre(it.genre)),
      id: 'pb-' + it.id,
      baseId: 'pb-' + it.id,
      title: v2?.harmonyStatus === 'verified_by_stem'
        ? `${it.title} — ${it.author}`
        : `${it.title} — ${it.author} (acordes a conferir)`,
      key: aligned.key,
      meter: aligned.meter,
      bars: aligned.bars,
      chords: aligned.chords,
      bpm: Math.round(baseBpm),
      recording: {
        source: 'biblioteca',
        ref: it.file,
        name: it.title,
        baseBpm,
        offsetSec: v2?.audioOffsetSec ?? a?.firstBeatSec ?? 0,
        leadingSilenceSec: v2?.leadingSilenceSec,
        anacrusisSec: v2?.anacrusisSec,
        introBars: v2?.introBars,
        multiMeasureRest: v2?.multiMeasureRest,
        sections: v2?.sections,
        tempoMap: v2?.tempoMap,
        beats: isConstant ? undefined : a?.beats,
        originalKey: aligned.key,
        keyConfidence: a?.keyConfidence,
        constantTempo: isConstant,
        lowConfidenceBars: aligned.lowConfidenceBars,
      },
    });
  };
  const shownMine = mine.filter(p => matchesQuery(q, p.title, p.key, p.style));
  const shownLoops = loops.filter(l => matchesQuery(q, l.title, l.author, l.style, 'bateria loop'));
  const shownBases = BASES.filter(b => (genre === 'Todos' || b.genre === genre) && matchesQuery(q, b.title, b.genre, b.style, b.key, b.master ? 'mestre estudo ' + b.teaches : ''));
  return (
    <div>
      <input className="search" type="search" placeholder="Pesquisar por nome, estilo ou tom (ex.: Love, funk, Bb)" aria-label="Pesquisar na Biblioteca" value={q} onChange={e => setQ(e.target.value)} />
      {(!q || shownMine.length > 0) && (
        <>
          <h2>Minhas músicas ({shownMine.length})</h2>
          {!shownMine.length ? <p className="hint">Nada salvo ainda. Importe uma cifra (Mais… › Importar) e dê um nome, ou use "Salvar projeto" no Estúdio.</p> : (
            <div className="cards">{shownMine.map(p => (
              <div className="card" key={p.id}>
                {renaming && renaming.id === p.id ? (
                  <form className="row" onSubmit={e => { e.preventDefault(); saveProject({ ...p, title: renaming.name.trim() || p.title }); setRenaming(null); setTick(t => t + 1); }}>
                    <input autoFocus value={renaming.name} onChange={e => setRenaming({ id: p.id, name: e.target.value })} aria-label="Novo nome" />
                    <button type="submit">Salvar nome</button><button type="button" onClick={() => setRenaming(null)}>Cancelar</button>
                  </form>
                ) : <b>{p.title}</b>}
                <p className="hint">Tom {p.key} · {p.bpm} BPM · {p.bars} compassos · {p.style}{p.recording ? ' · com gravação' : ''}</p>
                {p.rec && <p><RecTag rec={p.rec} /></p>}
                <div className="row">
                  <button onClick={() => open(p)}>Abrir</button>
                  <button onClick={() => setRenaming({ id: p.id, name: p.title })}>Renomear</button>
                  <button className="danger" aria-label={`Apagar ${p.title}`} title="Apagar" onClick={() => setAsking(p)}>✕</button>
                </div>
              </div>
            ))}</div>
          )}
        </>
      )}
      {asking && <Confirm title="Apagar esta música?" text={`“${asking.title}” será removida deste navegador e não poderá ser recuperada (exporte antes se quiser guardar uma cópia).`} onCancel={() => setAsking(null)} onOk={() => { if (asking.recording?.source === 'arquivo') void deleteAudio(asking.recording.ref); deleteProject(asking.id); setAsking(null); setTick(t => t + 1); }} />}
      {q && !shownMine.length && !shownLoops.length && !shownBases.length && !(catalog ?? []).some(it => matchesQuery(q, it.title, it.author, it.genre, it.analysis?.key)) && <p className="warn">Nada encontrado para “{q}”. Tente o nome, o estilo (funk, jazz…) ou o tom (Bb, Am…).</p>}
      <h2>Playbacks gravados (licenças verificadas)</h2>
      {catalog === null ? <p>Carregando…</p> : !catalog.length ? <p>Nenhuma gravação no catálogo ainda. Rode <code>npm run playbacks:baixar</code>.</p> : catalog.filter(it => matchesQuery(q, it.title, it.author, it.genre, it.analysis?.key)).map(it => (
        <div className="card" key={it.id}>
          <b>{it.title}</b> — {it.author} <span className="tag">{it.genre}</span> <span className="tag">{it.license}</span>
          <p className="hint">Baixo presente: {it.bassPresent} · verificado em {it.checkedAt}</p>
          <details className="attr-details">
            <summary>Ver créditos e licença ({it.license})</summary>
            <p className="hint">
              <a href={it.pageUrl} target="_blank" rel="noreferrer">página original</a> · <a href={it.licenseUrl} target="_blank" rel="noreferrer">licença</a>
              <br />Atribuição: {it.attribution}
              {it.notes ? <><br />{it.notes}</> : null}
            </p>
          </details>
          {it.v2?.tempoMap.mode === 'variable' ? (
            <p className="warn">
              ⚠ Andamento progressivo ({it.v2.tempoMap.intendedRangeBpm ? `${it.v2.tempoMap.intendedRangeBpm[0]} → ${it.v2.tempoMap.intendedRangeBpm[1]} BPM` : 'curva real'}): ideal para acelerar gradualmente; para pulso fixo use uma faixa constante.
            </p>
          ) : it.analysis && !it.v2 && !it.analysis.constantTempo ? (
            <p className="warn">⚠ Andamento variável: não use para treinar pulso constante.</p>
          ) : null}
          {it.v2 ? (
            <p className="hint">
              {it.v2.tempoMap.mode === 'constant'
                ? `Pulso constante: ${it.v2.tempoMap.bpm} BPM`
                : `Início em ~${Math.round(it.v2.tempoMap.bpm)} BPM`}
              {it.v2.meter ? ` · ${it.v2.meter.num}/${it.v2.meter.den}` : ''}
              {' · tom '}
              {it.v2.keyOverride ?? it.analysis?.key ?? '—'}
              {it.v2.introBars > 0 ? ` · Intro: ${it.v2.introBars} comp.` : ''}
              {it.v2.leadingSilenceSec >= 1 ? ` · Silêncio inicial (${it.v2.leadingSilenceSec.toFixed(1)} s) ajustado` : ''}
            </p>
          ) : it.analysis ? (
            <p className="hint">Estimativa automática: {it.analysis.constantTempo ? `${it.analysis.bpm} BPM, constante` : 'BPM variável'}, tom {it.analysis.key} (confiança {it.analysis.keyConfidence}). Pode estar errada.</p>
          ) : null}
          <p><RecTag rec={recForGenre(it.genre)} /></p>
          <button onClick={() => openRecording(it)}>Estudar os primeiros compassos (corrigir acordes na grade)</button>
        </div>
      ))}
      {shownLoops.length > 0 && (
        <>
          <h2>Loops de bateria acústica real ({shownLoops.length})</h2>
          <p className="hint">Gravações de bateria de verdade (4 ou 8 compassos, repetindo) para ouvir e tocar junto. Ainda não entram nas bases do Praticar: o andamento é fixo e só o de swing (cerca de 106 BPM) combina com as bases de jazz.</p>
          <div className="cards">{shownLoops.map(l => (
            <div className="card" key={l.id}>
              <b>{l.title}</b> — {l.author} <span className="tag">{l.style}</span> <span className="tag">{l.license}</span>
              <p className="hint">{l.bpm} BPM · {l.bars} compassos · verificado em {l.checkedAt}{l.matchesBases.length ? ` · combina com: ${l.matchesBases.join(', ')}` : ''}</p>
              <details className="attr-details">
                <summary>Ver créditos e licença ({l.license})</summary>
                <p className="hint">
                  <a href={l.pageUrl} target="_blank" rel="noreferrer">página original</a> · <a href={l.licenseUrl} target="_blank" rel="noreferrer">licença</a>
                  <br />Atribuição: {l.attribution}
                </p>
              </details>
              <audio controls loop preload="none" src={resolveLibraryUrl(import.meta.env.BASE_URL, l.file)} style={{ width: '100%' }} />
            </div>
          ))}</div>
        </>
      )}
      <h2>Bases originais do Groove Lab ({shownBases.length})</h2>
      <p className="hint">Geradas pelo app (bateria sintetizada + piano sample). Não são gravações de músicos.</p>
      <div className="row">{['Todos', 'Módulos', 'Jazz', 'Funk', 'Soul/R&B'].map(g => <button key={g} className={genre === g ? 'active' : ''} onClick={() => setGenre(g)}>{g} {g !== 'Todos' && `(${BASES.filter(b => b.genre === g).length})`}</button>)}</div>
      <div className="cards">{shownBases.map(b => (
        <div className="card" key={b.id}>
          <b>{b.title}</b>{b.master && <span className="tag">estudo de mestre</span>}
          {recFor(b) && <p><RecTag rec={recFor(b)!} /></p>}
          <p className="hint">{b.genre} · {b.key} · {b.bpm} BPM · {b.meter.num}/{b.meter.den} · nível {b.level}<br />{b.chart}<br />{b.teaches}</p>
          <button onClick={() => open(openBase(b))}>Abrir</button>
        </div>
      ))}</div>
    </div>
  );
}

export function Import({ open }: { open: Open }) {
  const [text, setText] = useState('Intro:\nD  A/C#  Bm  G\nD | G A7 | D');
  const [bpm, setBpm] = useState(90);
  const [offset, setOffset] = useState(0);
  const [msg, setMsg] = useState('');
  const result = importChords(text, { num: 4, den: 4 });
  // tonalidade estimada pelos acordes; o aluno pode trocar (isso NÃO transpõe nada)
  const guess = estimateKey(result.events.map(e => e.symbol));
  const [chosen, setChosen] = useState<string | null>(null);
  const key = chosen ?? guess?.key ?? 'C';
  const [name, setName] = useState('');
  // A cifra não diz o gênero: a sugestão sai dos acordes (suggestStyle) e mostra o motivo; o aluno pode escolher o estilo já aqui.
  const [styleChoice, setStyleChoice] = useState<'auto' | Project['style']>('auto');
  const suggestion = suggestStyle(result.events, { num: 4, den: 4 }, bpm, styleChoice === 'auto' ? undefined : styleChoice, result.bars);
  const project = (title: string, k = key, chords: Project['chords'] = result.events, forced: Project['style'] | undefined = styleChoice === 'auto' ? undefined : styleChoice, meter: Project['meter'] = { num: 4, den: 4 }, bars = result.bars, projectBpm = bpm): Project => {
    const sg = suggestStyle(chords, meter, projectBpm, forced, bars);
    return { ...fromBase(MODULE_1), id: 'imp-' + Date.now(), baseId: 'importado', title, bpm: projectBpm, key: k, meter, bars, chords, style: sg.style, swing: sg.swing, version: sg.version, rec: { style: sg.style, version: sg.version, why: sg.why }, mine: true };
  };

  async function musicxml(file: File) {
    if (/\.mxl$/i.test(file.name)) return setMsg('MXL compactado: não implementado. Exporte como .musicxml sem compressão.');
    const doc = new DOMParser().parseFromString(await file.text(), 'application/xml');
    const part = doc.querySelector('part');
    if (!part) return setMsg('Arquivo MusicXML inválido.');
    const num = +(doc.querySelector('time > beats')?.textContent ?? 4), den = +(doc.querySelector('time > beat-type')?.textContent ?? 4);
    const xmlTempo = +(doc.querySelector('sound[tempo]')?.getAttribute('tempo') ?? 0);
    const xmlBpm = xmlTempo >= 30 && xmlTempo <= 240 ? Math.round(xmlTempo) : bpm;
    const bar = (num * PPQ * 4) / den;
    let divisions = 1;
    const chords: { tick: number; symbol: string }[] = [];
    const measures = [...part.querySelectorAll('measure')];
    measures.forEach((m, i) => {
      let at = 0;
      for (const el of m.children) {
        if (el.tagName === 'attributes') divisions = +(el.querySelector('divisions')?.textContent ?? divisions);
        else if (el.tagName === 'note' && !el.querySelector('chord')) at += +(el.querySelector('duration')?.textContent ?? 0);
        else if (el.tagName === 'forward') at += +(el.querySelector('duration')?.textContent ?? 0);
        else if (el.tagName === 'backup') at -= +(el.querySelector('duration')?.textContent ?? 0);
        else if (el.tagName === 'harmony') {
          const pitch = (t: string) => { const s = el.querySelector(`${t} > ${t}-step`)?.textContent?.trim(); const a = +(el.querySelector(`${t} > ${t}-alter`)?.textContent ?? 0); return s ? s + (a > 0 ? '#' : a < 0 ? 'b' : '') : ''; };
          const kind = (el.querySelector('kind')?.textContent ?? '').trim();
          const suffix = ({ major: '', minor: 'm', dominant: '7', 'major-seventh': 'maj7', 'minor-seventh': 'm7', diminished: 'dim', 'diminished-seventh': 'dim7', 'half-diminished': 'm7(b5)', augmented: 'aug', 'suspended-fourth': 'sus4', 'major-minor': 'm(maj7)', 'augmented-seventh': '7#5', 'major-sixth': '6', 'minor-sixth': 'm6', 'dominant-ninth': '9', 'minor-ninth': 'm9', 'major-ninth': 'maj9', 'suspended-second': 'sus2', power: '5' } as Record<string, string>)[kind] ?? `?${kind}`;
          const bass = pitch('bass');
          const symbol = pitch('root') + suffix + (bass ? '/' + bass : '');
          if (parseChord(symbol)) chords.push({ tick: Math.round(i * bar + ((at + +(el.querySelector('offset')?.textContent ?? 0)) * PPQ) / divisions), symbol });
        }
      }
    });
    if (!chords.length) return setMsg('A partitura não tem cifras (elementos <harmony>). Análise harmônica a partir das notas: não implementada.');
    const fifths = doc.querySelector('key > fifths')?.textContent;
    const pc = fifths === undefined || fifths === null ? null : (((+fifths * 7) % 12) + 12) % 12;
    const minor = doc.querySelector('key > mode')?.textContent?.trim() === 'minor';
    const written = pc === null ? null : minor ? ALL_KEYS[12 + ((pc + 9) % 12)] : ALL_KEYS[pc]; // armadura escrita na partitura
    const meter = { num, den };
    open(project(file.name, written ?? estimateKey(chords.map(c => c.symbol))?.key ?? 'C', chords, undefined, meter, measures.length, xmlBpm));
  }

  async function groovelabJson(file: File) {
    try {
      const data = JSON.parse(await file.text()) as Partial<Project>;
      if (!data || typeof data.title !== 'string' || !Array.isArray(data.chords) || !data.meter || typeof data.bars !== 'number') {
        return setMsg('Arquivo .groovelab.json inválido. Para restaurar backups completos, use Configurações › Restaurar.');
      }
      const imported: Project = { ...fromBase(MODULE_1), ...data, id: 'imp-' + Date.now(), mine: true };
      open(imported);
    } catch {
      setMsg('Não foi possível ler o arquivo JSON.');
    }
  }

  async function audio(file: File) {
    const ref = `up-${Date.now()}`;
    await putAudio(ref, file);
    const chords = [{ tick: 0, symbol: 'C' }];
    open({ ...fromBase(MODULE_1), id: 'imp-' + Date.now(), baseId: 'importado', title: file.name + ' (monte os acordes)', bpm, key: 'C', style: 'simples', swing: 0.5, version: 'raiz', bars: 16, chords, recording: { source: 'arquivo', ref, name: file.name, baseBpm: bpm, offsetSec: offset }, mine: true });
  }

  return (
    <div>
      <h2>Importar música</h2>
      <div className="card">
        <h3>Cifra em texto ou ChordPro</h3>
        <textarea rows={8} value={text} onChange={e => setText(e.target.value)} />
        <p className="hint">{result.events.length} acordes em {result.bars} compassos. Cifra sem barras não informa duração: assumo um compasso por acorde; ajuste na grade.{result.ignored.length ? ' Ignorados: ' + result.ignored.join(', ') : ''}</p>
        <p className="row wrap">
          <label>Tom <select value={key} onChange={e => setChosen(e.target.value)}>{ALL_KEYS.map(k => <option key={k}>{k}</option>)}</select></label>
          <label>BPM <input type="number" min={30} max={240} value={bpm} onChange={e => setBpm(Math.max(30, Math.min(240, +e.target.value || 90)))} /></label>
          <span className="hint">{guess ? `Estimado pelos acordes: ${guess.key} (confiança ${Math.round(guess.confidence * 100)}%${guess.alternatives.length ? `; também possível: ${guess.alternatives.join(', ')}` : ''}).` : 'Sem acordes para estimar.'} Trocar o tom aqui só muda a armadura e a grafia; os acordes não são transpostos.</span>
        </p>
        <p>
          <label>Estilo <select value={styleChoice} onChange={e => setStyleChoice(e.target.value as typeof styleChoice)}><option value="auto">automático (pelos acordes)</option>{SUGGEST_STYLES.map(st => <option key={st} value={st}>{st}</option>)}</select></label>{' '}
          <RecTag rec={{ style: suggestion.style, version: suggestion.version, why: suggestion.why }} /> <span className="hint">{suggestion.why} Depois de abrir, troque levada, linha e BPM quando quiser.</span>
        </p>
        <p><label>Nome da música <input value={name} placeholder="ex.: Love Theory" onChange={e => setName(e.target.value)} /></label> <span className="hint">Fica salva em Biblioteca › Minhas músicas, com tom, BPM e acordes.</span></p>
        <button className="primary" disabled={!result.events.length} onClick={() => open(project(name.trim() || 'Cifra importada'))}>Salvar na Biblioteca e abrir na grade</button>
      </div>
      <div className="card">
        <h3>MusicXML (lê as cifras)</h3>
        <input type="file" accept=".musicxml,.xml,.mxl" onChange={e => e.target.files?.[0] && void musicxml(e.target.files[0])} />
      </div>
      <div className="card">
        <h3>Projeto do Groove Lab (.groovelab.json)</h3>
        <input type="file" accept=".json,.groovelab.json" onChange={e => e.target.files?.[0] && void groovelabJson(e.target.files[0])} />
        <p className="hint">Reabre projetos exportados pelo botão “Exportar projeto” no Laboratório.</p>
      </div>
      <div className="card">
        <h3>Áudio seu (tocar junto e montar a progressão)</h3>
        <label>BPM <input type="number" value={bpm} onChange={e => setBpm(+e.target.value)} /></label>{' '}
        <label>1º tempo em (s) <input type="number" step={0.05} value={offset} onChange={e => setOffset(+e.target.value)} /></label>{' '}
        <input type="file" accept="audio/*" onChange={e => e.target.files?.[0] && void audio(e.target.files[0])} />
        <p className="hint">Para estimar BPM, tom e acordes: <code>python scripts/analyze_audio.py "arquivo.mp3"</code>. O arquivo fica só neste computador.</p>
      </div>
      <p className="hint">MIDI, PDF e imagens (OMR/Audiveris): não implementado.</p>
      {msg && <p className="warn">{msg}</p>}
    </div>
  );
}

import {
  ConsentStatus,
  INSTRUMENT_PROFILES,
} from '../core/userProfile';
import type { HumanInstrument } from '../core/arrangementEngine';
import { loadCustomJazzThemes } from '../core/jazzCustomThemes';
import {
  applyExportBundleToStorage,
  applyExportMixerToBandMixer,
  buildFullExportBundle,
  buildMixerProfileBundle,
  loadLatencyOffsetMs,
  mixerStateToExport,
  parseExportBundle,
  serializeExportBundle,
  suggestedExportFilename,
} from '../core/exportImport';
import { jazzEngine } from '../audio/jazzEngine';

export interface SettingsProps {
  humanInstrument?: HumanInstrument;
  onChangeInstrument?: (inst: HumanInstrument) => void;
  freePractice?: boolean;
  onToggleFreePractice?: (enabled: boolean) => void;
  consentStatus?: ConsentStatus;
  onChangeConsent?: (status: 'granted' | 'denied') => void;
}

export function Settings({
  humanInstrument = 'cello',
  onChangeInstrument,
  freePractice = false,
  onToggleFreePractice,
  consentStatus = 'undecided',
  onChangeConsent,
}: SettingsProps = {}) {
  const [msg, setMsg] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  return (
    <div className="narrow">
      <h2>Configurações e backup</h2>
      <div className="card">
        <h3>Perfil · O que você toca?</h3>
        <p className="hint">
          Em <b>Violoncelo</b>, todas as trilhas e braço do cello ficam visíveis. Em outros instrumentos, o Clube de Jazz ativa automaticamente o <b>HUMAN_TAKEOVER</b> (muta o canal equivalente e calibra o detector YIN/pulso).
        </p>
        <div className="row wrap">
          {INSTRUMENT_PROFILES.map(p => (
            <button
              key={p.id}
              className={humanInstrument === p.id ? 'active' : ''}
              onClick={() => {
                onChangeInstrument?.(p.id);
                setMsg(`Perfil alterado para ${p.label}.`);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="card">
        <h3>Privacidade e Armazenamento Local</h3>
        <p className="hint">
          Preferências (<code>localStorage</code>) e gravações (<code>IndexedDB</code>) ficam <b>100% neste dispositivo</b>, sem upload.
          Estado atual: <b>{consentStatus === 'granted' ? 'Salvamento automático permitido' : consentStatus === 'denied' ? 'Salvamento automático recusado (somente sessão)' : 'Ainda não definido'}</b>.
        </p>
        <div className="row wrap">
          <button
            className={consentStatus === 'granted' ? 'active' : 'primary'}
            onClick={() => {
              onChangeConsent?.('granted');
              setMsg('Salvamento local automático ativado (100% neste dispositivo).');
            }}
          >
            Permitir salvamento local
          </button>
          <button
            className={consentStatus === 'denied' ? 'danger' : ''}
            onClick={() => {
              onChangeConsent?.('denied');
              setMsg('Salvamento automático desativado (preferências e takes ficam apenas nesta sessão).');
            }}
          >
            Recusar salvamento automático
          </button>
        </div>
      </div>
      <div className="card">
        <h3>Exportar e Importar Customizações do Clube de Jazz (.json)</h3>
        <p className="hint">
          Exporte um arquivo <code>.json</code> único para backup ou compartilhar pelo WhatsApp (temas personalizados até 64 compassos, mapa de solos, Piano Roll, fila do Passa a Bola, Mesa de Som, perfil e latência). Os 4 temas originais de fábrica nunca são alterados.
        </p>
        <div className="row wrap">
          <button
            className="primary"
            onClick={() => {
              const spot = jazzEngine.getSpotlightState().jazz;
              const bundle = buildFullExportBundle({
                customThemes: loadCustomJazzThemes(),
                spotlightConfig: {
                  order: spot.order,
                  barsPerTurn: spot.blockBars,
                  accompMode: spot.accompMode,
                },
                mixerState: mixerStateToExport(jazzEngine.getBandMixer(), jazzEngine.getAmbience()),
                preferences: {
                  instrumentProfile: humanInstrument,
                  freePracticeMode: freePractice,
                  latencyOffsetMs: loadLatencyOffsetMs(),
                },
              });
              download(suggestedExportFilename(bundle), serializeExportBundle(bundle), 'application/json');
              setMsg('⬇ Backup completo de customizações (.json) baixado!');
            }}
          >
            ⬇ Exportar Tudo (.json)
          </button>
          <button
            onClick={() => {
              const bundle = buildMixerProfileBundle(
                mixerStateToExport(jazzEngine.getBandMixer(), jazzEngine.getAmbience()),
                {
                  instrumentProfile: humanInstrument,
                  freePracticeMode: freePractice,
                  latencyOffsetMs: loadLatencyOffsetMs(),
                },
              );
              download(suggestedExportFilename(bundle), serializeExportBundle(bundle), 'application/json');
              setMsg('⬇ Perfil & Mixer exportados em .json!');
            }}
          >
            ⬇ Exportar Perfil &amp; Mixer (.json)
          </button>
          <label>
            ⬆ Importar (.json)
            <input
              type="file"
              accept=".json,application/json"
              onChange={async e => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const parsed = parseExportBundle(await f.text());
                  if (!parsed.ok) {
                    setMsg(`⚠ ${parsed.error}`);
                    return;
                  }
                  const summary = applyExportBundleToStorage(parsed.bundle, { consentStatus });
                  if (parsed.bundle.scope === 'piano_roll' && !summary.appliedPianoRollTheme) {
                    setMsg('⚠ Não foi possível aplicar o canal do Piano Roll no tema correspondente.');
                    return;
                  }
                  if (summary.appliedPianoRollTheme?.pianoRollNotes) {
                    const activeTheme = jazzEngine.getTheme();
                    if (
                      activeTheme &&
                      (activeTheme.id === summary.appliedPianoRollTheme.id ||
                        activeTheme.id === summary.pianoRollChannel?.themeId)
                    ) {
                      jazzEngine.updateThemeLive(summary.appliedPianoRollTheme);
                    }
                  }
                  if (summary.spotlightConfig) {
                    jazzEngine.setJazzTradingOrder(summary.spotlightConfig.order);
                    jazzEngine.setJazzBlockBars(summary.spotlightConfig.barsPerTurn);
                    jazzEngine.setJazzAccompMode(summary.spotlightConfig.accompMode);
                  }
                  if (summary.mixerState) {
                    const applied = applyExportMixerToBandMixer(jazzEngine.getBandMixer(), summary.mixerState);
                    jazzEngine.setBandMixer(applied.mixer);
                    if (applied.ambience) jazzEngine.setAmbience(applied.ambience);
                  }
                  if (summary.preferences?.instrumentProfile) {
                    onChangeInstrument?.(summary.preferences.instrumentProfile);
                  }
                  if (summary.preferences?.freePracticeMode !== undefined) {
                    onToggleFreePractice?.(summary.preferences.freePracticeMode);
                  }
                  setMsg(summary.message);
                } catch {
                  setMsg('⚠ Não foi possível ler o arquivo .json selecionado.');
                }
              }}
            />
          </label>
        </div>
      </div>
      <div className="card">
        <h3>Backup e restauração</h3>
        <div className="row wrap">
          <button className="primary" onClick={() => download('groovelab-backup.json', backup(), 'application/json')}>Baixar backup (projetos + progresso)</button>
          <label>Restaurar <input type="file" accept=".json" onChange={async e => { const f = e.target.files?.[0]; if (!f) return; try { restore(await f.text()); setMsg('Backup restaurado. Recarregue a página.'); } catch (err) { setMsg(String(err)); } }} /></label>
        </div>
        <p className="hint">O backup JSON guarda projetos salvos, progresso das fases e aulas concluídas. Arquivos de áudio importados ficam no IndexedDB deste navegador e não entram no JSON.</p>
      </div>
      <div className="card">
        <h3>Progresso de aprendizagem</h3>
        <p className="hint">Zera apenas a chave <code>groovelab.lessons</code> (aulas concluídas da trilha Aprender). Sua biblioteca pessoal, projetos salvos, configurações, playbacks e áudios importados permanecem intactos.</p>
        <button className="danger" onClick={() => setConfirmReset(true)}>Zerar somente progresso das aulas</button>
      </div>
      {confirmReset && <Confirm title="Zerar progresso das aulas?" text="Somente o progresso das aulas (trilha Aprender) será zerado. Projetos salvos, biblioteca pessoal e áudios importados serão preservados." onCancel={() => setConfirmReset(false)} onOk={() => { resetLearningProgress(); setConfirmReset(false); setMsg('Progresso das aulas zerado (projetos e demais dados preservados).'); }} />}
      {msg && <p className="feedback">{msg}</p>}
      <div className="card">
        <h3>Instrumentos</h3>
        <p>Instrumentos (todos CC0): violoncelo solo Karoryfer x bigcat (pizzicato e arco, por Kamila Borowiak); contrabaixo pizzicato, piano e percussão do VSCO 2 Community Edition; bateria acústica e percussão auxiliar do Virtuosity Drums (Austin McMahon / Versilian Studios / Karoryfer). Piano elétrico e metrônomo são sintetizados.</p>
        <p className="hint">Não há samples de baixo elétrico, guitarra ou órgão nesta versão.</p>
      </div>
    </div>
  );
}

export function Agents() {
  const rows = [
    ['groove-lab-manager', 'Coordena e valida'], ['music-researcher', 'Pesquisa material por objetivo'], ['license-auditor', 'Verifica licenças'],
    ['playback-scout', 'Baixa e cataloga o que foi aprovado'], ['audio-analyst', 'BPM, tom, estrutura'], ['harmony-analyst', 'Acordes com grau de confiança'],
    ['bass-pedagogue', 'Linhas e grooves'], ['cello-pedagogue', 'Executabilidade no cello'], ['score-engineer', 'Partitura, MIDI, MusicXML'],
    ['sample-librarian', 'Instrumentos virtuais'], ['audio-engineer', 'Motor de áudio'], ['practice-designer', 'Sequência didática'], ['musical-qa', 'Revisão independente'],
  ];
  return (
    <div>
      <h2>Agentes especialistas</h2>
      <p>Eles rodam no <b>Claude Code</b>, não dentro deste app. Abra o Claude Code na pasta do projeto (reinicie a sessão para carregá-los) e peça, por exemplo: <i>"use o playback-scout para procurar bases de funk"</i>.</p>
      <table><tbody>{rows.map(([n, d]) => <tr key={n}><td><code>.claude/agents/{n}.md</code></td><td>{d}</td></tr>)}</tbody></table>
      <p className="hint">Histórico de downloads e verificações: library/metadata/actions.log.</p>
    </div>
  );
}
