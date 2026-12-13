import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

// O backend limita `pageSize` a 1000 (PageRequest.MaxPageSize): pedir mais devolve só 1000 e a
// tela acha que tem tudo. Nenhum literal de pageSize no código pode passar disso.
const MAX_PAGE_SIZE = 1000;
const root = resolve(__dirname, '..');

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) out.push(full);
  }
  return out;
}

describe('limite de pageSize do backend', () => {
  it(`nenhuma chamada pede mais de ${MAX_PAGE_SIZE} itens por página`, () => {
    const excessos: string[] = [];
    for (const file of sourceFiles(root)) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/pageSize\s*[:=]\s*([\d_]+)/g)) {
        if (Number(match[1].replace(/_/g, '')) > MAX_PAGE_SIZE) excessos.push(`${file.replace(root, 'src')}: ${match[0]}`);
      }
      for (const match of text.matchAll(/(?:PAGE_SIZE|MAX_REPORT_ROWS)\s*=\s*([\d_]+)/g)) {
        if (Number(match[1].replace(/_/g, '')) > MAX_PAGE_SIZE) excessos.push(`${file.replace(root, 'src')}: ${match[0]}`);
      }
    }
    expect(excessos).toEqual([]);
  });
});
