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
    const post = await (prisma as typeof prisma & { post: { create: (args: any) => Promise<any> } }).post.create({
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
      },
    });

    return res.status(201).json({ post });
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

export default router;
