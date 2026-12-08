import express, { NextFunction, Request, Response } from "express";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth.routes";

export const app = express();

app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.use("/api/auth", authRoutes);

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.parse.failed"
  ) {
    return res.status(400).json({ error: "Malformed JSON request body." });
  }

  console.error("Unhandled API error");
  return res.status(500).json({ error: "An unexpected error occurred." });
});
