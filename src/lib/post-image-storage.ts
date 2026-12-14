// The src/lib folder contains reusable API helpers, including paths for stored post images.
import path from "node:path";
import { config } from "../config";

export const postImageDirectory = path.join(config.uploadDirectory, "post-images");
export const postImageUrlPrefix = "/uploads/post-images";

export function getStoredPostImagePath(imageUrl: string | null): string | undefined {
  if (!imageUrl) {
    return undefined;
  }

  const match = /^\/uploads\/post-images\/([a-f0-9-]{36})\.webp$/.exec(imageUrl);
  return match
    ? path.join(
        postImageDirectory,
        imageUrl.slice(imageUrl.lastIndexOf("/") + 1),
      )
    : undefined;
}
