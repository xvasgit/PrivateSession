import type { PublicTemplate } from "@/lib/templates/catalog";

export function TemplateList({ items }: { items: PublicTemplate[] }) {
  if (items.length === 0) {
    return (
      <p role="status" className="text-sm text-slate-600">
        No agenda templates are available yet.
      </p>
    );
  }
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((template) => (
        <li
          key={template.id}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <p className="text-xs font-bold uppercase tracking-widest text-teal-800">
            {template.category} · {template.durationMinutes} min
          </p>
          <h2 className="mt-2 text-lg font-semibold text-slate-950">
            {template.title}
          </h2>
          <p className="mt-2 text-sm text-slate-600">{template.description}</p>
          <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-slate-800">
            {template.agendaItems.map((item, index) => (
              <li key={`${template.id}-${index}`}>{item}</li>
            ))}
          </ol>
        </li>
      ))}
    </ul>
  );
}
