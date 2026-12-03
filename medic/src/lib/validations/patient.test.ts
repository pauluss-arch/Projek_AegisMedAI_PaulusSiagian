import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createPatientSchema,
  medicalRecordNumSchema,
  patientApiPostSchema,
  patientApiPatchSchema,
  patientCollectionQuerySchema,
  patientIdParamSchema,
  patientUpdateSchema,
} from './patient.ts';
import type {
  PatientApiPatchInput,
  PatientApiPostInput,
  PatientCollectionQueryInput,
} from './patient.ts';

const validPatientInput = {
  medicalRecordNum: 'RM-2026-0101',
  name: 'Jordan Lee',
  age: 42,
  gender: 'unknown',
  eGFR: 90,
  hasPenicillinAlg: false,
  diseaseName: 'Community-acquired pneumonia',
  icdCode: 'UNVERIFIED',
  matchPercentage: 68,
  isRareDisease: false,
  symptoms: 'Fever and cough with shortness of breath.',
  prescribedDrug: null,
};

test('accepts a complete patient and diagnosis payload', () => {
  assert.equal(createPatientSchema.safeParse(validPatientInput).success, true);
});

test('POST and collection-query inferred types match parsed API payloads', () => {
  const postParsed = patientApiPostSchema.safeParse(validPatientInput);
  assert.equal(postParsed.success, true);
  if (postParsed.success) {
    const postInput: PatientApiPostInput = postParsed.data;
    assert.equal(postInput.age, 42);
  }

  const patchInput: PatientApiPatchInput = { eGFR: 60 };
  assert.equal(patientApiPatchSchema.safeParse(patchInput).success, true);

  const queryInput: PatientCollectionQueryInput = {
    page: 1,
    limit: 50,
    gender: 'male',
  };
  assert.equal(patientCollectionQuerySchema.safeParse(queryInput).success, true);
});

test('uses the required medical record format error message', () => {
  const result = medicalRecordNumSchema.safeParse('RM-26-0101');
  assert.equal(result.success, false);
  if (!result.success) {
    assert.equal(
      result.error.issues[0]?.message,
      'Format Nomor Rekam Medis harus RM-XXXX-XXXX (contoh: RM-2026-0101).',
    );
  }
});

test('rejects invalid patient age, eGFR, and symptoms with field errors', () => {
  const result = createPatientSchema.safeParse({
    ...validPatientInput,
    age: 0,
    eGFR: 151,
    symptoms: 'short',
  });
  assert.equal(result.success, false);
  if (!result.success) {
    const errors = result.error.flatten().fieldErrors;
    assert.ok(errors.age?.length);
    assert.ok(errors.eGFR?.length);
    assert.ok(errors.symptoms?.length);
  }
});

test('requires at least one patient safety update', () => {
  const result = patientUpdateSchema.safeParse({ id: '550e8400-e29b-41d4-a716-446655440000' });
  assert.equal(result.success, false);
});

test('API PATCH requires at least one update field', () => {
  assert.equal(patientApiPatchSchema.safeParse({}).success, false);
  assert.equal(patientApiPatchSchema.safeParse({ eGFR: 60 }).success, true);
  assert.equal(patientApiPatchSchema.safeParse({ hasPenicillinAlg: true }).success, true);
});

test('patient ID params require the UUID type used by Prisma', () => {
  assert.equal(patientIdParamSchema.safeParse({ id: '550e8400-e29b-41d4-a716-446655440000' }).success, true);
  assert.equal(patientIdParamSchema.safeParse({ id: '123' }).success, false);
});

test('collection query applies defaults and limit max 50', () => {
  const result = patientCollectionQuerySchema.safeParse({});
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.page, 1);
    assert.equal(result.data.limit, 20);
  }
  assert.equal(patientCollectionQuerySchema.safeParse({ page: 0 }).success, false);
  assert.equal(patientCollectionQuerySchema.safeParse({ limit: 51 }).success, false);
});

test('collection query parses model-specific filters', () => {
  const result = patientCollectionQuerySchema.safeParse({
    page: '2',
    limit: '50',
    gender: 'male',
    ageMin: '20',
    ageMax: '80',
    isRareDisease: 'true',
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.page, 2);
    assert.equal(result.data.limit, 50);
    assert.equal(result.data.isRareDisease, true);
  }
  assert.equal(patientCollectionQuerySchema.safeParse({ ageMin: 80, ageMax: 20 }).success, false);
});
