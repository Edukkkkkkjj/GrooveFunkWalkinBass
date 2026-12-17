import { VERSIONS } from '../core/generator';
import type { Project } from '../core/project';

export const recLabel = (rec: NonNullable<Project['rec']>) => `${rec.style} · ${VERSIONS.find(v => v.id === rec.version)?.name ?? rec.version}`;

/** Borda vermelha fina com a etiqueta "Estilo recomendado" acima: o mesmo destaque dos botões do Estúdio. */
export function RecTag({ rec }: { rec: NonNullable<Project['rec']> }) {
  return (
    <span className="rec" title={rec.why}>
      <i className="rec-badge">Estilo recomendado</i>
      <span className="rec-text">{recLabel(rec)}</span>
    </span>
  );
}
