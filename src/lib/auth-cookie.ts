// The src/lib folder contains reusable API helpers, including authentication cookie handling.
import { Response } from "express";
import { config } from "../config";

const accessTokenCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export function setAccessTokenCookie(res: Response, token: string): void {
  res.cookie("accessToken", token, {
    ...accessTokenCookieOptions,
    maxAge: config.jwtExpiresInSeconds * 1000,
  });
}

export function clearAccessTokenCookie(res: Response): void {
  res.clearCookie("accessToken", accessTokenCookieOptions);
}
