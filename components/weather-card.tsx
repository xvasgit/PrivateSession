import { connection } from "next/server";
import { ambilCuaca } from "@/lib/eksternal/cuaca";

/** Request-time Server Component; never cached. Failure renders a partial state. */
export async function WeatherCard() {
  await connection();
  const cuaca = await ambilCuaca();
  if (!cuaca) {
    return (
      <p
        role="status"
        className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
      >
        Campus temperature is not available right now. The template catalogue
        remains usable.
      </p>
    );
  }
  return (
    <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-800">
      Temperature near campus: <strong>{cuaca.suhuC} °C</strong> (measured at{" "}
      {cuaca.waktu.slice(11)} WIB, source: Open-Meteo)
    </p>
  );
}

export function WeatherCardFallback() {
  return (
    <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
      Loading campus temperature…
    </p>
  );
}
