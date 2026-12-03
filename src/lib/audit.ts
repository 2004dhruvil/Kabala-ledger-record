import { prisma } from "./db";

export type AuditAction = "CREATE" | "UPDATE" | "SOFT_DELETE" | "RESTORE";

export async function writeAuditLog(params: {
  userId?: string | null;
  userName?: string | null;
  entityType: string;
  entityId: string;
  action: AuditAction;
  summary?: string;
  before?: unknown;
  after?: unknown;
}) {
  const { userId, userName, entityType, entityId, action, summary, before, after } = params;
  await prisma.auditLog.create({
    data: {
      userId: userId ?? null,
      userName: userName ?? null,
      entityType,
      entityId,
      action,
      summary: summary ?? null,
      changesJson: JSON.stringify({ before: before ?? null, after: after ?? null }),
    },
  });
}

