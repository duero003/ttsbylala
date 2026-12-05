import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";

export function jsonError(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function jsonOk(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, { status });
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return (
    request.headers.get("x-real-ip") ||
    request.headers.get("cf-connecting-ip") ||
    "unknown"
  );
}

export function hashIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT || "tts-lala-default-salt";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

export async function readJson<T = unknown>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

/** Identity used for rate limits: the account when present, otherwise the IP. */
export function requestIdentity(request: Request, userId: string | null): {
  userId: string | null;
  ipHash: string;
  key: string;
} {
  const ipHash = hashIp(clientIp(request));
  return { userId, ipHash, key: userId ?? `ip:${ipHash}` };
}

export function rateLimitOrError(
  bucket: string,
  key: string,
  limit: number,
  windowMs = 60 * 60 * 1000,
) {
  const result = rateLimit(`${bucket}:${key}`, limit, windowMs);
  if (result.allowed) return null;
  return NextResponse.json(
    {
      error: "Terlalu banyak permintaan. Coba lagi sebentar lagi.",
      retryAfterSeconds: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: { "Retry-After": String(result.retryAfterSeconds) },
    },
  );
}
