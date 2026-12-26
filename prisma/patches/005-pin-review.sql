-- Answer of whoever reviews the photo of a mark made with a PIN. Only adds a
-- nullable column: safe to run before the new code is deployed, and twice.

ALTER TABLE "AttendancePinEvidence" ADD COLUMN IF NOT EXISTS "samePerson" BOOLEAN;
