/** Verifies the packed Core entry points in an isolated consumer. */

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const cache = path.join(root, 'node_modules', '.cache');
mkdirSync(cache, { recursive: true });
const directory = mkdtempSync(path.join(cache, 'packed-core-'));
const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
function npm(cwd, ...args) {
  return execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, npm_config_cache: path.join(cache, 'npm') },
  });
}

try {
  const packed = JSON.parse(npm(root, 'pack', '--json', '--ignore-scripts', '--pack-destination', directory));
  const archive = Array.isArray(packed) ? packed[0] : packed[manifest.name];
  writeFileSync(path.join(directory, 'package.json'), JSON.stringify({ type: 'module', private: true }));
  npm(directory, 'install', '--offline', '--no-audit', '--no-fund', '--ignore-scripts', './' + archive.filename);
  const modules = Object.keys(manifest.exports).filter(key => !key.endsWith('.css'));
  const imports = modules.map(key => `export * from '${manifest.name}${key.slice(1)}';`).join('\n');
  writeFileSync(path.join(directory, 'index.ts'), imports);
  writeFileSync(path.join(directory, 'tsconfig.json'), JSON.stringify({ compilerOptions: {
    module: 'NodeNext', types: [], strict: true, noEmit: true, target: 'ES2020',
  }, files: ['index.ts'] }));
  execFileSync(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc')], { cwd: directory, stdio: 'inherit' });
  writeFileSync(path.join(directory, 'index.mjs'), imports);
  execFileSync(process.execPath, ['index.mjs'], { cwd: directory, stdio: 'inherit' });
  for (const [key, target] of Object.entries(manifest.exports)) {
    if (key.endsWith('.css')) readFileSync(path.join(directory, 'node_modules', manifest.name, target));
  }
  console.log(`Verified ${modules.length} compiled entry points and all CSS exports from ${archive.filename}`);
} finally {
  if (path.dirname(directory) !== cache) throw new Error('Unexpected package fixture directory');
  rmSync(directory, { recursive: true, force: true });
}
