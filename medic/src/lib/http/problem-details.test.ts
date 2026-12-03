import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { malformedJsonProblem, validationProblem } from './problem-details.ts';

test('malformed JSON uses application/problem+json and 400', async () => {
  const response = malformedJsonProblem('Invalid JSON', '/api/v1/patients');
  assert.equal(response.status, 400);
  assert.equal(response.headers.get('content-type'), 'application/problem+json');

  const body = await response.json();
  assert.equal(body.status, 400);
  assert.equal(body.title, 'Malformed JSON');
  assert.equal(body.instance, '/api/v1/patients');
});

test('validation errors use application/problem+json and 422', async () => {
  const parsed = z.object({ eGFR: z.number().min(5) }).safeParse({ eGFR: 2 });
  assert.equal(parsed.success, false);
  if (parsed.success) return;

  const response = validationProblem(parsed.error, 'Payload invalid.', '/api/v1/patients');
  assert.equal(response.status, 422);
  assert.equal(response.headers.get('content-type'), 'application/problem+json');

  const body = await response.json();
  assert.equal(body.status, 422);
  assert.equal(body.title, 'Unprocessable Content');
  assert.equal(body.errors?.[0]?.path, 'eGFR');
});
