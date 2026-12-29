-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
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
    "preferredLanguage" TEXT NOT NULL DEFAULT 'zh',
    "uiPrefs" TEXT NOT NULL DEFAULT '{}'
);
INSERT INTO "new_User" ("account", "createdAt", "dailyMinutes", "email", "id", "nickname", "passwordHash", "preferredLanguage", "reviewCheatsheetMask", "reviewCompareMask", "reviewMindmapRecall", "reviewPodcastPause", "reviewPreset", "reviewTypes") SELECT "account", "createdAt", "dailyMinutes", "email", "id", "nickname", "passwordHash", "preferredLanguage", "reviewCheatsheetMask", "reviewCompareMask", "reviewMindmapRecall", "reviewPodcastPause", "reviewPreset", "reviewTypes" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_account_key" ON "User"("account");
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
