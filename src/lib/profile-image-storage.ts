// The src/lib folder contains reusable API helpers for profile-image paths and storage.
import path from "node:path";
import { config } from "../config";

export const profileImageDirectory = path.join(
  config.uploadDirectory,
  "profile-images",
);
export const profileImageUrlPrefix = "/uploads/profile-images";

export function getStoredProfileImagePath(
  imageUrl: string | null,
): string | undefined {
  if (!imageUrl) {
    return undefined;
  }

  const match =
    /^\/uploads\/profile-images\/([a-f0-9-]{36})\.(?:jpg|png|webp)$/.exec(
      imageUrl,
    );
  return match
    ? path.join(
        profileImageDirectory,
        imageUrl.slice(imageUrl.lastIndexOf("/") + 1),
      )
    : undefined;
}
