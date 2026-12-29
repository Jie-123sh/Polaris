-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Document" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "deckId" TEXT,
    "kind" TEXT NOT NULL,
    "subject" TEXT,
    "language" TEXT NOT NULL DEFAULT 'zh',
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Document_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Document_deckId_fkey" FOREIGN KEY ("deckId") REFERENCES "Deck" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Document" ("content", "createdAt", "deckId", "id", "kind", "subject", "title", "updatedAt", "userId") SELECT "content", "createdAt", "deckId", "id", "kind", "subject", "title", "updatedAt", "userId" FROM "Document";
DROP TABLE "Document";
ALTER TABLE "new_Document" RENAME TO "Document";
CREATE INDEX "Document_userId_idx" ON "Document"("userId");
CREATE INDEX "Document_userId_subject_idx" ON "Document"("userId", "subject");
CREATE INDEX "Document_deckId_idx" ON "Document"("deckId");
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "account" TEXT,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewPreset" TEXT NOT NULL DEFAULT 'balanced',
    "reviewTypes" TEXT NOT NULL DEFAULT '[]',
    "dailyMinutes" INTEGER NOT NULL DEFAULT 40,
    "reviewMindmapRecall" BOOLEAN NOT NULL DEFAULT true,
    "reviewCompareMask" BOOLEAN NOT NULL DEFAULT true,
    "reviewCheatsheetMask" BOOLEAN NOT NULL DEFAULT true,
    "reviewPodcastPause" BOOLEAN NOT NULL DEFAULT false,
    "preferredLanguage" TEXT NOT NULL DEFAULT 'zh'
);
INSERT INTO "new_User" ("account", "createdAt", "dailyMinutes", "email", "id", "nickname", "passwordHash", "reviewCheatsheetMask", "reviewCompareMask", "reviewMindmapRecall", "reviewPodcastPause", "reviewPreset", "reviewTypes") SELECT "account", "createdAt", "dailyMinutes", "email", "id", "nickname", "passwordHash", "reviewCheatsheetMask", "reviewCompareMask", "reviewMindmapRecall", "reviewPodcastPause", "reviewPreset", "reviewTypes" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_account_key" ON "User"("account");
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
