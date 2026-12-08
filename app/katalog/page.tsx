import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { TemplateList } from "@/components/templates/template-list";
import { PageHeading } from "@/components/ui/page-heading";
import { WeatherCard, WeatherCardFallback } from "@/components/weather-card";
import { listPublicTemplates } from "@/lib/templates/catalog";

export const metadata: Metadata = {
  title: "Agenda Templates | PrivateSession",
};

export default async function TemplateCatalogPage() {
  // Read at request time (inside loading.tsx's Suspense) so builds never need
  // the database; the shared catalogue itself is still served from the cache.
  await connection();
  const { items, fetchedAt } = await listPublicTemplates();
  const time = new Date(fetchedAt).toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
  });

  return (
    <>
      <PageHeading
        eyebrow="Shared catalogue"
        title="Agenda Templates"
        description="Public, synthetic agenda templates for common meetings. They are the same for everyone, unlike your private meeting library."
      />
      <p className="text-sm text-slate-600">Data fetched at {time} WIB</p>
      <div className="mt-4">
        <Suspense fallback={<WeatherCardFallback />}>
          <WeatherCard />
        </Suspense>
      </div>
      <div className="mt-8">
        <TemplateList items={items} />
      </div>
    </>
  );
}
