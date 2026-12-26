import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/server-auth";
import { markingCompanyId } from "@/lib/marking-company";
import { fromPgVector } from "@/lib/ai/pgvector";
import { resolveCompanyThreshold } from "@/lib/face-gallery";
import { stringToBigint } from "@/lib/bigint";

interface FaceDescriptorRow {
  employeeId: string;
  fullName: string;
  position: string | null;
  photo: string | null;
  branchId: string;
  descriptor: string | null;
}

export async function GET(request: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const requested = request.nextUrl.searchParams.get("companyId");
  const companyId = markingCompanyId(
    session,
    requested && /^\d+$/.test(requested) ? stringToBigint(requested) : undefined
  );
  // Face diagnostics compares every company for the platform administrator.
  const companyWhere = companyId
    ? Prisma.sql`AND e."companyId" = ${companyId}`
    : session.role === "SAAS_SUPER_ADMIN"
      ? Prisma.empty
      : Prisma.sql`AND FALSE`;

  const employees = await prisma.$queryRaw<FaceDescriptorRow[]>`
    SELECT
      e."id"::text AS "employeeId",
      e."fullName",
      p."name" AS "position",
      e."photo",
      e."branchId"::text,
      e."faceEmbedding"::text AS "descriptor"
    FROM "Employee" e
    LEFT JOIN "Position" p ON p."id" = e."positionId"
    WHERE e."status" = 'ACTIVE'
      ${companyWhere}
      AND (e."faceEmbedding" IS NOT NULL OR e."photo" IS NOT NULL)
  `;

  const [faceMatchThreshold, pins] = await Promise.all([
    resolveCompanyThreshold(companyId),
    // Best effort: marking by face must work even if the PIN table is missing.
    companyId
      ? prisma.employeePin.count({ where: { companyId, employee: { status: "ACTIVE" } } }).catch(() => 0)
      : 0,
  ]);

  return NextResponse.json({
    faceMatchThreshold,
    /** The marking screens show the PIN button only when somebody has one. */
    pinEnabled: pins > 0,
    data: employees.map((e) => ({
      employeeId: e.employeeId,
      fullName: e.fullName,
      position: e.position,
      photo: e.photo,
      branchId: e.branchId,
      descriptor: fromPgVector(e.descriptor),
    })),
  });
}
