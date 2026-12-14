// The prisma folder contains the Prisma schema, migrations, and repeatable demo data.
const bcrypt = require("bcryptjs");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();
const demoUsers = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    username: "demo_maya",
    email: "maya@example.test",
    bio: "Growing herbs, sharing recipes, and learning something new each week.",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    username: "demo_river",
    email: "river@example.test",
    bio: "Weekend trail walks and small creative projects.",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    username: "demo_jules",
    email: "jules@example.test",
    bio: "Coffee, books, and neighborhood photography.",
  },
  {
    id: "00000000-0000-4000-8000-000000000004",
    username: "demo_alex",
    email: "alex@example.test",
    bio: "Trying new things and sharing the process.",
  },
];

const demoPosts = [
  {
    id: "00000000-0000-4000-8000-000000000101",
    authorId: demoUsers[0].id,
    subject: "A small balcony garden",
    body: "The basil and mint are finally thriving. What is everyone growing this season?",
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
    authorId: demoUsers[1].id,
    subject: "A quiet trail by the river",
    body: "Found a peaceful loop for a slow Saturday morning walk.",
    createdAt: new Date("2026-12-02T11:30:00.000Z"),
  },
  {
    id: "00000000-0000-4000-8000-000000000103",
    authorId: demoUsers[2].id,
    subject: "My current reading stack",
    body: "One novel, one collection of essays, and a cookbook. Which one should I start with?",
    createdAt: new Date("2026-12-03T08:15:00.000Z"),
  },
  {
    id: "00000000-0000-4000-8000-000000000104",
    authorId: demoUsers[3].id,
    subject: "A new weekend recipe",
    body: "Roasted vegetables, lemon, and a little bit of tahini made a great lunch.",
    createdAt: new Date("2026-12-04T13:45:00.000Z"),
  },
  {
    id: "00000000-0000-4000-8000-000000000105",
    authorId: demoUsers[0].id,
    subject: "What are you learning lately?",
    body: "I am trying to get better at sketching. Share a small thing you are practicing.",
    createdAt: new Date("2026-12-05T16:20:00.000Z"),
  },
];

const demoLikes = [
  [demoUsers[1].id, demoPosts[0].id],
  [demoUsers[2].id, demoPosts[0].id],
  [demoUsers[3].id, demoPosts[0].id],
  [demoUsers[0].id, demoPosts[1].id],
  [demoUsers[2].id, demoPosts[1].id],
  [demoUsers[0].id, demoPosts[2].id],
  [demoUsers[1].id, demoPosts[2].id],
  [demoUsers[3].id, demoPosts[2].id],
  [demoUsers[0].id, demoPosts[3].id],
  [demoUsers[2].id, demoPosts[4].id],
];

const demoComments = [
  {
    id: "00000000-0000-4000-8000-000000000201",
    postId: demoPosts[0].id,
    userId: demoUsers[1].id,
    body: "Mint does so well in a pot. I have some by the kitchen window.",
    createdAt: new Date("2026-12-01T10:20:00.000Z"),
  },
  {
    id: "00000000-0000-4000-8000-000000000202",
    postId: demoPosts[0].id,
    userId: demoUsers[2].id,
    body: "Cherry tomatoes are my favorite balcony crop.",
    createdAt: new Date("2026-12-01T10:35:00.000Z"),
  },
  {
    id: "00000000-0000-4000-8000-000000000203",
    postId: demoPosts[1].id,
    userId: demoUsers[3].id,
    body: "That sounds like a perfect way to start the weekend.",
    createdAt: new Date("2026-12-02T12:05:00.000Z"),
  },
  {
    id: "00000000-0000-4000-8000-000000000204",
    postId: demoPosts[2].id,
    userId: demoUsers[0].id,
    body: "Start with the novel, then save the cookbook for the weekend.",
    createdAt: new Date("2026-12-03T09:00:00.000Z"),
  },
  {
    id: "00000000-0000-4000-8000-000000000205",
    postId: demoPosts[3].id,
    userId: demoUsers[2].id,
    body: "A sprinkle of toasted seeds would be lovely with that.",
    createdAt: new Date("2026-12-04T14:10:00.000Z"),
  },
  {
    id: "00000000-0000-4000-8000-000000000206",
    postId: demoPosts[4].id,
    userId: demoUsers[3].id,
    body: "I have been practicing simple watercolor landscapes.",
    createdAt: new Date("2026-12-05T16:45:00.000Z"),
  },
];

async function seed() {
  const password = process.env.DEMO_USER_PASSWORD;
  if (!password || Buffer.byteLength(password, "utf8") < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Set DEMO_USER_PASSWORD to a value between 8 and 72 UTF-8 bytes.");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  for (const user of demoUsers) {
    await prisma.user.upsert({
      where: { id: user.id },
      create: { ...user, passwordHash },
      update: {},
    });
  }

  for (const post of demoPosts) {
    await prisma.post.upsert({
      where: { id: post.id },
      create: { ...post, imageUrl: null },
      update: {},
    });
  }

  for (const [userId, postId] of demoLikes) {
    await prisma.postLike.upsert({
      where: { userId_postId: { userId, postId } },
      create: { userId, postId },
      update: {},
    });
  }

  for (const comment of demoComments) {
    await prisma.postComment.upsert({
      where: { id: comment.id },
      create: comment,
      update: {},
    });
  }

  console.log(
    `Seeded ${demoUsers.length} users, ${demoPosts.length} posts, ${demoLikes.length} likes, and ${demoComments.length} comments.`,
  );
}

seed()
  .catch((error) => {
    console.error("Demo data seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
