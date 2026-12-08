import "server-only";
import { z } from "zod";

// Name and path follow Modul 9 PAW so the practicum evidence matches the rubric.
const weatherSchema = z.object({
  current: z.object({ time: z.string(), temperature_2m: z.number() }),
});

export type Cuaca = { suhuC: number; waktu: string };

const DEFAULT_URL = "https://api.open-meteo.com/v1/forecast";

/**
 * Reads the current temperature near the Universitas Pertamina campus from
 * Open-Meteo. Only fixed, rounded campus coordinates are sent: never user,
 * meeting, or transcript data. Every failure is logged and returns null.
 */
export async function ambilCuaca(
  lat = -6.23,
  lon = 106.78,
): Promise<Cuaca | null> {
  try {
    const url = new URL(process.env.CUACA_API_URL || DEFAULT_URL);
    url.searchParams.set("latitude", String(lat));
    url.searchParams.set("longitude", String(lon));
    url.searchParams.set("current", "temperature_2m");
    url.searchParams.set("timezone", "Asia/Jakarta");

    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) {
      console.error("cuaca: status", res.status);
      return null;
    }
    const parsed = weatherSchema.safeParse(await res.json());
    if (!parsed.success) {
      console.error("cuaca: format respons berubah");
      return null;
    }
    const { temperature_2m, time } = parsed.data.current;
    return { suhuC: temperature_2m, waktu: time };
  } catch (error) {
    // TimeoutError (over 3 seconds), TypeError (network/DNS), or invalid JSON/URL.
    console.error("cuaca: gagal", (error as Error).name);
    return null;
  }
}
