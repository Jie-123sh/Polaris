-- AlterTable
ALTER TABLE "User" ADD COLUMN "account" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_account_key" ON "User"("account");
