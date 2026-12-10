import { NextResponse } from 'next/server';
import type { ZodError } from 'zod';

export type ProblemDetails = {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  errors?: Array<{ path: string; message: string }>;
};

export function problem(
  status: number,
  title: string,
  detail: string,
): NextResponse<ProblemDetails> {
  return NextResponse.json(
    { type: 'about:blank', title, status, detail },
    {
      status,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  );
}

export function problemDetails(
  status: 400 | 422,
  title: string,
  detail: string,
  options?: {
    instance?: string;
    errors?: Array<{ path: string; message: string }>;
  },
): NextResponse<ProblemDetails> {
  const body: ProblemDetails = {
    type: 'about:blank',
    title,
    status,
    detail,
    ...(options?.instance ? { instance: options.instance } : {}),
    ...(options?.errors ? { errors: options.errors } : {}),
  };

  return NextResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

export function malformedJsonProblem(
  detail = 'Request body mengandung JSON yang tidak valid.',
  instance?: string,
): NextResponse<ProblemDetails> {
  return problemDetails(400, 'Malformed JSON', detail, { instance });
}

export function validationProblem(
  error: ZodError,
  detail = 'Request tidak memenuhi aturan validasi.',
  instance?: string,
): NextResponse<ProblemDetails> {
  const errors = error.issues.map((issue) => ({
    path: issue.path.length ? issue.path.join('.') : 'body',
    message: issue.message,
  }));

  return problemDetails(422, 'Unprocessable Content', detail, { instance, errors });
}
