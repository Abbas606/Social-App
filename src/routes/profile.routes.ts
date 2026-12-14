// The src/routes folder contains Express endpoint handlers for the API's resource groups.
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Prisma } from "@prisma/client";
import multer from "multer";
import { RequestHandler, Router } from "express";
import { z } from "zod";
import { apiError } from "../lib/api-error";
import { clearAccessTokenCookie } from "../lib/auth-cookie";
import { validationDetails } from "../lib/input-validation";
import { prisma } from "../lib/prisma";
import {
  allowedImageTypes,
  maxImageSize,
  normalizeUploadedImage,
} from "../lib/image-processing";
import {
  getStoredProfileImagePath,
  profileImageDirectory,
  profileImageUrlPrefix,
} from "../lib/profile-image-storage";
import { getStoredPostImagePath } from "../lib/post-image-storage";

const router = Router();
const profileImageUpload = multer({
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

const parseProfileImageUpload: RequestHandler = (req, res, next) => {
  profileImageUpload.single("image")(req, res, (error) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      res
        .status(413)
        .json(
          apiError("Profile images must be 5 MB or smaller.", [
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
        apiError("Upload a JPEG, PNG, or WebP image.", [
          { field, message: "Upload one supported image file." },
        ]),
      );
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

const requireOwnProfile: RequestHandler = async (req, res, next) => {
  const authenticatedUserId = res.locals.auth?.userId;
  if (!authenticatedUserId) {
    res.status(401).json(apiError("Unauthorized."));
    return;
  }

  const parsedUserId = z.string().uuid().safeParse(req.params.userId);
  if (!parsedUserId.success) {
    res
      .status(400)
      .json(apiError("Invalid profile ID.", [{ field: "userId", message: "Expected a UUID." }]));
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: parsedUserId.data },
    select: { id: true },
  });
  if (!user) {
    res.status(404).json(apiError("Profile not found."));
    return;
  }

  if (parsedUserId.data !== authenticatedUserId) {
    res.status(403).json(apiError("You can only edit your own profile."));
    return;
  }

  next();
};

router.get("/me", async (_req, res) => {
  const userId = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json(apiError("Unauthorized."));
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
    return res.status(404).json(apiError("Profile not found."));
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

router.get("/:userId", async (req, res) => {
  const parsedUserId = z.string().uuid().safeParse(req.params.userId);
  if (!parsedUserId.success) {
    return res
      .status(400)
      .json(apiError("Invalid profile ID.", [{ field: "userId", message: "Expected a UUID." }]));
  }

  const user = await prisma.user.findUnique({
    where: { id: parsedUserId.data },
    select: {
      username: true,
      bio: true,
      profileImageUrl: true,
      createdAt: true,
    },
  });
  if (!user) {
    return res.status(404).json(apiError("Profile not found."));
  }

  return res.status(200).json({
    profile: {
      name: user.username,
      bio: user.bio,
      profileImageUrl: user.profileImageUrl,
      createdAt: user.createdAt,
    },
  });
});

router.delete("/me", async (_req, res) => {
  const userId = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json(apiError("Unauthorized."));
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      profileImageUrl: true,
      posts: { select: { imageUrl: true } },
    },
  });
  if (!user) {
    return res.status(404).json(apiError("Profile not found."));
  }

  try {
    await prisma.user.delete({ where: { id: userId } });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return res.status(404).json(apiError("Profile not found."));
    }

    throw error;
  }

  const imagePaths = [
    getStoredProfileImagePath(user.profileImageUrl),
    ...user.posts.map((post) => getStoredPostImagePath(post.imageUrl)),
  ].filter((imagePath): imagePath is string => imagePath !== undefined);
  for (const imagePath of imagePaths) {
    try {
      await unlink(imagePath);
    } catch (error) {
      if (
        typeof error !== "object" ||
        error === null ||
        !("code" in error) ||
        error.code !== "ENOENT"
      ) {
        console.error("Could not remove an image after account deletion.");
      }
    }
  }

  clearAccessTokenCookie(res);
  return res.status(200).json({ message: "Account deleted." });
});

const updateProfile: RequestHandler = async (req, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);

  if (!parsed.success) {
    return res
      .status(400)
      .json(apiError("Invalid profile details.", validationDetails(parsed.error)));
  }

  const userId = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json(apiError("Unauthorized."));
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
      return res.status(409).json(apiError("That name is already in use."));
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return res.status(404).json(apiError("Profile not found."));
    }

    throw error;
  }
};

router.patch("/me", updateProfile);
router.patch("/:userId", requireOwnProfile, updateProfile);

const uploadProfileImage: RequestHandler = async (req, res) => {
  const userId = res.locals.auth?.userId;
  if (!userId) {
    return res.status(401).json(apiError("Unauthorized."));
  }

  if (!req.file) {
    return res
      .status(400)
      .json(apiError("Choose a JPEG, PNG, or WebP image.", [
        { field: "image", message: "An image file is required." },
      ]));
  }

  const processedImage = await normalizeUploadedImage(req.file);
  if (!processedImage) {
    return res
      .status(400)
      .json(apiError("The uploaded file is not a valid supported image.", [
        { field: "image", message: "Upload a valid JPEG, PNG, or WebP image." },
      ]));
  }

  const existingUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { profileImageUrl: true },
  });
  if (!existingUser) {
    return res.status(404).json(apiError("Profile not found."));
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
      return res.status(404).json(apiError("Profile not found."));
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
