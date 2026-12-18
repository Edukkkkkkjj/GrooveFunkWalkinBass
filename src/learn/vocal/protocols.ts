// Protocolos guiados de Aquecimento (5–8 min), Desaquecimento / Cool-Down (5–7 min)
// e Travas de Saúde Vocal para o módulo Canto de Quarteto (Baixo Vocal).
import { VocalTechnique } from '../../core/vocal';

export interface RoutineStep {
  id: string;
  phase: string;
  duration: string;
  title: string;
  instructions: string;
  why: string;
  demoBpm?: number;
  demoMidis?: number[];
  demoSyllable?: string;
  technique?: VocalTechnique;
}

export const WARMUP_PROTOCOL: {
  title: string;
  totalDuration: string;
  subtitle: string;
  steps: RoutineStep[];
} = {
  title: 'Aquecimento Vocal Guiado',
  totalDuration: '5–8 min',
  subtitle: 'Prepare o fluxo de ar, a vibração suave das pregas vocais e a memória do Lá natural (A2 · 110 Hz) antes de cantar.',
  steps: [
    {
      id: 'wu-1',
      phase: '1. Postura e Apoio (Appoggio / Farinelli)',
      duration: '~1 min',
      title: 'Alinhamento neutro e inspiração tranquila (~75%)',
      instructions:
        'Ombros soltos, pescoço livre e queixo paralelo ao chão. Inspire pelo nariz e boca sem ruído até cerca de 75% da capacidade (nunca estufe o peito nem trave a glote). Solte o ar em um “ssss” contínuo e uniforme mantendo as costelas elásticas — sem empurrar o abdômen para dentro.',
      why: 'O appoggio estabiliza a pressão subglótica sem rigidez laríngea, evitando que você aperte a garganta nas notas graves.',
    },
    {
      id: 'wu-2',
      phase: '2. SOVT — Trato Vocal Semiocluído',
      duration: '~3–4 min',
      title: 'Canudo (straw phonation), vibração de lábios/língua e humming (/m/, /ŋ/)',
      instructions:
        'Em volume de fala confortável, faça glissandos suaves (sirenes curtas subindo e descendo) e escalas de 5 notas usando canudo fino, vibração de lábios/língua ou humming (/m/, /ŋ/). Deixe a vibração vir para os lábios e maçãs do rosto.',
      why: 'A semioclusão cria pressão retrógrada protetora acima das pregas vocais, reduzindo o impacto mecânico e facilitando a coordenação entre os registros.',
      demoBpm: 92,
      demoMidis: [45, 47, 49, 50, 52, 50, 49, 47, 45], // A2–E3–A2
      demoSyllable: 'hm / mmm',
    },
    {
      id: 'wu-3',
      phase: '3. Calibração no Grave + Âncora de Lá',
      duration: '~2 min',
      title: 'Sustentar A2 (110 Hz), descer até C2 e passar leve pelo passaggio',
      instructions:
        '1) Ouça e sustente o Lá natural médio A2 (110 Hz · Lá1 BR) com som limpo. 2) Desça em escalas de 5 notas até C2 (65,4 Hz) em /o/ ou /u/ solto, SEM empurrar o queixo para o peito. 3) Suba leve em /u/ próximo ao 1º passaggio (G3–A3) e 2º passaggio (C4–D4) sem carregar peso de peito.',
      why: 'Calibra a memória de altura em A2 e garante descida ao grave com laringe livre e passagem suave para o agudo.',
      demoBpm: 76,
      demoMidis: [45, 43, 41, 40, 38, 36, 38, 40, 41, 43, 45], // A2 descendo até C2 e voltando
      demoSyllable: 'ooh / hm',
    },
  ],
};

export const COOLDOWN_PROTOCOL: {
  title: string;
  totalDuration: string;
  subtitle: string;
  steps: RoutineStep[];
  avoid: string[];
} = {
  title: 'Desaquecimento / Cool-Down Guiado',
  totalDuration: '5–7 min (logo após cantar)',
  subtitle: 'Devolva as pregas vocais ao tônus de fala normal e dissipe qualquer fadiga acumulada no ensaio.',
  steps: [
    {
      id: 'cd-1',
      phase: '1. Humming suave (1–3–1)',
      duration: '~1,5 min',
      title: 'Pequenos arcos de terça em volume bem leve',
      instructions:
        'Em volume suave (menor que o de canto), faça 1–3–1 em /m/ ou /ŋ/ descendo por semitons na região média confortável (C3 até G2).',
      why: 'Acalma a mucosa vocal com vibração mínima e retorno progressivo ao centro da voz falada.',
      demoBpm: 72,
      demoMidis: [48, 52, 48, 47, 51, 47, 45, 49, 45],
      demoSyllable: 'hm',
    },
    {
      id: 'cd-2',
      phase: '2. Glissandos descendentes em SOVT',
      duration: '~2 min',
      title: 'Descidas lentas no canudo ou vibração de lábios',
      instructions:
        'Comece num som médio-leve (E3 ou F3) e deslize suavemente para baixo (até G2 ou F2) em canudo ou vibração de lábios, como um suspiro descendente.',
      why: 'Alonga e relaxa a musculatura intrínseca da laringe, liberando tensão remanescente de notas sustentadas.',
      demoBpm: 68,
      demoMidis: [52, 50, 48, 47, 45, 43],
      demoSyllable: 'brrr / canudo',
    },
    {
      id: 'cd-3',
      phase: '3. Escalas descendentes em /u/ ou /o/ (pré-bocejo)',
      duration: '~1,5 min',
      title: 'Cinco notas descendentes com espaço interno macio',
      instructions:
        'Com sensação de pré-bocejo (palato macio, mandíbula solta), cante escalas descendentes de 5 notas em /u/ ou /o/ muito suave, diminuindo o volume até o fim.',
      why: 'Mantém a laringe neutra e evita fechamento rígido no fim do estudo.',
      demoBpm: 72,
      demoMidis: [50, 48, 47, 45, 43, 45, 43, 41, 40, 38],
      demoSyllable: 'ooh',
    },
    {
      id: 'cd-4',
      phase: '4. Bocejo-suspiro (yawn-sigh) e fala suave',
      duration: '~1 min',
      title: 'Retorno à fala natural (30–60 s)',
      instructions:
        'Faça 3 ou 4 bocejos-suspiros bem leves (som macio escorregando para o grave sem esforço) e finalize com 30 a 60 segundos de fala suave normal, em volume confortável.',
      why: 'Sinaliza o encerramento do esforço atlético vocal e restabelece a coordenação cotidiana de fala.',
    },
  ],
  avoid: [
    'Não sussurrar após cantar (sussurrar força a constrição glótica e resseca as pregas vocais).',
    'Não pigarrear repetidamente (prefira beber água e engolir suavemente ou fazer uma expiração silenciosa).',
    'Evitar pastilhas mentoladas ou anestésicas (mascaram dor e fadiga e ressecam a mucosa).',
    'Não testar notas extremas (gravíssimas ou agudíssimas) durante o desaquecimento.',
  ],
};

export const VOCAL_HEALTH_WARNING = {
  hydrationIntervalMin: 15,
  hydrationTip: 'Pausa e hidratação: beba água em temperatura ambiente e descanse a voz por 2–3 minutos a cada 15–20 minutos de prática.',
  redFlagsTitle: 'Sinais de alerta — saúde vocal',
  redFlags: [
    'Pare imediatamente se sentir dor, ardência, garganta arranhando, aperto, perda de agudos ou soprosidade persistente.',
    'Nunca pressione a base da língua nem empurre o queixo para baixo tentando forçar volume no grave.',
    'Rouquidão por mais de 2 semanas exige avaliação médica (otorrinolaringologista/laringologista) ou fonoaudiológica.',
  ],
};
