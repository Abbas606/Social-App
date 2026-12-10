// The src/routes folder contains Express endpoint handlers for the API's resource groups.
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import multer from "multer";
import { RequestHandler, Router } from "express";
import { z } from "zod";
import { apiError } from "../lib/api-error";
import { validationDetails } from "../lib/input-validation";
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
      res
        .status(413)
        .json(
          apiError("Post images must be 5 MB or smaller.", [
            { field: "image", message: "Image must be 5 MB or smaller." },
          ]),
        );
      return;
    }

    const field =
      error instanceof multer.MulterError && error.field
        ? error.field
        : "image";
    res
      .status(400)
      .json(
        apiError("Upload one JPEG, PNG, or WebP image.", [
          { field, message: "Upload one supported image file." },
        ]),
      );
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

const commentQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    cursor: z.string().uuid().optional(),
  })
  .strict();

const createCommentSchema = z
  .object({
    body: z.string().trim().min(1).max(1000),
  })
  .strict();

router.get("/", async (req, res) => {
  const userId = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json(apiError("Unauthorized."));
  }

  const parsed = feedQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json(
      apiError(
        "Feed limit must be between 1 and 50 and cursor must be a post ID.",
        validationDetails(parsed.error, "query"),
      ),
    );
  }

  const { limit, cursor } = parsed.data;
  if (cursor) {
    const cursorPost = await prisma.post.findUnique({
      where: { id: cursor },
      select: { id: true },
    });
    if (!cursorPost) {
      return res.status(404).json(apiError("Cursor post not found."));
    }
  }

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
      _count: { select: { likes: true, comments: true } },
      likes: { where: { userId }, select: { userId: true }, take: 1 },
    },
  });
  const hasMore = rows.length > limit;
  const visibleRows = hasMore ? rows.slice(0, limit) : rows;
  const posts = visibleRows.map(({ _count, likes, ...post }) => ({
    ...post,
    likeCount: _count.likes,
    commentCount: _count.comments,
    likedByCurrentUser: likes.length > 0,
  }));
  const nextCursor = hasMore ? posts[posts.length - 1]?.id ?? null : null;

  return res.status(200).json({ posts, nextCursor });
});

router.post("/", parsePostImageUpload, async (req, res) => {
  const authorId = res.locals.auth?.userId;
  if (!authorId) {
    return res.status(401).json(apiError("Unauthorized."));
  }

  const parsed = createPostSchema(Boolean(req.file)).safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json(
        apiError(
          "A post requires a subject and either text or an image.",
          validationDetails(parsed.error),
        ),
      );
  }

  const author = await prisma.user.findUnique({
    where: { id: authorId },
    select: { id: true },
  });
  if (!author) {
    return res.status(404).json(apiError("User not found."));
  }

  let imageUrl: string | null = null;
  let imagePath: string | undefined;
  if (req.file) {
    const processedImage = await normalizeUploadedImage(req.file);
    if (!processedImage) {
      return res
        .status(400)
        .json(
          apiError("The uploaded file is not a valid supported image.", [
            { field: "image", message: "Upload a valid JPEG, PNG, or WebP image." },
          ]),
        );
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

router.get("/:postId/comments", async (req, res) => {
  const postId = z.string().uuid().safeParse(req.params.postId);
  if (!postId.success) {
    return res
      .status(400)
      .json(apiError("Invalid post ID.", [{ field: "postId", message: "Expected a UUID." }]));
  }

  const parsed = commentQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json(
      apiError(
        "Comment limit must be between 1 and 50 and cursor must be a comment ID.",
        validationDetails(parsed.error, "query"),
      ),
    );
  }

  const post = await prisma.post.findUnique({
    where: { id: postId.data },
    select: { id: true },
  });
  if (!post) {
    return res.status(404).json(apiError("Post not found."));
  }

  const { limit, cursor } = parsed.data;
  const rows = await prisma.postComment.findMany({
    where: { postId: postId.data },
    take: limit + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      body: true,
      createdAt: true,
      user: { select: { username: true, profileImageUrl: true } },
    },
  });
  const hasMore = rows.length > limit;
  const comments = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? comments[comments.length - 1]?.id ?? null : null;

  return res.status(200).json({ comments, nextCursor });
});

router.post("/:postId/comments", async (req, res) => {
  const userId: string | undefined = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json(apiError("Unauthorized."));
  }

  const postId = z.string().uuid().safeParse(req.params.postId);
  if (!postId.success) {
    return res
      .status(400)
      .json(apiError("Invalid post ID.", [{ field: "postId", message: "Expected a UUID." }]));
  }

  const parsed = createCommentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json(
        apiError(
          "Comment text is required and must be at most 1000 characters.",
          validationDetails(parsed.error),
        ),
      );
  }

  const post = await prisma.post.findUnique({
    where: { id: postId.data },
    select: { id: true },
  });
  if (!post) {
    return res.status(404).json(apiError("Post not found."));
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!user) {
    return res.status(404).json(apiError("User not found."));
  }

  const comment = await prisma.postComment.create({
    data: {
      body: parsed.data.body,
      postId: postId.data,
      userId,
    },
    select: {
      id: true,
      body: true,
      createdAt: true,
      user: { select: { username: true, profileImageUrl: true } },
    },
  });
  const commentCount = await prisma.postComment.count({
    where: { postId: postId.data },
  });

  return res.status(201).json({ comment, commentCount });
});

router.put("/:postId/like", async (req, res) => {
  const userId: string | undefined = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json(apiError("Unauthorized."));
  }

  const parsedPostId = z.string().uuid().safeParse(req.params.postId);
  if (!parsedPostId.success) {
    return res
      .status(400)
      .json(apiError("Invalid post ID.", [{ field: "postId", message: "Expected a UUID." }]));
  }
  const postId: string = parsedPostId.data;

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true },
  });
  if (!post) {
    return res.status(404).json(apiError("Post not found."));
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!user) {
    return res.status(404).json(apiError("User not found."));
  }

  await prisma.postLike.upsert({
    where: { userId_postId: { userId, postId } },
    create: { userId, postId },
    update: {},
  });
  const likeCount = await prisma.postLike.count({ where: { postId } });

  return res.status(200).json({
    postId,
    likeCount,
    likedByCurrentUser: true,
  });
});

router.delete("/:postId/like", async (req, res) => {
  const userId: string | undefined = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json(apiError("Unauthorized."));
  }

  const parsedPostId = z.string().uuid().safeParse(req.params.postId);
  if (!parsedPostId.success) {
    return res
      .status(400)
      .json(apiError("Invalid post ID.", [{ field: "postId", message: "Expected a UUID." }]));
  }
  const postId: string = parsedPostId.data;

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true },
  });
  if (!post) {
    return res.status(404).json(apiError("Post not found."));
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!user) {
    return res.status(404).json(apiError("User not found."));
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
