import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';

const read = (file) => readFileSync(file, 'utf8');
const json = (file) => JSON.parse(read(file));
const snapshot = 'contracts/package-api.json';
const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });

function signatures(root, manifest) {
  const entries = Object.entries(manifest.exports);
  const files = entries.flatMap(([, entry]) => (entry.types ? [join(root, entry.types)] : []));
  const program = ts.createProgram(files, {
    module: ts.ModuleKind.NodeNext,
    types: [],
    noLib: true,
    skipLibCheck: true
  });
  const checker = program.getTypeChecker();
  const result = {};
  for (const [path, entry] of entries) {
    if (typeof entry === 'string' && path.endsWith('.css')) {
      result[path] = 'css';
      for (const [, name] of read(join(root, entry)).matchAll(/(--[\w-]+)\s*:/g)) result[path + ':' + name] = 'token';
      continue;
    }
    assert.ok(entry.types && entry.import, 'Missing package entry ' + path);
    const source = program.getSourceFile(join(root, entry.types));
    assert.ok(source, 'Build the declarations for ' + path);
    const entryModule = checker.getSymbolAtLocation(source);
    assert.ok(entryModule, 'No module for ' + path);
    result[path] = 'module';
    for (const exported of checker.getExportsOfModule(entryModule)) {
      const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
      const declarations = new Set(symbol.declarations);
      assert.ok(declarations.size, 'Unresolved export ' + exported.name);
      // Include local helper types (e.g. component props) that are not independent exports.
      function visit(node) {
        if (ts.isTypeReferenceNode(node) || ts.isTypeQueryNode(node)) {
          const type = checker.getSymbolAtLocation(node.typeName ?? node.exprName);
          for (const declaration of type?.declarations ?? []) {
            if (
              declaration.getSourceFile() === node.getSourceFile() &&
              (ts.isTypeAliasDeclaration(declaration) ||
                ts.isInterfaceDeclaration(declaration) ||
                ts.isVariableDeclaration(declaration)) &&
              !(ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Export)
            )
              declarations.add(declaration);
          }
        }
        ts.forEachChild(node, visit);
      }
      const parts = [];
      if (checker.getTypeOnlyAliasDeclaration(exported)) parts.push('type-only');
      for (const declaration of declarations) {
        visit(declaration);
        parts.push(printer.printNode(ts.EmitHint.Unspecified, declaration, declaration.getSourceFile()));
      }
      result[path + ':' + exported.name] = parts.join('\n');
    }
  }
  return Object.fromEntries(Object.entries(result).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function version(value) {
  assert.match(value, /^0\.\d+\.\d+$/, 'Expected a 0.x package version');
  return value.split('.').map(Number);
}

const changelog = read('CHANGELOG.md');
const current = {};
for (const key of ['core', 'ui']) {
  const root = resolve('packages', key);
  const pkg = json(join(root, 'package.json'));
  version(pkg.version);
  const label = (key === 'ui' ? 'UI' : key) + ' ' + pkg.version + ' 후보';
  for (const file of ['CHANGELOG.md', 'docs/usage.md', 'docs/library.md']) {
    assert.ok(read(file).includes(label), file + ' must include ' + label);
  }
  current[key] = { name: pkg.name, version: pkg.version, exports: signatures(root, pkg) };
}

function compare(base) {
  const failures = [];
  for (const [key, pkg] of Object.entries(current)) {
    const prior = base[key];
    const [, minor, patch] = version(pkg.version);
    const [, oldMinor, oldPatch] = version(prior.version);
    assert.ok(minor > oldMinor || (minor === oldMinor && patch >= oldPatch), key + ' version regression');
    assert.equal(pkg.name, prior.name, 'Package renamed: ' + key);
    if (Object.keys(pkg.exports).some((name) => !Object.hasOwn(prior.exports, name)) && minor === oldMinor) {
      failures.push(key + ' new exports require a minor version increase');
    }
    const guide = 'docs/upgrading/' + pkg.version + '.md';
    const notes = existsSync(guide) ? read(guide) : '';
    for (const [name, signature] of Object.entries(prior.exports)) {
      if (pkg.exports[name] === signature) continue;
      const marker = 'BREAKING ' + key + ' ' + pkg.version + ' ' + name;
      if (
        minor > oldMinor &&
        [changelog, notes].every((text) =>
          text.split(/\r?\n/).some((line) => line.replace(/^- /, '').trim() === marker)
        )
      )
        continue;
      const kind = Object.hasOwn(pkg.exports, name) ? 'changed' : 'removed';
      failures.push(
        kind + ' ' + key + ' ' + name + ' — raise minor and document "' + marker + '" in CHANGELOG.md and ' + guide
      );
    }
  }
  if (failures.length) throw new Error(failures.join('\n'));
}

if (process.env.PACKAGE_API_BASE) compare(json(process.env.PACKAGE_API_BASE));
if (existsSync(snapshot)) compare(json(snapshot));
if (process.argv.includes('--write')) writeFileSync(snapshot, JSON.stringify(current, null, 2) + '\n');
else
  assert.deepEqual(
    current,
    json(snapshot),
    'Public API snapshot differs. Review changes and run pnpm api:check --write'
  );
for (const [name, pkg] of Object.entries(current))
  console.log(name, pkg.version, Object.keys(pkg.exports).length, 'public entries');
