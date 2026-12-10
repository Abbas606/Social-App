-- The prisma/migrations folder stores ordered SQL changes that build the database schema.
ALTER TABLE "Post" ALTER COLUMN "body" TYPE VARCHAR(5000);
