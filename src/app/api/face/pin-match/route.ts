import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/server-auth";
import { FACE_EMBEDDING_DIMENSIONS } from "@/lib/ai/pgvector";
import { verifyEmployeePin } from "@/lib/employee-pin";
import { PIN_CONFIRM_MAX_DISTANCE, PIN_PATTERN } from "@/lib/pin-rules";
import { stringToBigint } from "@/lib/bigint";
import { COMPANY_REQUIRED_MESSAGE, markingCompanyId } from "@/lib/marking-company";

const pinMatchSchema = z.object({
  pin: z.string().regex(PIN_PATTERN),
  descriptor: z.array(z.number()).length(FACE_EMBEDDING_DIMENSIONS),
  source: z.enum(["kiosk", "registration"]),
  /** Only honoured for the platform administrator. */
  companyId: z.coerce.bigint().positive().optional(),
});

/** Tells who is in front of the camera from a doubtful face plus a PIN. */
export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = pinMatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  const companyId = markingCompanyId(session, parsed.data.companyId);
  if (!companyId) {
    return NextResponse.json({ error: COMPANY_REQUIRED_MESSAGE }, { status: 400 });
  }
  const result = await verifyEmployeePin({
    companyId,
    userId: session.userId,
    pin: parsed.data.pin,
    descriptor: parsed.data.descriptor,
  });
  const candidate = result.status === "ok" ? result.employee : result.nearest;

  void prisma.faceMatchAttempt
    .create({
      data: {
        companyId,
        bestEmployeeId: candidate ? stringToBigint(candidate.employeeId) : null,
        reason: `pin_${result.status}`,
        distance: candidate?.distance ?? null,
        threshold: PIN_CONFIRM_MAX_DISTANCE,
        source: parsed.data.source,
      },
    })
    .catch((error: unknown) => console.error("[face/pin-match] attempt not logged", error));

  if (result.status === "ok") return NextResponse.json({ match: result.employee });
  if (result.status === "locked") {
    return NextResponse.json(
      { error: "Demasiados intentos. Espere unos minutos o avise a su administrador." },
      { status: 429 }
    );
  }
  // Same answer for a wrong PIN and for a PIN of somebody else.
  return NextResponse.json({ error: "El PIN y el rostro no coinciden" }, { status: 422 });
}
