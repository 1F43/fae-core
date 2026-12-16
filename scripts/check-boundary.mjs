/** Checks that Core remains independent of framework runtimes and adapters. */

import { isBuiltin } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const adapter = /(?:^|[/.-])(?:adapters?|react|vue|angular|svelte|solid-js|preact|jsx-runtime|element)(?:$|[/.-])/i;

export function checkManifest(manifest) {
  const errors = [];
  for (const field of ['bundledDependencies', 'bundleDependencies']) {
    const bundled = manifest[field];
    if (bundled === true || (Array.isArray(bundled) && bundled.length)) errors.push(`${field}: bundled packages`);
  }
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies', 'devDependencies']) {
    for (const name of Object.keys(manifest[field] ?? {})) {
      if (field !== 'devDependencies' || name !== 'typescript') errors.push(`${field}: ${name}`);
    }
  }
  function inspectExports(value) {
    if (typeof value === 'string') {
      if (!/^\.\/(?:dist|styles)\//.test(value) || value.includes('..') || adapter.test(value)) errors.push(`invalid export target: ${value}`);
    } else {
      for (const [key, target] of Object.entries(value ?? {})) {
        if (adapter.test(key)) errors.push(`adapter export: ${key}`);
        inspectExports(target);
      }
    }
  }
  inspectExports(manifest.exports);
  return errors;
}

export function checkSource(file, source) {
  const errors = [];
  const shipped = /^(?:src|dist)\//.test(file);
  if (adapter.test(file) || /\.[jt]sx$/.test(file)) errors.push('adapter or JSX file');
  function dependency(specifier) {
    if (adapter.test(specifier)) errors.push(specifier);
    if (specifier.startsWith('.')) {
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
      if (target.startsWith('../') || target.includes('/node_modules/') || adapter.test(target)
          || (shipped && !target.startsWith(file.split('/')[0] + '/'))) errors.push(specifier);
    } else if (shipped || !(isBuiltin(specifier) || specifier === 'typescript' || specifier.startsWith('@fae-suite/core/'))) {
      errors.push(specifier);
    }
  }
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  for (const ref of ast.typeReferenceDirectives) errors.push(`ambient types: ${ref.fileName}`);
  for (const ref of ast.referencedFiles) dependency(ref.fileName);
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      dependency(node.moduleSpecifier.text);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      dependency(node.argument.literal.text);
    } else if (ts.isExternalModuleReference(node) && ts.isStringLiteralLike(node.expression)) {
      dependency(node.expression.text);
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
        || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      const spec = node.arguments[0];
      if (spec && ts.isStringLiteralLike(spec)) dependency(spec.text);
      else if (shipped) errors.push('unresolved dynamic import');
    }
    if (ts.isPropertyAccessExpression(node) && node.expression.getText(ast).endsWith('customElements') && node.name.text === 'define') {
      errors.push('custom-element registration belongs to a product');
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return errors;
}

function scan(directory, errors) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (['.git', 'node_modules'].includes(entry.name)) continue;
    const filename = path.join(directory, entry.name);
    const relative = path.relative(root, filename).split(path.sep).join('/');
    if (adapter.test(relative) || /\.(?:vue|svelte|astro|[cm]?[jt]sx)$/i.test(entry.name)) {
      errors.push(`framework or adapter path: ${relative}`);
    }
    if (entry.isSymbolicLink()) { errors.push(`uninspected symlink: ${relative}`); continue; }
    if (entry.isDirectory()) scan(filename, errors);
    else if (entry.name === 'package.json' && path.resolve(directory) !== path.resolve(root)) {
      errors.push(...checkManifest(JSON.parse(readFileSync(filename, 'utf8'))).map(error => `${relative}: ${error}`));
    }
    else if (/\.[cm]?[jt]sx?$/.test(entry.name)) {
      const file = path.relative(root, filename).split(path.sep).join('/');
      for (const error of checkSource(file, readFileSync(filename, 'utf8'))) errors.push(`${file}: ${error}`);
    }
  }
}

if (path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const errors = checkManifest(JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')));
  scan(root, errors);
  if (errors.length) throw new Error(errors.join('\n'));
}
