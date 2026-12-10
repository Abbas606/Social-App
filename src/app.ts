// The src folder contains the API application setup and mounts middleware, routes, and assets.
import express, { NextFunction, Request, Response } from "express";
import cookieParser from "cookie-parser";
import { authenticate } from "./middleware/authenticate";
import { cors } from "./middleware/cors";
import { apiError } from "./lib/api-error";
import { profileImageDirectory, profileImageUrlPrefix } from "./lib/profile-image-storage";
import { postImageDirectory, postImageUrlPrefix } from "./lib/post-image-storage";
import authRoutes from "./routes/auth.routes";
import postsRoutes from "./routes/posts.routes";
import profileRoutes from "./routes/profile.routes";

export const app = express();

app.use(cookieParser());
app.use(cors);

app.use((req, res, next) => {
  const path = req.path.toLowerCase().replace(/\/+$/, "") || "/";
  const isHealthCheck =
    (req.method === "GET" || req.method === "HEAD") && path === "/health";
  const isPublicAuthEndpoint =
    req.method === "POST" &&
    (path === "/api/auth/signup" || path === "/api/auth/signin");

  if (isHealthCheck || isPublicAuthEndpoint) {
    next();
    return;
  }

  authenticate(req, res, next);
});

app.use(express.json({ limit: "10kb" }));
app.get("/health", (_req, res) => res.status(200).json({ status: "ok" }));
app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/posts", postsRoutes);
app.use(
  profileImageUrlPrefix,
  express.static(profileImageDirectory, {
    setHeaders: (res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, max-age=3600");
    },
  }),
);
app.use(
  postImageUrlPrefix,
  express.static(postImageDirectory, {
    setHeaders: (res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, max-age=3600");
    },
  }),
);

app.use((_req, res) => {
  return res.status(404).json(apiError("Route not found."));
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.parse.failed"
  ) {
    return res.status(400).json(
      apiError("Malformed JSON request body.", [
        { field: "body", message: "Request body must contain valid JSON." },
      ]),
    );
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.too.large"
  ) {
    return res.status(413).json(
      apiError("Request body is too large.", [
        { field: "body", message: "Request body exceeds the allowed size." },
      ]),
    );
  }

  console.error("Unhandled API error");
  return res.status(500).json(apiError("An unexpected error occurred."));
});
