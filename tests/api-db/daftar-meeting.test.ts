import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { listMeetings, MEETINGS_PER_PAGE } from "../../lib/meetings/list";
import { getPrisma } from "../../lib/prisma";
import { createIdentity, resetDatabase } from "./helpers";

const TOTAL = MEETINGS_PER_PAGE + 3;
let owner = { id: "" };
let other = { id: "" };

async function addMeetings(ownerId: string, prefix: string, amount: number) {
  return getPrisma().meetingSession.createManyAndReturn({
    data: Array.from({ length: amount }, (_, i) => ({
      ownerId,
      sessionCode: `${prefix}-${i}`,
      title: `Synthetic ${prefix} ${i}`,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
    })),
  });
}
const segment = (sessionId: number, sequence: number) => ({
  sessionId,
  sequence,
  contentCiphertext: new Uint8Array(32),
  iv: new Uint8Array(12),
});

beforeEach(async () => {
  await resetDatabase();
  owner = (await createIdentity("MEMBER")).user;
  other = (await createIdentity("ADMIN")).user;
});

describe("listMeetings", () => {
  it("returns the newest meetings first, one page at a time", async () => {
    await addMeetings(owner.id, "OWN", TOTAL);
    const first = await listMeetings(getPrisma(), owner, 1);
    const second = await listMeetings(getPrisma(), owner, 2);

    expect(first.total).toBe(TOTAL);
    expect(first.meetings).toHaveLength(MEETINGS_PER_PAGE);
    expect(
      [...first.meetings, ...second.meetings].map((m) => m.sessionCode),
    ).toEqual(Array.from({ length: TOTAL }, (_, i) => `OWN-${TOTAL - 1 - i}`));
  });

  it("never lists or counts another user's meetings, even for an ADMIN", async () => {
    const [mine] = await addMeetings(owner.id, "OWN", 1);
    const [foreign] = await addMeetings(other.id, "FOREIGN", 1);
    await getPrisma().transcriptSegment.createMany({
      data: [segment(mine.id, 1), segment(mine.id, 2), segment(foreign.id, 1)],
    });

    expect(await listMeetings(getPrisma(), owner, 1)).toMatchObject({
      total: 1,
      meetings: [{ id: mine.id, segmentCount: 2 }],
    });
    expect(await listMeetings(getPrisma(), other, 1)).toMatchObject({
      total: 1,
      meetings: [{ id: foreign.id, segmentCount: 1 }],
    });
  });

  it("answers a page past the end with an empty list and the real total", async () => {
    await addMeetings(owner.id, "OWN", 2);
    expect(await listMeetings(getPrisma(), owner, 9)).toEqual({
      total: 2,
      meetings: [],
    });
  });

  it("counts zero segments for an empty meeting", async () => {
    await addMeetings(owner.id, "OWN", 1);
    const { meetings } = await listMeetings(getPrisma(), owner, 1);
    expect(meetings[0].segmentCount).toBe(0);
  });
});
