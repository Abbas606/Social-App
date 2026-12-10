// The src/routes folder contains Express endpoint handlers for the API's resource groups.
import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { Response, Router } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { config } from "../config";
import { apiError } from "../lib/api-error";
import { validationDetails } from "../lib/input-validation";
import { prisma } from "../lib/prisma";

const router = Router();

const emailSchema = z.string().trim().toLowerCase().email().max(254);
const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters long.")
  .max(72)
  .refine((password) => Buffer.byteLength(password, "utf8") <= 72, {
    message: "Password must not exceed 72 bytes.",
  });

const signUpSchema = z
  .object({
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3)
      .max(100)
      .regex(/^[a-z0-9_]+$/, "Use only letters, numbers, and underscores."),
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

const signInSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

const accessTokenCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

function createAccessToken(userId: string): string {
  return jwt.sign({}, config.jwtSecret, {
    subject: userId,
    expiresIn: config.jwtExpiresInSeconds,
  });
}

function setAccessTokenCookie(res: Response, token: string): void {
  res.cookie("accessToken", token, {
    ...accessTokenCookieOptions,
    maxAge: config.jwtExpiresInSeconds * 1000,
  });
}

function clearAccessTokenCookie(res: Response): void {
  res.clearCookie("accessToken", accessTokenCookieOptions);
}

router.post("/signup", async (req, res) => {
  const parsed = signUpSchema.safeParse(req.body);

  if (!parsed.success) {
    return res
      .status(400)
      .json(apiError("Invalid signup details.", validationDetails(parsed.error)));
  }

  const { username, email, password } = parsed.data;
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    const user = await prisma.user.create({
      data: { username, email, passwordHash },
      select: { id: true, username: true, email: true, createdAt: true },
    });
    return res.status(201).json({ user, token: createAccessToken(user.id) });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res
        .status(409)
        .json(apiError("That username or email is already registered."));
    }

    throw error;
  }
});

router.post("/signin", async (req, res) => {
  const parsed = signInSchema.safeParse(req.body);

  if (!parsed.success) {
    return res
      .status(400)
      .json(apiError("Invalid sign-in details.", validationDetails(parsed.error)));
  }

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: {
      id: true,
      username: true,
      email: true,
      createdAt: true,
      passwordHash: true,
    },
  });

  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    return res.status(401).json(apiError("Invalid email or password."));
  }

  const { id, username, email, createdAt } = user;
  const token = createAccessToken(id);
  setAccessTokenCookie(res, token);

  return res.status(200).json({
    user: { id, username, email, createdAt },
    token,
  });
});

router.post("/signout", (_req, res) => {
  clearAccessTokenCookie(res);
  return res.status(200).json({ message: "Signed out." });
});

export default router;
