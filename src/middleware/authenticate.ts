// The src/middleware folder contains request handlers that enforce API-wide policies.
import { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { apiError } from "../lib/api-error";

declare global {
  namespace Express {
    interface Locals {
      auth?: { userId: string };
    }
  }
}

function unauthorized(res: Parameters<RequestHandler>[1]): void {
  res.status(401).json(apiError("Unauthorized."));
}

export const authenticate: RequestHandler = (req, res, next) => {
  const authorization = req.get("authorization");
  let token: string | undefined;

  if (authorization !== undefined) {
    const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
    if (!match) {
      unauthorized(res);
      return;
    }
    token = match[1];
  } else {
    const cookieToken = req.cookies?.accessToken;
    if (typeof cookieToken === "string") {
      token = cookieToken;
    }
  }

  if (!token) {
    unauthorized(res);
    return;
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret, {
      algorithms: ["HS256"],
    });
    if (typeof payload === "string" || typeof payload.sub !== "string") {
      unauthorized(res);
      return;
    }

    res.locals.auth = { userId: payload.sub };
    next();
  } catch {
    unauthorized(res);
  }
};
