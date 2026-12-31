import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compatible, budget } from '../tools/contract.mjs';
import spec from '../contracts/openapi.json' with { type: 'json' };

test('rejects removed routes and changed response fields', () => {
  const changed = structuredClone(spec);
  delete changed.paths['/api/v1/notes'].post;
  assert.throws(() => compatible(spec, changed));
  const broken = structuredClone(spec);
  broken.components.schemas.Note.properties.title.type = 'integer';
  assert.throws(() => compatible(spec, broken));
  compatible(spec, structuredClone(spec));
});

test('enforces a p95 budget over the entire load sample', () => {
  budget(Array(80).fill(500));
  assert.throws(() => budget(Array(80).fill(1501)));
  assert.throws(() => budget(Array(79).fill(10)));
});

test('both contracts track Spring wire fields while the BFF keeps tokens private', async () => {
  const { default: spring } = await import('../contracts/upstream.openapi.json', { with: { type: 'json' } });
  assert.equal(spec.openapi, '3.1.0');
  assert.equal(spring.openapi, '3.1.0');
  assert.equal(spring.components.schemas.SessionResponse.properties.expiresIn.minimum, 1);
  assert.equal(spring.components.securitySchemes.bearer.scheme, 'bearer');
  assert.ok(spring.paths['/api/v1/session'].post.responses[200]);
  assert.ok(spec.paths['/api/v1/session'].post.responses[204]);
  const logout = spring.paths['/api/v1/session'].delete;
  assert.deepEqual(Object.keys(logout.responses), ['204']);
  assert.deepEqual(logout.security, [{}, { bearer: [] }]);
  assert.ok(spec.paths['/api/v1/session'].delete.responses[401]);
  assert.equal(spec.paths['/api/v1/session'].delete.responses[401].content, undefined);
  assert.equal(spec.components.schemas.SessionResponse, undefined);
  for (const [path, methods] of Object.entries(spec.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      const source = spring.paths[path][method];
      for (const code of [400, 401, 403, 404, 409, 412, 428]) {
        if (source.responses[code])
          assert.equal(
            operation.responses[code].content['application/problem+json'].schema.$ref,
            '#/components/schemas/Problem'
          );
      }
    }
  }
});

test('the Problem migration still rejects breaking changes to existing responses', () => {
  const base = structuredClone(spec);
  base.openapi = '3.0.3';
  delete base.components.schemas.Problem;
  for (const methods of Object.values(base.paths)) {
    for (const operation of Object.values(methods)) {
      for (const code of ['400', '401', '403', '404', '409', '412', '428']) delete operation.responses[code];
      delete operation.responses[429].content;
    }
  }
  compatible(base, spec);
  for (const code of [201, 429]) {
    const changed = structuredClone(spec);
    delete changed.paths['/api/v1/notes'].post.responses[code].headers;
    assert.throws(() => compatible(base, changed));
  }
  const broken = structuredClone(spec);
  delete broken.paths['/api/v1/notes'].post.responses[401].content;
  assert.throws(() => compatible(base, broken));
});
