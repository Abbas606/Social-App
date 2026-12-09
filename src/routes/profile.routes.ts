import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Prisma } from "@prisma/client";
import multer from "multer";
import { RequestHandler, Router } from "express";
import sharp from "sharp";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import {
  getStoredProfileImagePath,
  profileImageDirectory,
  profileImageUrlPrefix,
} from "../lib/profile-image-storage";

const router = Router();
const maxProfileImageSize = 5 * 1024 * 1024;
const allowedImageTypes = new Map([
  ["image/jpeg", "jpeg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);
const profileImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxProfileImageSize, files: 1 },
  fileFilter: (_req, file, callback) => {
    callback(null, allowedImageTypes.has(file.mimetype));
  },
});

const parseProfileImageUpload: RequestHandler = (req, res, next) => {
  profileImageUpload.single("image")(req, res, (error) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ error: "Profile images must be 5 MB or smaller." });
      return;
    }

    res.status(400).json({ error: "Upload a JPEG, PNG, or WebP image." });
  });
};

const profileImageUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .url()
  .refine((value) => {
    const protocol = new URL(value).protocol;
    return protocol === "https:" || protocol === "http:";
  }, "Profile image URL must use HTTP or HTTPS.")
  .nullable();

const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .toLowerCase()
      .min(3)
      .max(100)
      .regex(/^[a-z0-9_]+$/, "Use only letters, numbers, and underscores.")
      .optional(),
    bio: z.string().trim().max(300).nullable().optional(),
    profileImageUrl: profileImageUrlSchema.optional(),
  })
  .strict()
  .refine((profile) => Object.keys(profile).length > 0, {
    message: "Provide at least one profile field to update.",
  });

const requireOwnProfile: RequestHandler = (req, res, next) => {
  const authenticatedUserId = res.locals.auth?.userId;
  if (!authenticatedUserId) {
    res.status(401).json({ error: "Unauthorized." });
    return;
  }

  if (req.params.userId !== authenticatedUserId) {
    res.status(403).json({ error: "You can only edit your own profile." });
    return;
  }

  next();
};

router.get("/me", async (_req, res) => {
  const userId = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      username: true,
      email: true,
      bio: true,
      profileImageUrl: true,
    },
  });

  if (!user) {
    return res.status(404).json({ error: "Profile not found." });
  }

  return res.status(200).json({
    profile: {
      name: user.username,
      email: user.email,
      bio: user.bio,
      profileImageUrl: user.profileImageUrl,
    },
  });
});

const updateProfile: RequestHandler = async (req, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid profile details.",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const userId = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  const { name, bio, profileImageUrl } = parsed.data;
  try {
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(name !== undefined && { username: name }),
        ...(bio !== undefined && { bio }),
        ...(profileImageUrl !== undefined && { profileImageUrl }),
      },
      select: {
        username: true,
        email: true,
        bio: true,
        profileImageUrl: true,
      },
    });

    return res.status(200).json({
      profile: {
        name: user.username,
        email: user.email,
        bio: user.bio,
        profileImageUrl: user.profileImageUrl,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res.status(409).json({ error: "That name is already in use." });
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return res.status(404).json({ error: "Profile not found." });
    }

    throw error;
  }
};

router.patch("/me", updateProfile);
router.patch("/:userId", requireOwnProfile, updateProfile);

const uploadProfileImage: RequestHandler = async (req, res) => {
  const userId = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized." });
  }

  if (!req.file) {
    return res.status(400).json({ error: "Choose a JPEG, PNG, or WebP image." });
  }

  const expectedFormat = allowedImageTypes.get(req.file.mimetype);
  if (!expectedFormat) {
    return res.status(400).json({ error: "The uploaded file is not a valid supported image." });
  }

  let processedImage: Buffer;
  try {
    const image = sharp(req.file.buffer, {
      failOn: "warning",
      limitInputPixels: 20_000_000,
    });
    const metadata = await image.metadata();
    if (metadata.format !== expectedFormat) {
      return res.status(400).json({ error: "The uploaded file is not a valid supported image." });
    }

    processedImage = await image
      .rotate()
      .resize({
        width: 1024,
        height: 1024,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    return res.status(400).json({ error: "The uploaded file is not a valid supported image." });
  }

  const existingUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { profileImageUrl: true },
  });
  if (!existingUser) {
    return res.status(404).json({ error: "Profile not found." });
  }

  const filename = `${randomUUID()}.webp`;
  const filePath = path.join(profileImageDirectory, filename);
  const imageUrl = `${profileImageUrlPrefix}/${filename}`;

  await mkdir(profileImageDirectory, { recursive: true });
  await writeFile(filePath, processedImage, { flag: "wx" });

  let user;
  try {
    user = await prisma.user.update({
      where: { id: userId },
      data: { profileImageUrl: imageUrl },
      select: {
        username: true,
        email: true,
        bio: true,
        profileImageUrl: true,
      },
    });
  } catch (error) {
    try {
      await unlink(filePath);
    } catch (cleanupError) {
      if (
        typeof cleanupError !== "object" ||
        cleanupError === null ||
        !("code" in cleanupError) ||
        cleanupError.code !== "ENOENT"
      ) {
        console.error("Could not remove an incomplete profile image upload.");
      }
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return res.status(404).json({ error: "Profile not found." });
    }

    throw error;
  }

  const oldImagePath = getStoredProfileImagePath(existingUser.profileImageUrl);
  if (oldImagePath) {
    try {
      await unlink(oldImagePath);
    } catch (error) {
      if (
        typeof error !== "object" ||
        error === null ||
        !("code" in error) ||
        error.code !== "ENOENT"
      ) {
        console.error("Could not remove the replaced profile image.");
      }
    }
  }

  return res.status(200).json({
    profile: {
      name: user.username,
      email: user.email,
      bio: user.bio,
      profileImageUrl: user.profileImageUrl,
    },
  });
};

router.post("/me/image", parseProfileImageUpload, uploadProfileImage);
router.post(
  "/:userId/image",
  requireOwnProfile,
  parseProfileImageUpload,
  uploadProfileImage,
);

export default router;
