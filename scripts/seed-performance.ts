// Final Project evaluation (Q-02): a fixed amount of synthetic data for the
// signed-in performance measurement. Test database only; run `npm run db:uji` first.
import { randomBytes, randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { AKUN_UJI } from "../tests/support/data-e2e";
import { muatEnvUji } from "../tests/support/env-uji";

const OWNERS = 20; // pengguna1 plus 19 other members
const MEETINGS_PER_OWNER = 500;
const SEGMENTS_PER_MEETING = 3;

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: muatEnvUji() }), // guarded: *_test
  log: [],
  errorFormat: "minimal",
});
try {
  const member = await db.user.findUniqueOrThrow({
    where: { email: AKUN_UJI.pengguna1.email },
    select: { id: true },
  });
  const others = Array.from({ length: OWNERS - 1 }, (_, i) => ({
    id: randomUUID(),
    name: `Synthetic load ${i + 1}`,
    email: `beban${i + 1}@uji.local`,
  }));
  await db.user.createMany({ data: others });
  const owners = [member.id, ...others.map((user) => user.id)];

  // Owners take turns, as in a shared table that grows over time.
  const start = Date.UTC(2026, 0, 1);
  const meetings = Array.from(
    { length: OWNERS * MEETINGS_PER_OWNER },
    (_, i) => ({
      id: 10_000 + i, // above the fixed E2E meeting ids
      ownerId: owners[i % OWNERS],
      sessionCode: `BEBAN-${i}`,
      title: `Synthetic planning meeting ${i}`,
      createdAt: new Date(start + i * 60_000),
    }),
  );
  const rows = await db.meetingSession.createManyAndReturn({
    data: meetings,
    select: { id: true },
  });
  // Random bytes instead of real ciphertext: the list never opens the text.
  const segments = rows.flatMap(({ id }) =>
    Array.from({ length: SEGMENTS_PER_MEETING }, (_, s) => ({
      sessionId: id,
      sequence: s + 1,
      contentCiphertext: randomBytes(300),
      iv: randomBytes(12),
    })),
  );
  for (let i = 0; i < segments.length; i += 5_000)
    await db.transcriptSegment.createMany({
      data: segments.slice(i, i + 5_000),
    });
  await db.$executeRaw`ANALYZE "MeetingSession", "TranscriptSegment"`;
  console.log(
    `Performance data ready: ${OWNERS} owners, ${rows.length} meetings, ${segments.length} segments.`,
  );
} finally {
  await db.$disconnect();
}
