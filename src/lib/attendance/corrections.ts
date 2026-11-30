/**
 * Manual corrections: add a forgotten mark, edit it or annul it. Each one needs
 * a reason and leaves author, date and previous value; nothing is deleted.
 */
import type { AttendanceRecord, Prisma, PrismaClient } from "@prisma/client";
import { CORRECTION_ROLES, resolveAttendanceScope } from "@/lib/attendance/access";
import { checkCorrection } from "@/lib/attendance/capture-rules";
import { ACTIVE_MARKS, loadMarksAround, lockEmployeeMarks } from "@/lib/attendance/mark-queries";
import { isComputableMark, minutesBetween } from "@/lib/attendance/pairing";
import { bigintToString, stringToBigintSafe } from "@/lib/bigint";
import type { TenantSession } from "@/lib/tenant";

export const MIN_REASON_LENGTH = 3;
export const MAX_REASON_LENGTH = 500;

export type CorrectionAuthor = TenantSession & { name: string };

export type CorrectionResult =
  | { ok: true; record: AttendanceRecord; previous: AttendanceRecord | null }
  | { ok: false; status: 400 | 403 | 404 | 422; error: string };

type Failure = Extract<CorrectionResult, { ok: false }>;

const fail = (status: Failure["status"], error: string): Failure => ({ ok: false, status, error });

const OTHER_BRANCH = "Las marcas de otra sucursal son de solo lectura.";
const NOT_FOUND = "Asistencia no encontrada";

function checkRequest(author: CorrectionAuthor, reason: string): Failure | null {
  if (!CORRECTION_ROLES.includes(author.role)) return fail(403, "Forbidden");
  const length = reason.trim().length;
  if (length < MIN_REASON_LENGTH || length > MAX_REASON_LENGTH) {
    return fail(400, "El motivo es obligatorio (entre 3 y 500 caracteres).");
  }
  return null;
}

function history(
  action: "ADD" | "EDIT" | "VALIDATE" | "ANNUL",
  author: CorrectionAuthor,
  reason: string,
  now: Date,
  record: AttendanceRecord,
  previous: AttendanceRecord | null
) {
  return {
    companyId: record.companyId,
    attendanceId: record.id,
    action,
    authorId: author.userId,
    authorName: author.name,
    reason: reason.trim(),
    createdAt: now,
    previousType: previous?.type ?? null,
    previousRecordedAt: previous?.recordedAt ?? null,
    previousValidationStatus: previous?.validationStatus ?? null,
    previousNotes: previous?.notes ?? null,
    newRecordedAt: action === "ANNUL" ? null : record.recordedAt,
  };
}

export async function addMissedMark(
  db: PrismaClient,
  author: CorrectionAuthor,
  input: {
    employeeId: string;
    branchId: string;
    type: "CHECK_IN" | "CHECK_OUT";
    recordedAt: Date;
    reason: string;
  },
  now: Date = new Date()
): Promise<CorrectionResult> {
  const invalid = checkRequest(author, input.reason);
  if (invalid) return invalid;
  const employeeId = stringToBigintSafe(input.employeeId);
  const branchId = stringToBigintSafe(input.branchId);
  if (employeeId === null || branchId === null || Number.isNaN(input.recordedAt.getTime())) {
    return fail(400, "Datos inválidos");
  }

  const scope = await resolveAttendanceScope(db, author);
  // Inactive employees are allowed: former staff may need their week fixed.
  const employee = await db.employee.findFirst({
    where: {
      id: employeeId,
      ...scope.companyFilter,
      ...(scope.supervisorBranchId !== undefined ? { branchId: scope.supervisorBranchId } : {}),
    },
    select: { id: true, companyId: true },
  });
  if (!employee) return fail(404, "Empleado no encontrado");
  const branch = await db.branch.findFirst({
    where: { id: branchId, companyId: employee.companyId },
    select: { id: true },
  });
  if (!branch) return fail(404, "Sucursal no válida");
  if (scope.supervisorBranchId !== undefined && branch.id !== scope.supervisorBranchId) {
    return fail(403, OTHER_BRANCH);
  }

  return db.$transaction(async (tx): Promise<CorrectionResult> => {
    await lockEmployeeMarks(tx, employeeId);
    const marks = await loadMarksAround(
      tx,
      { companyId: employee.companyId, employeeId },
      input.recordedAt
    );
    const rejection = checkCorrection({
      marks,
      change: { id: "new", type: input.type, recordedAt: input.recordedAt },
      now,
    });
    if (rejection) return fail(422, rejection);

    const record = await tx.attendanceRecord.create({
      data: {
        companyId: employee.companyId,
        branchId,
        employeeId,
        type: input.type,
        recordedAt: input.recordedAt,
        validationStatus: "SUCCESS",
        isManual: true,
        manualBy: author.userId,
        deviceInfo: "manual-correction",
      },
    });
    await tx.attendanceCorrection.create({
      data: history("ADD", author, input.reason, now, record, null),
    });
    return { ok: true, record, previous: null };
  });
}

/** An active mark the author may change, or the reason why not. */
async function findCorrectableMark(
  db: PrismaClient,
  author: CorrectionAuthor,
  id: string
): Promise<{ ok: true; record: AttendanceRecord } | Failure> {
  const markId = stringToBigintSafe(id);
  if (markId === null) return fail(404, NOT_FOUND);
  const scope = await resolveAttendanceScope(db, author);
  const record = await db.attendanceRecord.findFirst({
    where: { id: markId, ...scope.companyFilter, ...ACTIVE_MARKS },
  });
  if (!record) return fail(404, NOT_FOUND);
  if (scope.supervisorBranchId !== undefined) {
    const ownStaff = await db.employee.findFirst({
      where: { id: record.employeeId, branchId: scope.supervisorBranchId, ...scope.companyFilter },
      select: { id: true },
    });
    if (!ownStaff) return fail(404, NOT_FOUND);
    if (record.branchId !== scope.supervisorBranchId) return fail(403, OTHER_BRANCH);
  }
  return { ok: true, record };
}

/**
 * Locks the employee and reads the mark again: another request may have changed
 * or annulled it since it was authorized.
 */
async function lockAndReload(
  tx: Prisma.TransactionClient,
  found: AttendanceRecord
): Promise<AttendanceRecord | null> {
  await lockEmployeeMarks(tx, found.employeeId);
  const current = await tx.attendanceRecord.findFirst({
    where: { id: found.id, companyId: found.companyId, ...ACTIVE_MARKS },
  });
  // Copied because the update must not change what is kept as previous value.
  return current ? { ...current } : null;
}

export async function editMark(
  db: PrismaClient,
  author: CorrectionAuthor,
  id: string,
  input: {
    recordedAt: Date;
    notes?: string | null;
    reason: string;
    /** Explicit acceptance of a mark that failed validation, so that it counts. */
    countTowardHours?: boolean;
  },
  now: Date = new Date()
): Promise<CorrectionResult> {
  const invalid = checkRequest(author, input.reason);
  if (invalid) return invalid;
  if (Number.isNaN(input.recordedAt.getTime())) return fail(400, "Datos inválidos");
  const found = await findCorrectableMark(db, author, id);
  if (!found.ok) return found;

  return db.$transaction(async (tx): Promise<CorrectionResult> => {
    const previous = await lockAndReload(tx, found.record);
    if (!previous) return fail(404, NOT_FOUND);
    const computable = isComputableMark(previous);
    const accepting = !computable && input.countTowardHours === true;
    // Forms send whole minutes: the same minute means the time was not touched.
    const sameTime = minutesBetween(previous.recordedAt, input.recordedAt) === 0;
    const recordedAt = sameTime ? previous.recordedAt : input.recordedAt;
    if (!sameTime && recordedAt.getTime() > now.getTime()) {
      return fail(422, "No se permiten horas futuras.");
    }
    // A mark that will not count cannot break the sequence.
    if (accepting || (computable && !sameTime)) {
      const marks = await loadMarksAround(
        tx,
        { companyId: previous.companyId, employeeId: previous.employeeId },
        previous.recordedAt,
        recordedAt
      );
      const rejection = checkCorrection({
        marks,
        change: { id: bigintToString(previous.id), type: previous.type, recordedAt },
        now,
      });
      if (rejection) return fail(422, rejection);
    }

    const record = await tx.attendanceRecord.update({
      where: { id: previous.id },
      data: {
        recordedAt,
        notes: input.notes === undefined ? previous.notes : input.notes,
        isManual: true,
        manualBy: author.userId,
        ...(accepting ? { validatedAt: now, validatedBy: author.userId } : {}),
      },
    });
    await tx.attendanceCorrection.create({
      data: history(accepting ? "VALIDATE" : "EDIT", author, input.reason, now, record, previous),
    });
    return { ok: true, record, previous };
  });
}

/** Always allowed with a reason: the mark stops computing but is kept. */
export async function annulMark(
  db: PrismaClient,
  author: CorrectionAuthor,
  id: string,
  reason: string,
  now: Date = new Date()
): Promise<CorrectionResult> {
  const invalid = checkRequest(author, reason);
  if (invalid) return invalid;
  const found = await findCorrectableMark(db, author, id);
  if (!found.ok) return found;

  return db.$transaction(async (tx): Promise<CorrectionResult> => {
    const previous = await lockAndReload(tx, found.record);
    if (!previous) return fail(404, NOT_FOUND);
    const record = await tx.attendanceRecord.update({
      where: { id: previous.id },
      data: { annulledAt: now, annulledBy: author.userId, annulmentReason: reason.trim() },
    });
    await tx.attendanceCorrection.create({
      data: history("ANNUL", author, reason, now, record, previous),
    });
    return { ok: true, record, previous };
  });
}
