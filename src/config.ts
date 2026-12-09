import "dotenv/config";
import path from "node:path";

const jwtSecret = process.env.JWT_SECRET;
const jwtExpiresInSeconds = Number(process.env.JWT_EXPIRES_IN_SECONDS);

if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must be set to a secret of at least 32 characters.");
}

if (
  !Number.isSafeInteger(jwtExpiresInSeconds) ||
  jwtExpiresInSeconds <= 0 ||
  !Number.isSafeInteger(jwtExpiresInSeconds * 1000)
) {
  throw new Error("JWT_EXPIRES_IN_SECONDS must be a positive safe integer.");
}

export const config = {
  jwtSecret,
  jwtExpiresInSeconds,
  uploadDirectory: path.resolve(process.env.UPLOAD_DIR ?? "uploads"),
  port: Number(process.env.PORT ?? 3000),
};
