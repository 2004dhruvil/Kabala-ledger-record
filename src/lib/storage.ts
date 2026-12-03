import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "./db";

export function getStorageRoot(): string {
  const configured = process.env.STORAGE_DIR || "./storage";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
}

export function getUploadsDir(): string {
  return path.join(getStorageRoot(), "uploads");
}

export function getBackupsDir(): string {
  return path.join(getStorageRoot(), "backups");
}

export async function ensureStorageDirs() {
  await fs.mkdir(getUploadsDir(), { recursive: true });
  await fs.mkdir(getBackupsDir(), { recursive: true });
}

export async function saveUploadedFile(
  file: File,
  subFolder = "deals"
): Promise<{ fileName: string; relativePath: string; mimeType: string; sizeBytes: number }> {
  await ensureStorageDirs();
  const targetDir = path.join(getUploadsDir(), subFolder);
  await fs.mkdir(targetDir, { recursive: true });

  const safeOriginal = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeOriginal}`;
  const fullPath = path.join(targetDir, uniqueName);
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(fullPath, buffer);

  return {
    fileName: file.name,
    relativePath: `${subFolder}/${uniqueName}`,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: buffer.length,
  };
}

export function resolveUploadPath(relativePath: string): string {
  const uploadsRoot = path.resolve(getUploadsDir());
  const resolved = path.resolve(uploadsRoot, relativePath);
  if (!resolved.startsWith(uploadsRoot)) {
    throw new Error("Invalid file path");
  }
  return resolved;
}

/**
 * Create a full JSON + SQLite file backup in storage/backups.
 */
export async function createDatabaseBackup(): Promise<{
  backupFileName: string;
  jsonFileName: string;
  createdAt: Date;
}> {
  await ensureStorageDirs();
  const now = new Date();
  const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;

  const jsonFileName = `broker-ledger-backup-${dateStamp}.json`;
  const snapshot = await exportFullJsonSnapshot();
  await fs.writeFile(
    path.join(getBackupsDir(), jsonFileName),
    JSON.stringify(snapshot, null, 2),
    "utf-8"
  );

  // Also copy SQLite DB file if using SQLite
  let backupFileName = jsonFileName;
  const dbUrl = process.env.DATABASE_URL || "file:./dev.db";
  if (dbUrl.startsWith("file:")) {
    const dbRel = dbUrl.replace(/^file:/, "");
    const candidatePrisma = path.resolve(process.cwd(), "prisma", dbRel);
    const candidateCwd = path.resolve(process.cwd(), dbRel);
    let sourceDb: string | null = null;
    for (const c of [candidatePrisma, candidateCwd]) {
      try {
        await fs.access(c);
        sourceDb = c;
        break;
      } catch {
        // continue
      }
    }
    if (sourceDb) {
      const dbBackupName = `broker-ledger-db-${dateStamp}.db`;
      await fs.copyFile(sourceDb, path.join(getBackupsDir(), dbBackupName));
      backupFileName = dbBackupName;
    }
  }

  await prisma.appSettings.upsert({
    where: { id: 1 },
    update: { lastBackupAt: now },
    create: { id: 1, lastBackupAt: now },
  });

  // Prune backups older than 30 days (keep at least 10 recent)
  const files = (await fs.readdir(getBackupsDir())).sort().reverse();
  if (files.length > 30) {
    for (const old of files.slice(30)) {
      await fs.unlink(path.join(getBackupsDir(), old)).catch(() => {});
    }
  }

  return { backupFileName, jsonFileName, createdAt: now };
}

/**
 * Run automatic daily backup if enabled and no backup has run today.
 */
export async function maybeRunDailyBackup(): Promise<void> {
  try {
    const settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
    if (!settings || !settings.autoBackupEnabled) return;

    const today = new Date();
    if (settings.lastBackupAt) {
      const last = new Date(settings.lastBackupAt);
      if (
        last.getFullYear() === today.getFullYear() &&
        last.getMonth() === today.getMonth() &&
        last.getDate() === today.getDate()
      ) {
        return;
      }
    }
    await createDatabaseBackup();
  } catch (err) {
    console.error("Daily backup check failed:", err);
  }
}

export async function exportFullJsonSnapshot() {
  const [
    settings,
    firms,
    parties,
    items,
    conditionTemplates,
    deals,
    dealAttachments,
    brokerageEntries,
    brokeragePayments,
    auditLogs,
    sequences,
  ] = await Promise.all([
    prisma.appSettings.findMany(),
    prisma.firm.findMany(),
    prisma.party.findMany(),
    prisma.item.findMany(),
    prisma.conditionTemplate.findMany(),
    prisma.deal.findMany(),
    prisma.dealAttachment.findMany(),
    prisma.brokerageEntry.findMany(),
    prisma.brokeragePayment.findMany(),
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 5000 }),
    prisma.contractSequence.findMany(),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    version: 1,
    data: {
      settings,
      firms,
      parties,
      items,
      conditionTemplates,
      sequences,
      deals,
      dealAttachments,
      brokerageEntries,
      brokeragePayments,
      auditLogs,
    },
  };
}

export async function listBackups() {
  await ensureStorageDirs();
  const entries = await fs.readdir(getBackupsDir(), { withFileTypes: true });
  const results = await Promise.all(
    entries
      .filter((e) => e.isFile())
      .map(async (e) => {
        const stat = await fs.stat(path.join(getBackupsDir(), e.name));
        return {
          name: e.name,
          sizeBytes: stat.size,
          createdAt: stat.mtime.toISOString(),
        };
      })
  );
  return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

