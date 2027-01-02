-- CreateIndex
CREATE INDEX "MeetingSession_ownerId_createdAt_id_idx" ON "MeetingSession"("ownerId", "createdAt" DESC, "id" DESC);
