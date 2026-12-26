import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/server-auth";
import { COMPANY_REQUIRED_MESSAGE, markingCompanyId } from "@/lib/marking-company";
import { FACE_EMBEDDING_DIMENSIONS } from "@/lib/ai/pgvector";
import { findNearestEmployees, resolveCompanyThreshold } from "@/lib/face-gallery";
import { decideFaceMatch } from "@/lib/face-match-threshold";
import { isDoubtfulDistance } from "@/lib/pin-rules";
import { stringToBigint } from "@/lib/bigint";

const searchFaceSchema = z.object({
  descriptor: z.array(z.number()).length(FACE_EMBEDDING_DIMENSIONS),
  /** Only honoured for the platform administrator. */
  companyId: z.coerce.bigint().positive().optional(),
  branchId: z.coerce.bigint().positive().optional(),
  excludeEmployeeId: z.coerce.bigint().positive().optional(),
  /** Origen del intento; sin él (p. ej. anti-duplicados) no se registra. */
  source: z.enum(["kiosk", "registration"]).optional(),
  quality: z
    .object({
      sharpness: z.number().finite().min(0).max(1_000_000).optional(),
      luminance: z.number().finite().min(0).max(255).optional(),
      rollDeg: z.number().finite().min(-180).max(180).optional(),
      yawAsymmetry: z.number().finite().min(-1).max(1).optional(),
    })
    .optional(),
});

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 });
  }

  const parsed = searchFaceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos inválidos", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const companyId = markingCompanyId(session, parsed.data.companyId);
  // Only the platform administrator, looking for duplicates, may search everywhere.
  const isDuplicateCheck = parsed.data.excludeEmployeeId !== undefined;
  if (!companyId && !(isDuplicateCheck && session.role === "SAAS_SUPER_ADMIN")) {
    return NextResponse.json({ error: COMPANY_REQUIRED_MESSAGE }, { status: 400 });
  }
  const companyThreshold = await resolveCompanyThreshold(companyId);
  /** Whether the face belongs to a deactivated employee: says why it is not accepted. */
  const isInactive = async (nearestActive: number): Promise<boolean> => {
    if (!companyId || isDuplicateCheck) return false;
    const [inactive] = await findNearestEmployees(parsed.data.descriptor, {
      companyId,
      status: "INACTIVE",
      limit: 1,
    });
    return (
      inactive !== undefined &&
      decideFaceMatch({
        bestDistance: inactive.distance,
        secondDistance: nearestActive,
        companyThreshold,
        strict: true,
      }).ok
    );
  };

  const matches = await findNearestEmployees(parsed.data.descriptor, {
    companyId: companyId ?? undefined,
    branchId: parsed.data.branchId,
    excludeEmployeeId: parsed.data.excludeEmployeeId,
    limit: 5,
  });

  const best = matches[0];
  const second = matches[1];

  if (!best) {
    console.info("[face/search] empty_gallery", {
      companyId: companyId?.toString() ?? null,
      branchId: parsed.data.branchId?.toString() ?? null,
    });
    return NextResponse.json({
      match: null,
      reason: "empty_gallery",
      inactive: await isInactive(Infinity),
      threshold: companyThreshold,
    });
  }

  const bestDistance = best.distance;
  const secondDistance = second ? second.distance : null;
  const decision = decideFaceMatch({
    bestDistance,
    secondDistance,
    companyThreshold,
    strict: isDuplicateCheck,
  });

  console.info("[face/search]", {
    reason: decision.reason,
    distance: Number(bestDistance.toFixed(4)),
    secondDistance:
      secondDistance == null ? null : Number(secondDistance.toFixed(4)),
    employeeId: best.employeeId,
    threshold: companyThreshold,
    effectiveThreshold: decision.effectiveThreshold,
  });

  if (parsed.data.source) {
    // Mejor esfuerzo: auditar nunca debe romper ni demorar la marcación.
    void prisma.faceMatchAttempt
      .create({
        data: {
          companyId,
          branchId: parsed.data.branchId ?? null,
          bestEmployeeId: stringToBigint(best.employeeId),
          secondEmployeeId: second ? stringToBigint(second.employeeId) : null,
          reason: decision.reason,
          distance: Number.isFinite(bestDistance) ? bestDistance : null,
          secondDistance:
            secondDistance != null && Number.isFinite(secondDistance)
              ? secondDistance
              : null,
          threshold: decision.effectiveThreshold,
          source: parsed.data.source,
          sharpness: parsed.data.quality?.sharpness,
          luminance: parsed.data.quality?.luminance,
          rollDeg: parsed.data.quality?.rollDeg,
          yawAsymmetry: parsed.data.quality?.yawAsymmetry,
        },
      })
      .catch((error: unknown) => {
        console.error("[face/search] no se pudo registrar el intento", error);
      });
  }

  if (!decision.ok) {
    const doubtful = matches.filter((row) => isDoubtfulDistance(row.distance));
    // Best effort: marking by face must work even if the PIN table is missing.
    const inactive = await isInactive(bestDistance);
    // Offered when a similar employee has a PIN, or when somebody in the company
    // may mark with the PIN alone. It never says who.
    const pinAvailable =
      !inactive &&
      parsed.data.source !== undefined &&
      companyId !== null &&
      (await prisma.employeePin
        .count({
          where: {
            OR: [
              { companyId, pinOnly: true, employee: { status: "ACTIVE" } },
              ...(doubtful.length > 0
                ? [{ employeeId: { in: doubtful.map((row) => stringToBigint(row.employeeId)) } }]
                : []),
            ],
          },
        })
        .catch(() => 0)) > 0;
    return NextResponse.json({
      pinAvailable,
      inactive,
      match: null,
      reason: decision.reason,
      threshold: companyThreshold,
      effectiveThreshold: decision.effectiveThreshold,
      margin: decision.margin,
      distance: bestDistance,
      candidates: {
        best: { employeeId: best.employeeId, distance: bestDistance },
        second: second
          ? { employeeId: second.employeeId, distance: secondDistance }
          : null,
      },
    });
  }

  return NextResponse.json({
    match: {
      employeeId: best.employeeId,
      fullName: best.fullName,
      position: best.position,
      photo: best.photo,
      branchId: best.branchId,
      distance: bestDistance,
      secondDistance,
    },
    reason: "match",
    threshold: companyThreshold,
    effectiveThreshold: decision.effectiveThreshold,
    margin: decision.margin,
  });
}
