// The src/middleware folder contains request handlers that enforce API-wide policies.
import { RequestHandler } from "express";
import { apiError } from "../lib/api-error";
import { config } from "../config";

const allowedMethods = "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS";
const allowedHeaders = "Authorization, Content-Type";

export const cors: RequestHandler = (req, res, next) => {
  const requestOrigin = req.get("Origin");
  res.vary("Origin");

  if (requestOrigin && requestOrigin !== config.frontendOrigin) {
    return res.status(403).json(apiError("Origin is not allowed."));
  }

  if (requestOrigin === config.frontendOrigin) {
    res.setHeader("Access-Control-Allow-Origin", config.frontendOrigin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }

  if (req.method === "OPTIONS" && requestOrigin === config.frontendOrigin) {
    res.setHeader("Access-Control-Allow-Methods", allowedMethods);
    res.setHeader("Access-Control-Allow-Headers", allowedHeaders);
    return res.status(204).end();
  }

  return next();
};
