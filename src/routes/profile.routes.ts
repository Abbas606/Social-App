import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";

const router = Router();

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

router.patch("/me", async (req, res) => {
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
});

export default router;
