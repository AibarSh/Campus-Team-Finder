BEGIN;

-- Keep the first accepted role and preserve subsequent decisions in the history.
WITH ranked AS (
  SELECT "id", "teamOpenRoleId", "userId",
    ROW_NUMBER() OVER (PARTITION BY "teamId", "userId" ORDER BY "updatedAt", "createdAt", "id") AS position
  FROM "Application"
  WHERE "status" = 'ACCEPTED'
), superseded AS (
  UPDATE "Application" a
  SET "status" = 'SUPERSEDED'
  FROM ranked r
  WHERE a."id" = r."id" AND r.position > 1
  RETURNING a."teamOpenRoleId", a."userId"
), released AS (
  SELECT s."teamOpenRoleId", COUNT(DISTINCT s."userId")::integer AS seats
  FROM superseded s
  WHERE NOT EXISTS (
    SELECT 1 FROM ranked r
    WHERE r."teamOpenRoleId" = s."teamOpenRoleId" AND r."userId" = s."userId" AND r.position = 1
  )
  GROUP BY s."teamOpenRoleId"
)
UPDATE "TeamOpenRole" r
SET "slotsFilled" = GREATEST(0, r."slotsFilled" - released.seats)
FROM released
WHERE r."id" = released."teamOpenRoleId";

UPDATE "Application" a
SET "status" = 'SUPERSEDED'
WHERE a."status" IN ('SENT', 'VIEWED') AND EXISTS (
  SELECT 1 FROM "Application" member
  WHERE member."teamId" = a."teamId" AND member."userId" = a."userId" AND member."status" = 'ACCEPTED'
);

DROP INDEX "Application_teamOpenRoleId_userId_direction_key";
CREATE INDEX "Application_teamId_userId_idx" ON "Application"("teamId", "userId");
CREATE INDEX "Application_teamOpenRoleId_idx" ON "Application"("teamOpenRoleId");
CREATE UNIQUE INDEX "Application_one_membership_per_team"
  ON "Application"("teamId", "userId") WHERE "status" = 'ACCEPTED';

COMMIT;
