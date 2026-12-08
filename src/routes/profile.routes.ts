import { Router } from "express";
import { prisma } from "../lib/prisma";

const router = Router();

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

export default router;
