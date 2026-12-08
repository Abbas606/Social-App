import "dotenv/config";

const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must be set to a secret of at least 32 characters.");
}

export const config = {
  jwtSecret,
  port: Number(process.env.PORT ?? 3000),
};
