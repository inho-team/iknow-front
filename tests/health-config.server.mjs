import assert from 'node:assert/strict';
import test from 'node:test';
import { readUpstreamConfig } from '../apps/example/features/health/config.ts';

test('defaults to readiness on the local backend and reports the default origin', () => {
  const config = readUpstreamConfig({});
  assert.equal(config.ok, true);
  assert.equal(config.mode, 'readiness');
  assert.equal(config.origin.href, 'http://127.0.0.1:3100/');
  assert.equal(config.defaultedOrigin, true);
  assert.equal(readUpstreamConfig({ API_ORIGIN: 'https://api.example.test' }).defaultedOrigin, false);
});

test('rejects an unknown mode and a relative or non-HTTP origin with error codes', () => {
  assert.equal(readUpstreamConfig({ API_HEALTH_MODE: 'deep' }).code, 'HEALTH_MODE');
  assert.equal(readUpstreamConfig({ API_ORIGIN: 'api.example.test' }).code, 'HEALTH_ORIGIN');
  assert.equal(readUpstreamConfig({ API_ORIGIN: 'file:///etc/passwd' }).code, 'HEALTH_ORIGIN');
  assert.equal(
    readUpstreamConfig({ API_HEALTH_MODE: 'liveness', API_ORIGIN: 'http://127.0.0.1:8080' }).mode,
    'liveness'
  );
});

test('flags ignored origin components without rejecting existing deployments', () => {
  for (const suffix of ['/api', '?x=1', '#section', '/']) {
    const config = readUpstreamConfig({ API_ORIGIN: 'https://api.example.test' + suffix });
    assert.equal(config.ignoredComponents, suffix !== '/');
  }
});
