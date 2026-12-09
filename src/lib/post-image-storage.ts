import path from "node:path";
import { config } from "../config";

export const postImageDirectory = path.join(config.uploadDirectory, "post-images");
export const postImageUrlPrefix = "/uploads/post-images";
