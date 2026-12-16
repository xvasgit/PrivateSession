import { LEGACY_USER_ID } from "../lib/auth/accounts";
import "../scripts/load-lab-env";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { localDatabaseUrl } from "../lib/database/lab-config";
import { importTranscriptKey } from "../lib/crypto/transcript-encryption";
import { newWrappedDek, parseKekRing } from "../lib/crypto/envelope";
import { cipherForMeeting } from "../lib/crypto/meeting-cipher";
import { seedAgendaTemplates, seedMeetings } from "./data-awal";

async function main() {
  // Kripto Tugas 3: new meetings get their own DEK (KEK -> DEK) when DATA_KEKS is set.
  const material = {
    ring: process.env.DATA_KEKS
      ? await parseKekRing(process.env.DATA_KEKS, process.env.DATA_KEK_ACTIVE)
      : undefined,
    legacyKey: process.env.DATA_ENCRYPTION_KEY
      ? await importTranscriptKey(process.env.DATA_ENCRYPTION_KEY)
      : undefined,
  };
  // Standalone CLI: never import the Next.js server-only client or session modules.
  const prisma = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: localDatabaseUrl(process.env.DATABASE_URL),
      connectionTimeoutMillis: 5000,
    }),
    log: [],
    errorFormat: "minimal",
  });
  try {
    const verified = await prisma.$transaction(async (tx) => {
      let count = 0;
      for (const fixture of seedMeetings) {
        const session = await tx.meetingSession.upsert({
          where: {
            ownerId_sessionCode: {
              ownerId: LEGACY_USER_ID,
              sessionCode: fixture.sessionCode,
            },
          },
          update: {},
          create: {
            ownerId: LEGACY_USER_ID,
            sessionCode: fixture.sessionCode,
            title: fixture.title,
          },
        });
        // A brand-new fixture meeting (no key, no segments) gets a DEK now.
        let meeting = session;
        if (
          material.ring &&
          session.dekKekId === null &&
          (await tx.transcriptSegment.count({
            where: { sessionId: session.id },
          })) === 0
        )
          meeting = await tx.meetingSession.update({
            where: { id: session.id },
            data: await newWrappedDek(material.ring, session.id),
          });
        const cipher = await cipherForMeeting(meeting, material);
        for (const segment of fixture.segments) {
          const identity = {
            sessionId: session.id,
            sequence: segment.sequence,
          };
          const encrypted = await cipher.sealTranscript(
            segment.content,
            identity,
          );
          const stored = await tx.transcriptSegment.upsert({
            where: { sessionId_sequence: identity },
            update: {},
            create: { ...identity, ...encrypted },
          });
          // Existing rows are not overwritten; a changed/wrong key fails closed.
          await cipher.openTranscript(stored, identity);
          count++;
        }
      }
      return count;
    });
    // Public agenda templates: create missing titles only; edits are preserved.
    for (const template of seedAgendaTemplates) {
      await prisma.agendaTemplate.upsert({
        where: { title: template.title },
        update: {},
        create: { ...template, agendaItems: [...template.agendaItems] },
      });
    }
    console.log(
      `Seed complete: ${seedMeetings.length} synthetic sessions, ${verified} authenticated segments, ${seedAgendaTemplates.length} agenda templates. Existing rows preserved.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(() => {
  console.error(
    "Lab seed failed. Check the local database, migration, and encryption-key configuration. No secrets or row contents are logged.",
  );
  process.exitCode = 1;
});
