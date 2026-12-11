import { NextResponse } from "next/server";
import { checkMlHealth } from "@/lib/ml-client";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const [mlHealth, activeTemplate] = await Promise.all([
    checkMlHealth(),
    prisma.masterTemplate.findFirst({ where: { isActive: true }, select: { id: true, name: true, fileName: true } }),
  ]);

  return NextResponse.json({
    ok: true,
    mlOnline: mlHealth.online,
    mlDetails: mlHealth.details ?? null,
    activeTemplate,
  });
}
