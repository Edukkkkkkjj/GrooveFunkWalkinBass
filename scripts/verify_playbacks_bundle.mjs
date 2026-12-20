// Verifica integridade do bundle de playbacks e loops em dist/library (ou library/) antes do deploy no GitHub Pages.
// Garante que nenhuma faixa do catalog.json retorne HTTP 404 na publicação e confere sha256 quando informado.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const targetRoot = resolve(process.cwd(), process.argv[2] ?? 'dist/library');
const catalogPath = resolve(targetRoot, 'metadata/catalog.json');

if (!existsSync(catalogPath)) {
  console.error(`ERRO: catalog.json não encontrado em ${catalogPath}`);
  process.exit(1);
}

const catalog = JSON.parse(readFileSync(catalogPath, 'utf-8'));
const items = Array.isArray(catalog.items) ? catalog.items : [];
const loops = Array.isArray(catalog.drumLoops) ? catalog.drumLoops : [];

const missing = [];
const mismatched = [];

function checkEntry(kind, entry) {
  const rel = entry.file;
  if (!rel) {
    missing.push(`${kind}:${entry.id ?? '?'} (campo file ausente)`);
    return;
  }
  const full = resolve(targetRoot, rel);
  if (!existsSync(full) || statSync(full).size === 0) {
    missing.push(`${kind}:${entry.id ?? rel} -> ${rel}`);
    return;
  }
  if (entry.sha256) {
    const hash = createHash('sha256').update(readFileSync(full)).digest('hex');
    if (hash !== entry.sha256) {
      mismatched.push(`${kind}:${entry.id} (sha256 divergente)`);
    }
  }
}

for (const item of items) checkEntry('playback', item);
for (const loop of loops) checkEntry('drumLoop', loop);

if (missing.length || mismatched.length) {
  if (missing.length) {
    console.error('ERRO: Arquivos ausentes no bundle (causariam HTTP 404):');
    for (const m of missing) console.error('  -', m);
  }
  if (mismatched.length) {
    console.error('ERRO: Arquivos com sha256 divergente:');
    for (const m of mismatched) console.error('  -', m);
  }
  process.exit(1);
}

console.log(`OK: ${items.length} playbacks e ${loops.length} loops de bateria verificados em ${targetRoot}`);
