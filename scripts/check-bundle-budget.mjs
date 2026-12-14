// Orçamento do JavaScript inicial (R2-FE-06): soma os scripts e modulepreloads referenciados em
// dist/index.html e falha quando o total passa do limite. Rodar depois de `npm run build`.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const distDir = process.argv[2] ?? 'dist';
// Limites em kB (1 kB = 1000 bytes). Medido em 2026-12: ~410 kB / ~133 kB gzip.
const BUDGET_RAW_KB = Number(process.env.BUNDLE_BUDGET_RAW_KB ?? 480);
const BUDGET_GZIP_KB = Number(process.env.BUNDLE_BUDGET_GZIP_KB ?? 160);

const html = readFileSync(join(distDir, 'index.html'), 'utf8');
const files = [...new Set([...html.matchAll(/(?:href|src)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]))];
if (files.length === 0) {
  console.error('Nenhum script inicial encontrado em index.html; o build mudou de formato?');
  process.exit(1);
}

let raw = 0;
let gzip = 0;
for (const file of files) {
  const content = readFileSync(join(distDir, file));
  const gz = gzipSync(content).length;
  raw += content.length;
  gzip += gz;
  console.log(`${file}  ${(content.length / 1000).toFixed(1)} kB  (gzip ${(gz / 1000).toFixed(1)} kB)`);
}

const rawKb = raw / 1000;
const gzipKb = gzip / 1000;
console.log(`JS inicial: ${rawKb.toFixed(1)} kB (limite ${BUDGET_RAW_KB}) · gzip ${gzipKb.toFixed(1)} kB (limite ${BUDGET_GZIP_KB}) · ${files.length} arquivos`);

if (rawKb > BUDGET_RAW_KB || gzipKb > BUDGET_GZIP_KB) {
  console.error('JS inicial acima do orçamento. Carregue telas e bibliotecas pesadas sob demanda (lazy) ou ajuste o limite com justificativa.');
  process.exit(1);
}
