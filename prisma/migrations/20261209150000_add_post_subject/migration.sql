-- The prisma/migrations folder stores ordered SQL changes that build the database schema.
ALTER TABLE "Post" RENAME COLUMN "content" TO "body";

ALTER TABLE "Post" ADD COLUMN "subject" VARCHAR(150);

UPDATE "Post"
SET "subject" = CASE
    WHEN length(btrim("body")) > 0 THEN left(btrim("body"), 150)
    ELSE 'Untitled'
END;

ALTER TABLE "Post" ALTER COLUMN "subject" SET NOT NULL;
