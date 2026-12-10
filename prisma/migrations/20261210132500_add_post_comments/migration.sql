-- The prisma/migrations folder stores ordered SQL changes that build the database schema.
CREATE TABLE "PostComment" (
    "id" UUID NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "userId" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PostComment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PostComment_postId_createdAt_id_idx"
    ON "PostComment"("postId", "createdAt", "id");

ALTER TABLE "PostComment" ADD CONSTRAINT "PostComment_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PostComment" ADD CONSTRAINT "PostComment_postId_fkey"
    FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
