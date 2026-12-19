-- AlterTable
CREATE TABLE "new_Sprint" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT NOT NULL DEFAULT '',
    "startDate" DATETIME NOT NULL,
    "endDate" DATETIME NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Sprint_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "new_Sprint" ("id", "productId", "name", "goal", "startDate", "endDate", "isActive", "createdAt", "updatedAt")
SELECT
    "Sprint"."id",
    COALESCE(
        (
            SELECT "Epic"."productId"
            FROM "Task"
            JOIN "Feature" ON "Feature"."id" = "Task"."featureId"
            JOIN "Epic" ON "Epic"."id" = "Feature"."epicId"
            WHERE "Task"."sprintId" = "Sprint"."id"
            LIMIT 1
        ),
        (SELECT "id" FROM "Product" ORDER BY "createdAt" ASC LIMIT 1)
    ),
    "Sprint"."name",
    "Sprint"."goal",
    "Sprint"."startDate",
    "Sprint"."endDate",
    "Sprint"."isActive",
    "Sprint"."createdAt",
    "Sprint"."updatedAt"
FROM "Sprint";

DROP TABLE "Sprint";
ALTER TABLE "new_Sprint" RENAME TO "Sprint";
CREATE INDEX "Sprint_productId_idx" ON "Sprint"("productId");
