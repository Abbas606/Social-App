import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import multer from "multer";
import { RequestHandler, Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import {
  allowedImageTypes,
  maxImageSize,
  normalizeUploadedImage,
} from "../lib/image-processing";
import { postImageDirectory, postImageUrlPrefix } from "../lib/post-image-storage";

const router = Router();
const postImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxImageSize, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!allowedImageTypes.has(file.mimetype)) {
      callback(new Error("Unsupported image type."));
      return;
    }

    callback(null, true);
  },
});

const parsePostImageUpload: RequestHandler = (req, res, next) => {
  postImageUpload.single("image")(req, res, (error) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ error: "Post images must be 5 MB or smaller." });
      return;
    }

    res.status(400).json({ error: "Upload one JPEG, PNG, or WebP image." });
  });
};

const createPostSchema = (hasImage: boolean) =>
  z
    .object({
      subject: z.string().trim().min(1).max(150),
      body: z.string().trim().max(5000).optional(),
    })
    .strict()
    .refine((post) => Boolean(post.body) || hasImage, {
      path: ["body"],
      message: "Add text or an image to your post.",
    });

const feedQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    cursor: z.string().uuid().optional(),
  })
  .strict();

router.get("/", async (req, res) => {
  const userId = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const parsed = feedQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Feed limit must be between 1 and 50 and cursor must be a post ID.",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const { limit, cursor } = parsed.data;
  const rows = await prisma.post.findMany({
    take: limit + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      subject: true,
      body: true,
      imageUrl: true,
      createdAt: true,
      author: { select: { username: true } },
      _count: { select: { likes: true } },
      likes: { where: { userId }, select: { userId: true }, take: 1 },
    },
  });
  const hasMore = rows.length > limit;
  const visibleRows = hasMore ? rows.slice(0, limit) : rows;
  const posts = visibleRows.map(({ _count, likes, ...post }) => ({
    ...post,
    likeCount: _count.likes,
    commentCount: 0,
    likedByCurrentUser: likes.length > 0,
  }));
  const nextCursor = hasMore ? posts[posts.length - 1]?.id ?? null : null;

  return res.status(200).json({ posts, nextCursor });
});

router.post("/", parsePostImageUpload, async (req, res) => {
  const authorId = res.locals.auth?.userId;
  if (!authorId) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const parsed = createPostSchema(Boolean(req.file)).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "A post requires a subject and either text or an image.",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  let imageUrl: string | null = null;
  let imagePath: string | undefined;
  if (req.file) {
    const processedImage = await normalizeUploadedImage(req.file);
    if (!processedImage) {
      return res.status(400).json({ error: "The uploaded file is not a valid supported image." });
    }

    const filename = `${randomUUID()}.webp`;
    imagePath = path.join(postImageDirectory, filename);
    imageUrl = `${postImageUrlPrefix}/${filename}`;
    await mkdir(postImageDirectory, { recursive: true });
    await writeFile(imagePath, processedImage, { flag: "wx" });
  }

  try {
    const post = await prisma.post.create({
      data: {
        subject: parsed.data.subject,
        body: parsed.data.body || null,
        imageUrl,
        authorId,
      },
      select: {
        id: true,
        subject: true,
        body: true,
        imageUrl: true,
        createdAt: true,
        author: { select: { username: true } },
      },
    });

    return res.status(201).json({
      post: {
        ...post,
        likeCount: 0,
        commentCount: 0,
        likedByCurrentUser: false,
      },
    });
  } catch (error) {
    if (imagePath) {
      try {
        await unlink(imagePath);
      } catch {
        console.error("Could not remove an incomplete post image upload.");
      }
    }

    throw error;
  }
});

router.put("/:postId/like", async (req, res) => {
  const userId = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const parsedPostId = z.string().uuid().safeParse(req.params.postId);
  if (!parsedPostId.success) {
    return res.status(400).json({ error: "Invalid post ID." });
  }
  const postId = parsedPostId.data;

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true },
  });
  if (!post) {
    return res.status(404).json({ error: "Post not found." });
  }

  await prisma.post.update({
    where: { id: postId },
    data: {
      likes: {
        upsert: {
          where: { userId_postId: { userId, postId } },
          create: { userId },
          update: {},
        },
      },
    },
  });
  const postWithLikeCount = await prisma.post.findUnique({
    where: { id: postId },
    select: { _count: { select: { likes: true } } },
  });

  return res.status(200).json({
    postId,
    likeCount: postWithLikeCount?._count.likes ?? 0,
    likedByCurrentUser: true,
  });
});

router.delete("/:postId/like", async (req, res) => {
  const userId = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const parsedPostId = z.string().uuid().safeParse(req.params.postId);
  if (!parsedPostId.success) {
    return res.status(400).json({ error: "Invalid post ID." });
  }
  const postId = parsedPostId.data;

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true },
  });
  if (!post) {
    return res.status(404).json({ error: "Post not found." });
  }

  await prisma.postLike.deleteMany({ where: { userId, postId } });
  const likeCount = await prisma.postLike.count({ where: { postId } });

  return res.status(200).json({
    postId,
    likeCount,
    likedByCurrentUser: false,
  });
});

export default router;
