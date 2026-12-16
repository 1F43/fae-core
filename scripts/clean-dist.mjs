/** Clears old build output before compiling Core. */

import { rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = dirname(import.meta.dirname);
const output = resolve(root, 'dist');
if (dirname(output) !== root) throw Error('Unexpected build output directory.');
rmSync(output, { recursive: true, force: true });
