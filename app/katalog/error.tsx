"use client"; // Error boundaries must be Client Components.

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function CatalogueError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("catalogue error", error.digest);
  }, [error]);

  return (
    <div
      role="alert"
      className="my-6 max-w-2xl rounded-xl border border-red-200 bg-white p-6"
    >
      <h1 className="text-xl font-bold text-slate-900">
        Agenda templates could not be loaded
      </h1>
      <p className="mt-2 text-sm text-slate-700">
        Check your connection or the local database, then try again.
      </p>
      <p className="mt-2 text-sm text-slate-600">
        Reference code: {error.digest ?? "unavailable"}
      </p>
      <Button type="button" className="mt-4" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
