// The src/lib folder contains reusable helpers for API validation, persistence, and file handling.
import sharp from "sharp";

export const maxImageSize = 5 * 1024 * 1024;
export const allowedImageTypes = new Map([
  ["image/jpeg", "jpeg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export async function normalizeUploadedImage(
  file: Express.Multer.File,
): Promise<Buffer | null> {
  const expectedFormat = allowedImageTypes.get(file.mimetype);
  if (!expectedFormat) {
    return null;
  }

  try {
    const image = sharp(file.buffer, {
      failOn: "warning",
      limitInputPixels: 20_000_000,
    });
    const metadata = await image.metadata();
    if (metadata.format !== expectedFormat) {
      return null;
    }

    return await image
      .rotate()
      .resize({
        width: 1024,
        height: 1024,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    return null;
  }
}
