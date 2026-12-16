-- AlterTable
ALTER TABLE "MeetingSession" ADD COLUMN     "dekIv" BYTEA,
ADD COLUMN     "dekKekId" TEXT,
ADD COLUMN     "dekWrapped" BYTEA,
ADD COLUMN     "reviewSignature" BYTEA,
ADD COLUMN     "reviewSignedAt" TIMESTAMP(3),
ADD COLUMN     "reviewSigningKeyId" TEXT;
