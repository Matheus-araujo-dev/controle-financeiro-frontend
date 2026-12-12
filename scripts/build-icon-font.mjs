#!/usr/bin/env node
/**
 * PERF-07: gera o subset auto-hospedado do Material Symbols Outlined.
 *
 * 1. Varre `src/` atrás de nomes de ícone (texto de JSX e strings literais) e cruza com a
 *    lista oficial de codepoints — o resultado é um superconjunto seguro dos ícones usados.
 * 2. Baixa do Google Fonts só esses glifos (`icon_names=`), com os eixos FILL 0..1 e
 *    wght 400, e grava em `public/fonts/material-symbols-outlined.woff2`.
 * 3. Grava a lista em `src/styles/material-symbols-icons.json`, que o teste
 *    `icon-font.test.ts` usa para barrar ícone novo fora do subset.
 *
 * Uso: `node scripts/build-icon-font.mjs` (precisa de rede). Rode de novo ao usar um ícone novo.
 */
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CODEPOINTS_URL =
  'https://raw.githubusercontent.com/google/material-design-icons/master/variablefont/MaterialSymbolsOutlined%5BFILL%2CGRAD%2Copsz%2Cwght%5D.codepoints';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|mjs)$/.test(name) && !/\.test\./.test(name)) out.push(full);
  }
  return out;
}

const codepoints = new Set(
  (await (await fetch(CODEPOINTS_URL)).text())
    .split('\n')
    .map((line) => line.split(' ')[0])
    .filter(Boolean)
);

const candidates = new Set();
for (const file of walk(join(root, 'src'))) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(/['"`>]\s*([a-z][a-z0-9_]{1,40})\s*['"`<]/g)) candidates.add(match[1]);
}
const icons = [...candidates].filter((name) => codepoints.has(name)).sort();

const cssUrl = `https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0..1,0&icon_names=${icons.join(',')}&display=block`;
const css = await (await fetch(cssUrl, { headers: { 'User-Agent': UA } })).text();
const fontUrl = css.match(/url\((https:[^)]+)\)/)?.[1];
if (!fontUrl) throw new Error(`Resposta inesperada do Google Fonts:\n${css}`);
const font = Buffer.from(await (await fetch(fontUrl)).arrayBuffer());

mkdirSync(join(root, 'public/fonts'), { recursive: true });
writeFileSync(join(root, 'public/fonts/material-symbols-outlined.woff2'), font);
writeFileSync(join(root, 'src/styles/material-symbols-icons.json'), `${JSON.stringify(icons, null, 2)}\n`);
console.log(`${icons.length} ícones, ${(font.length / 1024).toFixed(1)} KiB`);
