// The src folder contains API runtime configuration and service startup code.
import "dotenv/config";
import path from "node:path";

const jwtSecret = process.env.JWT_SECRET;
const jwtExpiresInSeconds = Number(process.env.JWT_EXPIRES_IN_SECONDS);
const frontendOriginValue = process.env.FRONTEND_ORIGIN;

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

if (!frontendOriginValue) {
  throw new Error("FRONTEND_ORIGIN must be set to the frontend's HTTP(S) origin.");
}

let frontendOrigin: string;
try {
  const parsedOrigin = new URL(frontendOriginValue);
  if (
    (parsedOrigin.protocol !== "http:" && parsedOrigin.protocol !== "https:") ||
    parsedOrigin.origin !== frontendOriginValue
  ) {
    throw new Error();
  }
  frontendOrigin = parsedOrigin.origin;
} catch {
  throw new Error("FRONTEND_ORIGIN must be a valid HTTP(S) origin without a path.");
}

export const config = {
  jwtSecret,
  jwtExpiresInSeconds,
  frontendOrigin,
  uploadDirectory: path.resolve(process.env.UPLOAD_DIR ?? "uploads"),
  port: Number(process.env.PORT ?? 3000),
};
