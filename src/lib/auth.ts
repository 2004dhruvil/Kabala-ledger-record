import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "./db";

export const SESSION_COOKIE_NAME = "bl_session";

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET || "broker-ledger-local-dev-secret-change-in-production-2026";
  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  userId: string;
  username: string;
  name: string;
  role: "OWNER" | "STAFF";
  preferredLang: "en" | "gu";
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.userId || !payload.role) return null;
    return {
      userId: String(payload.userId),
      username: String(payload.username),
      name: String(payload.name),
      role: payload.role === "OWNER" ? "OWNER" : "STAFF",
      preferredLang: payload.preferredLang === "gu" ? "gu" : "en",
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<{
  id: string;
  username: string;
  name: string;
  role: "OWNER" | "STAFF";
  preferredLang: "en" | "gu";
  firmIds: string[];
} | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const decoded = await verifySessionToken(token);
  if (!decoded) return null;

  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    include: { firmAccess: true },
  });

  if (!user || !user.isActive) return null;

  let firmIds: string[] = [];
  if (user.role === "OWNER") {
    const allFirms = await prisma.firm.findMany({
      where: { isActive: true },
      select: { id: true },
    });
    firmIds = allFirms.map((f) => f.id);
  } else {
    firmIds = user.firmAccess.map((a) => a.firmId);
  }

  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role === "OWNER" ? "OWNER" : "STAFF",
    preferredLang: user.preferredLang === "gu" ? "gu" : "en",
    firmIds,
  };
}

export async function requireAuth() {
  const user = await getSessionUser();
  if (!user) {
    throw new AuthError("Unauthorized", 401);
  }
  return user;
}

export async function requireOwner() {
  const user = await requireAuth();
  if (user.role !== "OWNER") {
    throw new AuthError("Owner access required", 403);
  }
  return user;
}

export function canAccessFirm(
  user: { role: "OWNER" | "STAFF"; firmIds: string[] },
  firmId: string
): boolean {
  if (user.role === "OWNER") return true;
  return user.firmIds.includes(firmId);
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

