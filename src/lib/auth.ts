import crypto from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "./prisma";

export const SESSION_COOKIE_NAME = "ktis_session";

const SEVEN_DAYS_SECONDS = 60 * 60 * 24 * 7;

/**
 * Compute cookie options supporting both local HTTP dev (lax/insecure) and HTTPS
 * deployments including Hugging Face Spaces cross-site iframe (none/secure).
 */
export function getSessionCookieOptions(
  req: { headers: { get(name: string): string | null } },
  maxAge = SEVEN_DAYS_SECONDS
) {
  const proto = req.headers.get("x-forwarded-proto") ?? "";
  const isHttps = proto.includes("https") || process.env.COOKIE_SECURE === "true";
  return {
    httpOnly: true,
    sameSite: (isHttps ? "none" : "lax") as "none" | "lax",
    secure: isHttps,
    path: "/",
    maxAge,
  };
}

function getSecret(): string {
  return process.env.AUTH_SECRET || "ktis-unsrat-local-dev-secret-2026";
}

export interface SessionPayload {
  userId: string;
  role: "MAHASISWA" | "ADMIN";
  exp: number;
}

export function createSessionToken(payload: Omit<SessionPayload, "exp">): string {
  const full: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(full), "utf-8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8")) as SessionPayload;
    if (!parsed.userId || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getSessionUser() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      name: true,
      nimOrNip: true,
      email: true,
      role: true,
    },
  });
  return user;
}
