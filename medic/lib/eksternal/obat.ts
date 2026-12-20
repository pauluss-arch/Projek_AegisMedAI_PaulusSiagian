import 'server-only';

import { z } from 'zod';

const openFdaResponseSchema = z.object({
  results: z
    .array(
      z.object({
        openfda: z
          .object({
            generic_name: z.array(z.string()).optional(),
            brand_name: z.array(z.string()).optional(),
          })
          .optional(),
        boxed_warning: z.array(z.string()).optional(),
        warnings: z.array(z.string()).optional(),
        warnings_and_cautions: z.array(z.string()).optional(),
        contraindications: z.array(z.string()).optional(),
        effective_time: z.string().optional(),
      }),
    )
    .min(1),
});

export type InfoObat = {
  namaGenerik: string;
  namaMerek: string | null;
  peringatan: string;
  kontraindikasi: string | null;
  diperbaruiPada: string | null;
  sumber: 'OpenFDA';
};

function ringkasTeks(teks: string | undefined, batas = 260): string | null {
  if (!teks) return null;
  const bersih = teks.replace(/\s+/g, ' ').trim();
  if (!bersih) return null;
  return bersih.length > batas ? `${bersih.slice(0, batas - 1)}…` : bersih;
}

export async function ambilInfoObat(
  namaObat = 'amoxicillin',
): Promise<InfoObat | null> {
  try {
    const namaBersih = namaObat.trim();
    if (!namaBersih) return null;

    const url = new URL(
      process.env.OPENFDA_API_URL ?? 'https://api.fda.gov/drug/label.json',
    );
    url.searchParams.set('search', `openfda.generic_name:"${namaBersih}"`);
    url.searchParams.set('limit', '1');
    if (process.env.OPENFDA_API_KEY) {
      url.searchParams.set('api_key', process.env.OPENFDA_API_KEY);
    }

    const response = await fetch(url, {
      signal: AbortSignal.timeout(4000),
      cache: 'no-store',
    });

    if (!response.ok) {
      console.error('openfda: status', response.status);
      return null;
    }

    const parsed = openFdaResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      console.error('openfda: format respons berubah');
      return null;
    }

    const item = parsed.data.results[0];
    const peringatanRaw =
      item.boxed_warning?.[0] ??
      item.warnings_and_cautions?.[0] ??
      item.warnings?.[0];

    const peringatan =
      ringkasTeks(peringatanRaw) ??
      'Tidak ada ringkasan peringatan khusus pada label OpenFDA.';

    return {
      namaGenerik: item.openfda?.generic_name?.[0] ?? namaBersih,
      namaMerek: item.openfda?.brand_name?.[0] ?? null,
      peringatan,
      kontraindikasi: ringkasTeks(item.contraindications?.[0], 220),
      diperbaruiPada: item.effective_time ?? null,
      sumber: 'OpenFDA',
    };
  } catch (error) {
    const namaGalat = error instanceof Error ? error.name : 'UnknownError';
    console.error('openfda: gagal', namaGalat);
    return null;
  }
}
