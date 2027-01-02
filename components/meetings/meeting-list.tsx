import Link from "next/link";
import type { listMeetings } from "@/lib/meetings/list";

type Props = Awaited<ReturnType<typeof listMeetings>> & {
  page: number;
  perPage: number;
};

export function MeetingList({ meetings, total, page, perPage }: Props) {
  if (total === 0)
    return (
      <p>
        No meetings yet. Create your first meeting to add a transcript and
        review notes.
      </p>
    );
  if (meetings.length === 0)
    return (
      <p>
        There are no meetings on this page.{" "}
        <Link href="/meetings/" className="text-teal-800 underline">
          Back to the newest meetings
        </Link>
      </p>
    );
  const first = (page - 1) * perPage + 1;
  const last = first + meetings.length - 1;
  const linkStyle =
    "rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50";
  return (
    <>
      <ul className="space-y-4">
        {meetings.map((row) => (
          <li
            key={row.id}
            className="rounded-xl border border-slate-200 bg-white p-5"
          >
            <Link
              href={`/meetings/${row.id}/`}
              className="break-words font-semibold text-teal-800 underline"
            >
              {row.title}
            </Link>
            <p className="break-words">
              {row.sessionCode} · {row.segmentCount} segments ·{" "}
              <time dateTime={row.createdAt.toISOString()}>
                {row.createdAt.toISOString().slice(0, 10)}
              </time>
            </p>
          </li>
        ))}
      </ul>
      {total > perPage && (
        <nav
          aria-label="Meeting pages"
          className="mt-6 flex flex-wrap items-center gap-4 text-sm"
        >
          {page > 1 && (
            <Link
              href={page === 2 ? "/meetings/" : `/meetings/?page=${page - 1}`}
              className={linkStyle}
            >
              Newer meetings
            </Link>
          )}
          {last < total && (
            <Link href={`/meetings/?page=${page + 1}`} className={linkStyle}>
              Older meetings
            </Link>
          )}
          <p>
            Showing {first}–{last} of {total} meetings
          </p>
        </nav>
      )}
    </>
  );
}

/** Same card shape as the list, and tall enough to keep the footer in place. */
export function MeetingListFallback() {
  return (
    <div className="min-h-screen">
      <p role="status" className="sr-only">
        Loading your meetings…
      </p>
      <div aria-hidden="true" className="space-y-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="h-24 rounded-xl bg-slate-200" />
        ))}
      </div>
    </div>
  );
}
