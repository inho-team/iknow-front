import assert from 'node:assert/strict';
import test from 'node:test';
import * as schemas from '../packages/core/dist/contracts.js';

test('workflow inputs reject unknown properties and invalid values', () => {
  for (const [schema, valid, invalid] of [
    [
      schemas.CredentialsSchema,
      { username: 'user', password: crypto.randomUUID() },
      { username: 'a', password: 'short' }
    ],
    [schemas.TeamInputSchema, { name: 'team' }, { name: 123 }],
    [schemas.MemberInputSchema, { role: 'viewer' }, { role: 'admin' }],
    [schemas.NoteInputSchema, { title: 'note' }, { title: 'x'.repeat(256) }],
    [schemas.ReportInputSchema, { reportId: 'note-1' }, { reportId: '../' }]
  ]) {
    assert.equal(schema.safeParse(valid).success, true);
    assert.equal(schema.safeParse({ ...valid, extra: true }).success, false);
    assert.equal(schema.safeParse(invalid).success, false);
  }
});

test('response schemas check nested fields and safe session lifetime', () => {
  const token = 'a'.repeat(43);
  assert.equal(schemas.SessionResponseSchema.safeParse({ token, expiresIn: 1 }).success, true);
  assert.equal(schemas.SessionResponseSchema.safeParse({ token, expiresIn: 2 ** 53 }).success, false);
  assert.equal(schemas.ProblemSchema.safeParse({ code: 'ERROR', errors: [{ field: 'id' }] }).success, false);
  assert.equal(schemas.OrganizationsSchema.safeParse([{ id: 'x', name: 'team', role: 'admin' }]).success, false);
  assert.equal(schemas.JobSchema.safeParse({ id: 'job', status: 'unknown' }).success, false);
  assert.equal(
    schemas.ReportSchema.safeParse({ noteId: 'a', title: 'b', revision: 1, generatedAt: 'bad' }).success,
    false
  );
  assert.equal(schemas.HealthSchema.safeParse({ online: 1 }).success, false);
});
