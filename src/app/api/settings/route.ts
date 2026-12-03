import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAuth, requireOwner } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  try {
    const user = await requireAuth();
    let settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
    if (!settings) {
      settings = await prisma.appSettings.create({ data: { id: 1 } });
    }
    const { ocrApiKey, ...safeSettings } = settings;
    const hasOcrApiKey = Boolean(process.env.GEMINI_API_KEY || ocrApiKey);
    return NextResponse.json({
      settings: {
        ...safeSettings,
        hasOcrApiKey,
        ...(user.role === "OWNER" ? { ocrApiKeySet: Boolean(ocrApiKey) } : {}),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const updateSettingsSchema = z.object({
  fyStartMonth: z.number().int().min(1).max(12),
  defaultRateUnit: z.enum(["QUINTAL", "PER_20KG", "KG"]),
  defaultBrokerageBasis: z.enum(["PERCENT", "PER_BAG", "PER_QUINTAL"]),
  defaultBrokerageRate: z.number().min(0),
  defaultBrokeragePayer: z.enum(["SELLER", "BUYER", "BOTH"]),
  contractNoPattern: z.string().min(1).max(64),
  seqPadding: z.number().int().min(1).max(8),
  roundBrokerage: z.boolean(),
  paymentModes: z.array(z.string().min(1)).min(1),
  ocrApiKey: z.string().optional().nullable(),
  autoBackupEnabled: z.boolean(),
});

export async function PATCH(request: Request) {
  try {
    const user = await requireOwner();
    const data = updateSettingsSchema.parse(await request.json());
    const before = await prisma.appSettings.findUnique({ where: { id: 1 } });

    const updated = await prisma.appSettings.upsert({
      where: { id: 1 },
      update: {
        fyStartMonth: data.fyStartMonth,
        defaultRateUnit: data.defaultRateUnit,
        defaultBrokerageBasis: data.defaultBrokerageBasis,
        defaultBrokerageRate: data.defaultBrokerageRate,
        defaultBrokeragePayer: data.defaultBrokeragePayer,
        contractNoPattern: data.contractNoPattern,
        seqPadding: data.seqPadding,
        roundBrokerage: data.roundBrokerage,
        paymentModesJson: JSON.stringify(data.paymentModes),
        ...(data.ocrApiKey !== undefined
          ? { ocrApiKey: data.ocrApiKey?.trim() || null }
          : {}),
        autoBackupEnabled: data.autoBackupEnabled,
      },
      create: {
        id: 1,
        fyStartMonth: data.fyStartMonth,
        defaultRateUnit: data.defaultRateUnit,
        defaultBrokerageBasis: data.defaultBrokerageBasis,
        defaultBrokerageRate: data.defaultBrokerageRate,
        defaultBrokeragePayer: data.defaultBrokeragePayer,
        contractNoPattern: data.contractNoPattern,
        seqPadding: data.seqPadding,
        roundBrokerage: data.roundBrokerage,
        paymentModesJson: JSON.stringify(data.paymentModes),
        ocrApiKey: data.ocrApiKey?.trim() || null,
        autoBackupEnabled: data.autoBackupEnabled,
      },
    });

    await writeAuditLog({
      userId: user.id,
      userName: user.name,
      entityType: "AppSettings",
      entityId: "1",
      action: "UPDATE",
      summary: "Updated business rules & settings",
      before,
      after: updated,
    });

    return NextResponse.json({ settings: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

