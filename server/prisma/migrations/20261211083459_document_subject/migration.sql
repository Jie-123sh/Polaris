-- AlterTable
ALTER TABLE "Document" ADD COLUMN "subject" TEXT;

-- CreateIndex
CREATE INDEX "Document_userId_subject_idx" ON "Document"("userId", "subject");
