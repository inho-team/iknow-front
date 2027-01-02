import { readFileSync } from 'node:fs';

for (const dir of ['.', 'packages/core', 'packages/ui']) {
  const manifest = JSON.parse(readFileSync(dir + '/package.json', 'utf8'));
  if (manifest.license !== 'Apache-2.0') throw new Error('Unexpected license in ' + dir);
  for (const file of ['LICENSE', 'NOTICE']) {
    const expected = readFileSync(file);
    if (!expected.length || !expected.equals(readFileSync(dir + '/' + file))) {
      throw new Error('Check ' + dir + '/' + file);
    }
  }
}

const allowed = new Set([
  'MIT',
  'Apache-2.0',
  'BSD-3-Clause',
  'BSD-2-Clause',
  'ISC',
  'Python-2.0',
  'MPL-2.0',
  'CC-BY-4.0',
  '(MIT OR CC0-1.0)',
  'Apache-2.0 AND LGPL-3.0-or-later'
]);
const licenses = JSON.parse(readFileSync(0, 'utf8'));
if (!Object.keys(licenses).length) throw new Error('Empty license report');
for (const [license, packages] of Object.entries(licenses)) {
  console.log(license, packages.map((pkg) => pkg.name).join(', '));
  const libvipsOnly =
    license === 'LGPL-3.0-or-later' &&
    packages.length > 0 &&
    packages.every((pkg) => /^@img\/sharp-libvips-[a-z0-9-]+$/.test(pkg.name));
  const cruiserFileSystem =
    license === 'BlueOak-1.0.0' && packages.length > 0 && packages.every((pkg) => pkg.name === 'graceful-fs');
  const combined = license.split(/\s+AND\s+/);
  const compatible =
    combined.length > 1 && combined.every((part) => /^[A-Za-z0-9.-]+$/.test(part) && allowed.has(part));
  if (!compatible && !allowed.has(license) && !libvipsOnly && !cruiserFileSystem) process.exitCode = 1;
}
