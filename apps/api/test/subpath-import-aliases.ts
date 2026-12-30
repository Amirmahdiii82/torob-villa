import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(rootDir, 'src');

export const subpathImportAliases: ReadonlyArray<{ find: RegExp; replacement: string }> = [
  { find: /^#src\/(.*)\.js$/, replacement: `${srcDir}/$1.ts` },
  { find: /^#config\/(.*)\.js$/, replacement: `${srcDir}/shared/config/$1.ts` },
  { find: /^#database\/(.*)\.js$/, replacement: `${srcDir}/shared/database/$1.ts` },
  { find: /^#redis\/(.*)\.js$/, replacement: `${srcDir}/shared/redis/$1.ts` },
  { find: /^#swagger\/(.*)\.js$/, replacement: `${srcDir}/shared/swagger/$1.ts` },
  { find: /^#modules\/(.*)\.js$/, replacement: `${srcDir}/modules/$1.ts` },
  { find: /^#filters\/(.*)\.js$/, replacement: `${srcDir}/shared/filters/$1.ts` },
  { find: /^#interceptors\/(.*)\.js$/, replacement: `${srcDir}/shared/interceptors/$1.ts` },
  { find: /^#errors\/(.*)\.js$/, replacement: `${srcDir}/shared/errors/$1.ts` },
  { find: /^#http\/(.*)\.js$/, replacement: `${srcDir}/shared/http/$1.ts` },
  { find: /^#pipes\/(.*)\.js$/, replacement: `${srcDir}/shared/pipes/$1.ts` },
  { find: /^#shared\/(.*)\.js$/, replacement: `${srcDir}/shared/$1.ts` },
];
