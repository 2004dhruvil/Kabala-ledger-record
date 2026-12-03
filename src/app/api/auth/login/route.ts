import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { maybeRunDailyBackup } from "@/lib/storage";

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { username, password } = loginSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { username: username.trim().toLowerCase() },
      include: { firmAccess: true },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
    }

    const token = await signSessionToken({
      userId: user.id,
      username: user.username,
      name: user.name,
      role: user.role === "OWNER" ? "OWNER" : "STAFF",
      preferredLang: user.preferredLang === "gu" ? "gu" : "en",
    });

    // Fire-and-forget daily backup check on login
    void maybeRunDailyBackup();

    const response = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
        preferredLang: user.preferredLang,
      },
    });

    const isHttps =
      request.url.startsWith("https://") ||
      request.headers.get("x-forwarded-proto") === "https";

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}

