-- AlterTable
ALTER TABLE "Task" ADD COLUMN "actorType" TEXT NOT NULL DEFAULT 'HUMAN';
ALTER TABLE "Task" ADD COLUMN "actorName" TEXT NOT NULL DEFAULT 'Human';

-- CreateTable
CREATE TABLE "TaskActivity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT,
    "actorType" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "durationMinutes" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskActivity_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "TaskActivity_taskId_idx" ON "TaskActivity"("taskId");
CREATE INDEX "TaskActivity_createdAt_idx" ON "TaskActivity"("createdAt");

-- Backfill status history from existing lifecycle timestamps.
INSERT INTO "TaskActivity" ("id", "taskId", "kind", "fromStatus", "toStatus", "actorType", "actorName", "createdAt")
SELECT lower(hex(randomblob(16))), "id", 'STATUS', 'TODO', 'IN_PROGRESS', 'HUMAN', 'Human', "startedAt"
FROM "Task"
WHERE "startedAt" IS NOT NULL;

INSERT INTO "TaskActivity" ("id", "taskId", "kind", "fromStatus", "toStatus", "actorType", "actorName", "createdAt")
SELECT lower(hex(randomblob(16))), "id", 'STATUS', 'IN_PROGRESS', 'REVIEW', 'HUMAN', 'Human', "reviewAt"
FROM "Task"
WHERE "reviewAt" IS NOT NULL;

INSERT INTO "TaskActivity" ("id", "taskId", "kind", "fromStatus", "toStatus", "actorType", "actorName", "createdAt")
SELECT lower(hex(randomblob(16))), "id", 'STATUS', CASE WHEN "reviewAt" IS NOT NULL THEN 'REVIEW' ELSE 'IN_PROGRESS' END, 'DONE', 'HUMAN', 'Human', "completedAt"
FROM "Task"
WHERE "completedAt" IS NOT NULL;
