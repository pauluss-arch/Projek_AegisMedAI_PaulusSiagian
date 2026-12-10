import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { ambilCuaca } from '../../lib/eksternal/cuaca';

function stubFetch(
  impl: (input: string | URL | Request, init?: RequestInit) => Promise<Response>,
) {
  const mockFn = vi.fn(impl);
  vi.stubGlobal('fetch', mockFn);
  return mockFn;
}

describe('lib/eksternal/cuaca — ambilCuaca()', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('(a) respons valid mengembalikan { suhuC, waktu } dan URL memuat current=temperature_2m', async () => {
    const fetchMock = stubFetch(async () =>
      new Response(
        JSON.stringify({
          current: { time: '2026-10-16T15:30', temperature_2m: 31.2 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const hasil = await ambilCuaca();

    expect(hasil).toEqual({ suhuC: 31.2, waktu: '2026-10-16T15:30' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const dipanggilDengan = String(fetchMock.mock.calls[0]?.[0] ?? '');
    expect(dipanggilDengan).toContain('current=temperature_2m');
  });

  it('(b) status 503 dari layanan cuaca mengembalikan null', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubFetch(async () => new Response('Service Unavailable', { status: 503 }));

    const hasil = await ambilCuaca();

    expect(hasil).toBeNull();
  });

  it('(c) format respons berubah ({ current: { temp: "panas" } }) mengembalikan null', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubFetch(async () =>
      new Response(JSON.stringify({ current: { temp: 'panas' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const hasil = await ambilCuaca();

    expect(hasil).toBeNull();
  });

  it('(d) fetch melempar DOMException TimeoutError mengembalikan null', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubFetch(async () => {
      throw new DOMException('habis', 'TimeoutError');
    });

    const hasil = await ambilCuaca();

    expect(hasil).toBeNull();
  });
});
