/**
 * Per-client fixed-window rate limiter. Keyed by authenticated client id (falling
 * back to IP for unauthenticated edges). In-memory here; a multi-instance deploy
 * would back this with Redis. Returns a standard 429 + Retry-After.
 */
import type { Request, Response, NextFunction } from "express";
import { config } from "../config.js";

interface Window {
  count: number;
  resetAt: number;
}
const windows = new Map<string, Window>();

export function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.auth?.clientId ?? req.ip ?? "anonymous";
  const now = Date.now();
  let w = windows.get(key);
  if (!w || now > w.resetAt) {
    w = { count: 0, resetAt: now + config.rateLimit.windowMs };
    windows.set(key, w);
  }
  w.count += 1;
  if (w.count > config.rateLimit.max) {
    res.setHeader("Retry-After", Math.ceil((w.resetAt - now) / 1000));
    res.status(429).json({ error: "rate_limited", error_description: "Too many requests" });
    return;
  }
  next();
}
