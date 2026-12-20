import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { ambilInfoObat } from '../../lib/eksternal/obat';

function stubFetch(
  impl: (input: string | URL | Request, init?: RequestInit) => Promise<Response>,
) {
  const mockFn = vi.fn(impl);
  vi.stubGlobal('fetch', mockFn);
  return mockFn;
}

describe('lib/eksternal/obat — ambilInfoObat()', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('(a) respons valid OpenFDA mengembalikan InfoObat dan URL memuat openfda.generic_name', async () => {
    const fetchMock = stubFetch(async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              openfda: {
                generic_name: ['AMOXICILLIN'],
                brand_name: ['AMOXIL'],
              },
              warnings: ['Serious and occasionally fatal hypersensitivity reactions have been reported.'],
              contraindications: ['History of serious hypersensitivity reaction to penicillins.'],
              effective_time: '20250115',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const hasil = await ambilInfoObat('amoxicillin');

    expect(hasil).toEqual({
      namaGenerik: 'AMOXICILLIN',
      namaMerek: 'AMOXIL',
      peringatan: 'Serious and occasionally fatal hypersensitivity reactions have been reported.',
      kontraindikasi: 'History of serious hypersensitivity reaction to penicillins.',
      diperbaruiPada: '20250115',
      sumber: 'OpenFDA',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const dipanggilDengan = String(fetchMock.mock.calls[0]?.[0] ?? '');
    expect(dipanggilDengan).toContain('openfda.generic_name');
  });

  it('(b) status 503 dari layanan OpenFDA mengembalikan null', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubFetch(async () => new Response('Service Unavailable', { status: 503 }));

    const hasil = await ambilInfoObat('amoxicillin');

    expect(hasil).toBeNull();
  });

  it('(c) format respons berubah ({ unexpected: true }) mengembalikan null', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubFetch(async () =>
      new Response(JSON.stringify({ unexpected: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const hasil = await ambilInfoObat('amoxicillin');

    expect(hasil).toBeNull();
  });

  it('(d) fetch melempar DOMException TimeoutError mengembalikan null', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubFetch(async () => {
      throw new DOMException('habis', 'TimeoutError');
    });

    const hasil = await ambilInfoObat('amoxicillin');

    expect(hasil).toBeNull();
  });
});
