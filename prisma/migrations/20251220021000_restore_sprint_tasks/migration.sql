UPDATE "Task"
SET "sprintId" = (
    SELECT "Sprint"."id"
    FROM "Sprint"
    INNER JOIN "Feature" ON "Feature"."id" = "Task"."featureId"
    INNER JOIN "Epic" ON "Epic"."id" = "Feature"."epicId"
    WHERE "Sprint"."productId" = "Epic"."productId"
      AND "Sprint"."isActive" = 1
    LIMIT 1
)
WHERE "Task"."sprintId" IS NULL
  AND "Task"."assignedToSprintAt" IS NOT NULL;
