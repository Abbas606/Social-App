import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";

const router = Router();

const createPostSchema = z
  .object({
    subject: z.string().trim().min(1).max(150),
    body: z.string().trim().min(1).max(2000),
  })
  .strict();

router.post("/", async (req, res) => {
  const parsed = createPostSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Post subject is required (maximum 150 characters) and body must be between 1 and 2000 characters.",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const authorId = res.locals.auth?.userId;
  if (!authorId) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const post = await prisma.post.create({
    data: {
      subject: parsed.data.subject,
      body: parsed.data.body,
      authorId,
    },
    select: {
      id: true,
      subject: true,
      body: true,
      createdAt: true,
    },
  });

  return res.status(201).json({ post });
});

export default router;
