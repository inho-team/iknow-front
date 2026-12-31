import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import spec from '../contracts/openapi.json' with { type: 'json' };

export function compatible(base, next) {
  assert.deepEqual(next.security, base.security);
  assert.deepEqual(next.components.securitySchemes, base.components.securitySchemes);
  for (const [name, schema] of Object.entries(base.components.schemas)) {
    assert.deepEqual(next.components.schemas[name], schema, 'Review existing schema ' + name);
  }
  for (const [path, methods] of Object.entries(base.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      const candidate = structuredClone(next.paths[path]?.[method]);
      // Only the 3.0.3 to 3.1.0 migration adds previously undocumented Problem responses.
      if (candidate && base.openapi === '3.0.3' && next.openapi === '3.1.0') {
        for (const [code, response] of Object.entries(candidate.responses)) {
          if (!['400', '401', '403', '404', '409', '412', '428', '429'].includes(code)) continue;
          if (path === '/api/v1/session' && method === 'delete') {
            if (code === '401' && !operation.responses[code]) {
              assert.deepEqual(response, { description: 'Missing or malformed session cookie' });
              delete candidate.responses[code];
            }
            continue;
          }
          assert.deepEqual(response.content, {
            'application/problem+json': { schema: { $ref: '#/components/schemas/Problem' } }
          });
          if (!(code in operation.responses)) delete candidate.responses[code];
          else if (!operation.responses[code].content) delete response.content;
        }
      }
      assert.deepEqual(candidate, operation, method + ' ' + path);
    }
  }
}

export function budget(samples) {
  assert.equal(samples.length, 80);
  assert.ok(samples.every((value) => Number.isFinite(value) && value >= 0));
  const p95 = samples.toSorted((a, b) => a - b)[75];
  assert.ok(p95 <= 1500, 'p95 ' + p95 + ' ms exceeds 1500 ms');
}

export function checkResponse(schema, data) {
  const model = spec.components.schemas[schema];
  for (const key of model.required) {
    const field = model.properties[key];
    if (field.type === 'integer') assert.ok(Number.isInteger(data[key]));
    else assert.equal(typeof data[key], field.type, schema + '.' + key);
    if (field.enum) assert.ok(field.enum.includes(data[key]));
  }
  return data;
}

if (import.meta.main) {
  for (const [input, name] of [
    ['approvals', 'approvals'],
    ['openapi', 'api'],
    ['upstream.openapi', 'upstream']
  ]) {
    const output =
      name === 'approvals'
        ? 'apps/example/features/approvals/upstream.d.ts'
        : 'apps/example/features/workflows/' + name + '.d.ts';
    const args = ['node_modules/openapi-typescript/bin/cli.js', 'contracts/' + input + '.json'];
    if (process.argv.includes('--write')) args.push('-o', output);
    const generated = execFileSync(process.execPath, args, { encoding: 'utf8' });
    if (args.length === 2)
      assert.equal(generated.trim(), (await readFile(output, 'utf8')).trim(), 'Run pnpm api:generate for ' + name);
  }
  if (process.env.API_BASE) compatible(JSON.parse(await readFile(process.env.API_BASE, 'utf8')), spec);
}
