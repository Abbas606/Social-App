-- The prisma/migrations folder stores ordered SQL changes that build the database schema.
ALTER TABLE "Post" ALTER COLUMN "body" DROP NOT NULL;

ALTER TABLE "Post" ADD COLUMN "imageUrl" TEXT;
