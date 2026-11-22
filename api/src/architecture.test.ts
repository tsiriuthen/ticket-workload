// Guards the module boundaries that keep each feature extractable into its own service.
//   - src/shared must not import any module
//   - a module may import src/shared, its own files, and another module's contracts.ts only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = dirname(fileURLToPath(import.meta.url));
const MODULES_DIR = join(SRC, 'modules');

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full) : full.endsWith('.ts') ? [full] : [];
  });
}

function relativeImports(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  const specifiers = [...source.matchAll(/from\s+['"](\.[^'"]+)['"]/g)].map((m) => m[1]!);
  return specifiers.map((s) => resolve(dirname(file), s));
}

function moduleOf(file: string): string | null {
  const rel = relative(MODULES_DIR, file);
  return rel.startsWith('..') ? null : rel.split(sep)[0]!;
}

test('shared code does not depend on any feature module', () => {
  for (const file of filesUnder(join(SRC, 'shared'))) {
    for (const target of relativeImports(file)) {
      assert.equal(moduleOf(target), null, `${relative(SRC, file)} imports module code ${relative(SRC, target)}`);
    }
  }
});

test('modules only reach other modules through contracts.ts', () => {
  for (const file of filesUnder(MODULES_DIR)) {
    const own = moduleOf(file);
    for (const target of relativeImports(file)) {
      const other = moduleOf(target);
      if (other === null || other === own) continue;
      assert.ok(
        target.endsWith(`${sep}contracts.ts`),
        `${relative(SRC, file)} imports ${relative(SRC, target)}; use ${other}/contracts.ts or an event instead`,
      );
    }
  }
});
