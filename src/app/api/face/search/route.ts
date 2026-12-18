import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession, getCompanyFilter } from "@/lib/server-auth";
import { FACE_EMBEDDING_DIMENSIONS } from "@/lib/ai/pgvector";
import { findNearestEmployees, resolveCompanyThreshold } from "@/lib/face-gallery";
import { decideFaceMatch } from "@/lib/face-match-threshold";
import { isDoubtfulDistance } from "@/lib/pin-rules";
import { stringToBigint } from "@/lib/bigint";

const searchFaceSchema = z.object({
  descriptor: z.array(z.number()).length(FACE_EMBEDDING_DIMENSIONS),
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

  const companyFilter = getCompanyFilter(session);
  const companyThreshold = await resolveCompanyThreshold(
    session.companyId ? stringToBigint(session.companyId) : null
  );

  const matches = await findNearestEmployees(parsed.data.descriptor, {
    companyId: companyFilter.companyId,
    branchId: parsed.data.branchId,
    excludeEmployeeId: parsed.data.excludeEmployeeId,
    limit: 5,
  });

  const best = matches[0];
  const second = matches[1];

  if (!best) {
    console.info("[face/search] empty_gallery", {
      companyId: session.companyId,
      branchId: parsed.data.branchId?.toString() ?? null,
    });
    return NextResponse.json({
      match: null,
      reason: "empty_gallery",
      threshold: companyThreshold,
    });
  }

  const bestDistance = best.distance;
  const secondDistance = second ? second.distance : null;
  const decision = decideFaceMatch({
    bestDistance,
    secondDistance,
    companyThreshold,
    strict: parsed.data.excludeEmployeeId !== undefined,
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
          companyId: session.companyId ? stringToBigint(session.companyId) : null,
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
    const pinAvailable =
      parsed.data.source !== undefined &&
      doubtful.length > 0 &&
      (await prisma.employeePin
        .count({ where: { employeeId: { in: doubtful.map((row) => stringToBigint(row.employeeId)) } } })
        .catch(() => 0)) > 0;
    return NextResponse.json({
      pinAvailable,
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
