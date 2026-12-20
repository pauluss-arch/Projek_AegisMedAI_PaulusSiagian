import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { bacaSesi } from '../../../../lib/sesi';
import {
  KeyLifecycleError,
  getSharedKeyManager,
} from '../../../../src/crypto/keyManager';
import {
  malformedJsonProblem,
  problem,
  problemDetails,
  validationProblem,
} from '../../../../src/lib/http/problem-details';

const keyActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('generate'),
    algorithm: z.enum(['ed25519', 'x25519']),
    purpose: z.string().trim().min(2).max(64).optional(),
  }).strict(),
  z.object({
    action: z.literal('rotate'),
    algorithm: z.enum(['ed25519', 'x25519']),
    purpose: z.string().trim().min(2).max(64).optional(),
  }).strict(),
  z.object({
    action: z.literal('revoke'),
    keyId: z.string().trim().min(3).max(128),
    reason: z.string().trim().min(3).max(200).optional(),
  }).strict(),
]);

export async function GET(): Promise<NextResponse> {
  const session = await bacaSesi();
  if (!session) {
    return problem(401, 'Unauthorized', 'Sesi autentikasi diperlukan.');
  }
  if (session.peran !== 'dokter' && session.peran !== 'admin') {
    return problem(403, 'Forbidden', 'Hanya dokter atau admin yang dapat melihat metadata kunci publik.');
  }

  const keyManager = getSharedKeyManager();
  return NextResponse.json({
    data: keyManager.listPublicKeys(),
  });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await bacaSesi();
  if (!session) {
    return problem(401, 'Unauthorized', 'Sesi autentikasi diperlukan.');
  }
  if (session.peran !== 'dokter' && session.peran !== 'admin') {
    return problem(403, 'Forbidden', 'Hanya dokter atau admin yang berwenang mengelola siklus hidup kunci.');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return malformedJsonProblem(undefined, request.nextUrl.pathname);
  }

  const parsed = keyActionSchema.safeParse(body);
  if (!parsed.success) {
    return validationProblem(parsed.error, 'Payload manajemen kunci tidak valid.', request.nextUrl.pathname);
  }

  const keyManager = getSharedKeyManager();
  try {
    const input = parsed.data;
    if (input.action === 'generate') {
      const created = keyManager.generateKey(input.algorithm, input.purpose);
      return NextResponse.json({ data: created }, { status: 201 });
    }
    if (input.action === 'rotate') {
      const rotated = keyManager.rotateKey(input.algorithm, input.purpose);
      return NextResponse.json({ data: rotated }, { status: 200 });
    }
    const revoked = keyManager.revokeKey(input.keyId, input.reason);
    return NextResponse.json({ data: revoked }, { status: 200 });
  } catch (error) {
    if (error instanceof KeyLifecycleError) {
      if (error.code === 'KEY_NOT_FOUND') {
        return problem(404, 'Key Not Found', error.message);
      }
      return problemDetails(400, 'Key Lifecycle Error', error.message, {
        instance: request.nextUrl.pathname,
      });
    }
    throw error;
  }
}
