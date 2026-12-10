-- The prisma/migrations folder stores ordered SQL changes that build the database schema.
CREATE INDEX "Post_createdAt_id_idx" ON "Post"("createdAt", "id");
