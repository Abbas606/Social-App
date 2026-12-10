// The src/lib folder contains reusable API helpers, including paths for stored post images.
import path from "node:path";
import { config } from "../config";

export const postImageDirectory = path.join(config.uploadDirectory, "post-images");
export const postImageUrlPrefix = "/uploads/post-images";
