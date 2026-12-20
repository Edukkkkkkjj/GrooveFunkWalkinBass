// Banner discreto de Consentimento Local (estilo cookies — 100% no dispositivo do usuário).
import type { ConsentStatus } from '../core/userProfile';

interface Props {
  status: ConsentStatus;
  onDecide: (decision: 'granted' | 'denied') => void;
}

export function ConsentBanner({ status, onDecide }: Props) {
  if (status !== 'undecided') return null;

  return (
    <aside className="consent-banner" role="dialog" aria-label="Consentimento de armazenamento local">
      <div className="consent-text">
        <strong>Privacidade local (100% no seu dispositivo)</strong>
        <p>
          Suas preferências (<code>localStorage</code>) e gravações de áudio (<code>IndexedDB</code>) ficam salvos{' '}
          <b>apenas neste navegador</b> — nada é enviado para servidores externos. Deseja permitir salvamento automático?
        </p>
      </div>
      <div className="consent-actions">
        <button className="primary" onClick={() => onDecide('granted')}>
          Permitir salvamento local
        </button>
        <button onClick={() => onDecide('denied')}>
          Recusar salvamento automático
        </button>
      </div>
    </aside>
  );
}
