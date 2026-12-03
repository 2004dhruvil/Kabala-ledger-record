import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  try {
    await requireOwner();
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        preferredLang: true,
        isActive: true,
        createdAt: true,
        firmAccess: {
          select: {
            firmId: true,
            firm: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: [{ role: "asc" }, { name: "asc" }],
    });
    return NextResponse.json({ users });
  } catch (err) {
    return handleApiError(err);
  }
}

const createUserSchema = z.object({
  name: z.string().min(1),
  username: z.string().min(2).max(40),
  password: z.string().min(4),
  role: z.enum(["OWNER", "STAFF"]),
  preferredLang: z.enum(["en", "gu"]).default("en"),
  firmIds: z.array(z.string()).default([]),
});

export async function POST(request: Request) {
  try {
    const owner = await requireOwner();
    const data = createUserSchema.parse(await request.json());
    const normalizedUsername = data.username.trim().toLowerCase();

    const existing = await prisma.user.findUnique({
      where: { username: normalizedUsername },
    });
    if (existing) {
      return NextResponse.json({ error: "Username already exists" }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const created = await prisma.user.create({
      data: {
        name: data.name.trim(),
        username: normalizedUsername,
        passwordHash,
        role: data.role,
        preferredLang: data.preferredLang,
        firmAccess:
          data.role === "STAFF" && data.firmIds.length > 0
            ? {
                create: data.firmIds.map((firmId) => ({ firmId })),
              }
            : undefined,
      },
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        preferredLang: true,
        isActive: true,
        firmAccess: { select: { firmId: true } },
      },
    });

    await writeAuditLog({
      userId: owner.id,
      userName: owner.name,
      entityType: "User",
      entityId: created.id,
      action: "CREATE",
      summary: `Created ${created.role} user ${created.username}`,
      after: created,
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

