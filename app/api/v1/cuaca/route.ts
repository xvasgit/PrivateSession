import { connection } from "next/server";
import { ambilCuaca } from "../../../../lib/eksternal/cuaca";
import { NO_STORE_HEADERS, problem } from "../../../../lib/api/problem";

/** Public current campus temperature; 503 Problem Details when the provider fails. */
export async function GET() {
  // Request time only: never prerender a temperature (or a 503) into the build.
  await connection();
  const cuaca = await ambilCuaca();
  if (!cuaca) {
    return problem(503, "Service Unavailable", {
      detail: "The weather service cannot be reached. Try again shortly.",
      instance: "/api/v1/cuaca/",
    });
  }
  return Response.json(cuaca, { status: 200, headers: NO_STORE_HEADERS });
}
