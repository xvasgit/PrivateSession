import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { TemplateList } from "@/components/templates/template-list";
import { PageHeading } from "@/components/ui/page-heading";
import { WeatherCard, WeatherCardFallback } from "@/components/weather-card";
import { listPublicTemplates } from "@/lib/templates/catalog";
import LoadingCatalogue from "./loading";

export const metadata: Metadata = {
  title: "Agenda Templates | PrivateSession",
};

/** The heading is prerendered; the weather and the list arrive on their own. */
export default function TemplateCatalogPage() {
  return (
    <>
      <PageHeading
        eyebrow="Shared catalogue"
        title="Agenda Templates"
        description="Public, synthetic agenda templates for common meetings. They are the same for everyone, unlike your private meeting library."
      />
      <Suspense fallback={<WeatherCardFallback />}>
        <WeatherCard />
      </Suspense>
      <div className="mt-8">
        <Suspense fallback={<LoadingCatalogue />}>
          <Catalogue />
        </Suspense>
      </div>
    </>
  );
}

async function Catalogue() {
  // Read at request time, so builds never need the database; the shared
  // catalogue itself is still served from the cache.
  await connection();
  const { items, fetchedAt } = await listPublicTemplates();
  const time = new Date(fetchedAt).toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
  });
  return (
    <>
      <TemplateList items={items} />
      <p className="mt-6 text-sm text-slate-600">Data fetched at {time} WIB</p>
    </>
  );
}
