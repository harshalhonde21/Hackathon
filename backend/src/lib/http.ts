import type { Request } from "express";
import type { z } from "zod";

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

export function parseBody<T>(schema: z.ZodType<T>, req: Request): T {
  const r = schema.safeParse(req.body);
  if (!r.success) throw new HttpError(400, "Some details are missing or wrong. Please check and try again.", r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
  return r.data;
}

export function parseQuery<T>(schema: z.ZodType<T>, req: Request): T {
  const r = schema.safeParse(req.query);
  if (!r.success) throw new HttpError(400, "Invalid query", r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
  return r.data;
}

export const fileToDataUrl = (file: Express.Multer.File) => `data:${file.mimetype};base64,${file.buffer.toString("base64")}`;
