import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const src = resolve(__dirname, '..');

function apiModules(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'generated' ? [] : apiModules(path);
    return /-api\.ts$/.test(name) && !name.endsWith('.test.ts') ? [path] : [];
  });
}

// API-08: contratos derivam de types/generated/api.ts (ApiContract<Api.X>); uma interface escrita à mão
// num módulo de API passa nos gates e quebra em runtime quando o backend renomeia um campo.
it('módulos *-api.ts não declaram interfaces de contrato à mão', () => {
  const offenders = apiModules(src).flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/^export interface (\w+)/gm)].map((match) => `${relative(src, file)}: ${match[1]}`)
  );
  expect(offenders).toEqual([]);
});
