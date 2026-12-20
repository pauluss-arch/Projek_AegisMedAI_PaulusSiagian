import 'server-only';

export function catatKejadian(
  kejadian: string,
  detail: Record<string, unknown>,
): void {
  console.warn(
    JSON.stringify({
      waktu: new Date().toISOString(),
      kejadian,
      ...detail,
    }),
  );
}
