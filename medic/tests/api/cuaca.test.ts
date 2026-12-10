import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/eksternal/cuaca', () => ({
  ambilCuaca: vi.fn(),
}));

import { ambilCuaca } from '../../lib/eksternal/cuaca';
import { GET } from '../../app/api/v1/cuaca/route';

describe('API /api/v1/cuaca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET 200 mengembalikan data cuaca tiruan dengan header Cache-Control: no-store', async () => {
    const tiruan = { suhuC: 31.2, waktu: '2026-10-16T15:30' };
    vi.mocked(ambilCuaca).mockResolvedValue(tiruan);

    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(body).toEqual(tiruan);
  });

  it('GET 503 mengembalikan Problem Details application/problem+json saat ambilCuaca null', async () => {
    vi.mocked(ambilCuaca).mockResolvedValue(null);

    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(503);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body).toEqual({
      type: 'about:blank',
      title: 'Service Unavailable',
      status: 503,
      detail: 'Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat.',
    });
  });
});
