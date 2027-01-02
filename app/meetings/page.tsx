import Link from "next/link";
import { Suspense } from "react";
import { sesiWajib } from "@/lib/dal";
import { getPrisma } from "@/lib/prisma";
import {
  libraryPage,
  listMeetings,
  MEETINGS_PER_PAGE,
} from "@/lib/meetings/list";
import {
  LocalAccessNotice,
  DatabaseUnavailable,
} from "@/components/meetings/local-notice";
import {
  MeetingList,
  MeetingListFallback,
} from "@/components/meetings/meeting-list";
import { PageHeading } from "@/components/ui/page-heading";

type Props = { searchParams: Promise<{ page?: string | string[] }> };

/** The heading is the same for everyone and is prerendered; the list is not. */
export default function MeetingsPage({ searchParams }: Props) {
  return (
    <>
      <LocalAccessNotice />
      <PageHeading
        eyebrow="Your meeting library"
        title="Meetings"
        description="Keep transcripts and manually entered reviews together, ready to revisit."
      />
      <Link
        href="/meetings/new/"
        className="my-6 inline-block font-semibold text-teal-800 underline"
      >
        New meeting
      </Link>
      <Suspense fallback={<MeetingListFallback />}>
        <OwnMeetings searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function OwnMeetings({ searchParams }: Props) {
  const p = await sesiWajib();
  const page = libraryPage.parse((await searchParams).page);
  const result = await (async () => {
    try {
      return await listMeetings(getPrisma(), p, page);
    } catch {
      return null;
    }
  })();
  return result ? (
    <MeetingList {...result} page={page} perPage={MEETINGS_PER_PAGE} />
  ) : (
    <DatabaseUnavailable />
  );
}
