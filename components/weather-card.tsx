import { connection } from "next/server";
import { ambilCuaca } from "@/lib/eksternal/cuaca";

// Loading, result and failure share one height, so the page does not move when
// the weather arrives.
const CARD =
  "flex min-h-24 items-center rounded-xl border p-4 text-sm sm:min-h-20 lg:min-h-14";

/** Request-time Server Component; never cached. Failure renders a partial state. */
export async function WeatherCard() {
  await connection();
  const cuaca = await ambilCuaca();
  if (!cuaca) {
    return (
      <p
        role="status"
        className={`${CARD} border-amber-300 bg-amber-50 text-amber-950`}
      >
        Campus temperature is not available right now. The template catalogue
        remains usable.
      </p>
    );
  }
  return (
    <p className={`${CARD} border-slate-200 bg-white text-slate-800`}>
      <span>
        Temperature near campus: <strong>{cuaca.suhuC} °C</strong> (measured at{" "}
        {cuaca.waktu.slice(11)} WIB, source: Open-Meteo)
      </span>
    </p>
  );
}

export function WeatherCardFallback() {
  return (
    <p className={`${CARD} border-slate-200 bg-white text-slate-600`}>
      Loading campus temperature…
    </p>
  );
}
