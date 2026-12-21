import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { toPgVector } from "@/lib/ai/pgvector";
import { clampFaceMatchThreshold, DEFAULT_FACE_MATCH_THRESHOLD } from "@/lib/face-match-threshold";

export interface FaceGalleryRow {
  employeeId: string;
  fullName: string;
  position: string | null;
  photo: string | null;
  branchId: string;
  distance: number;
}

export async function resolveCompanyThreshold(
  companyId: bigint | null | undefined
): Promise<number> {
  if (!companyId) return DEFAULT_FACE_MATCH_THRESHOLD;
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { faceMatchThreshold: true },
  });
  return clampFaceMatchThreshold(
    company?.faceMatchThreshold ?? DEFAULT_FACE_MATCH_THRESHOLD
  );
}

/**
 * Employees (active unless told otherwise) closest to a face, nearest first. Uses the MINIMUM distance
 * among each employee's templates: frontal or turned, any of them can match.
 */
export async function findNearestEmployees(
  descriptor: number[],
  options: {
    companyId?: bigint;
    branchId?: bigint;
    employeeId?: bigint;
    excludeEmployeeId?: bigint;
    status?: "ACTIVE" | "INACTIVE";
    limit: number;
  }
): Promise<FaceGalleryRow[]> {
  const vector = toPgVector(descriptor);
  const filter = (column: Prisma.Sql, value: bigint | undefined, operator = Prisma.sql`=`) =>
    value === undefined ? Prisma.empty : Prisma.sql`AND ${column} ${operator} ${value}`;

  const rows = await prisma.$queryRaw<FaceGalleryRow[]>`
    SELECT
      e."id"::text AS "employeeId",
      e."fullName",
      p."name" AS "position",
      e."photo",
      e."branchId"::text,
      MIN(t."embedding" <=> ${vector}::vector) AS "distance"
    FROM "FaceTemplate" t
    JOIN "Employee" e ON e."id" = t."employeeId"
    LEFT JOIN "Position" p ON p."id" = e."positionId"
    WHERE e."status"::text = ${options.status ?? "ACTIVE"}
      ${filter(Prisma.sql`e."companyId"`, options.companyId)}
      ${filter(Prisma.sql`e."branchId"`, options.branchId)}
      ${filter(Prisma.sql`e."id"`, options.employeeId)}
      ${filter(Prisma.sql`e."id"`, options.excludeEmployeeId, Prisma.sql`<>`)}
      AND t."embedding" IS NOT NULL
    GROUP BY e."id", e."fullName", p."name", e."photo", e."branchId"
    ORDER BY "distance"
    LIMIT ${options.limit}
  `;
  return rows.map((row) => ({ ...row, distance: Number(row.distance) }));
}
