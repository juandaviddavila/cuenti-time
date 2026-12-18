-- PIN confirmation of a doubtful face. Only adds tables: safe to run before the
-- new code is deployed, and safe to run twice.

CREATE TABLE IF NOT EXISTS "EmployeePin" (
  "id" BIGSERIAL PRIMARY KEY,
  "companyId" BIGINT NOT NULL,
  "employeeId" BIGINT NOT NULL,
  "pinHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmployeePin_employeeId_fkey" FOREIGN KEY ("employeeId")
    REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "EmployeePin_employeeId_key" ON "EmployeePin"("employeeId");
CREATE UNIQUE INDEX IF NOT EXISTS "EmployeePin_companyId_pinHash_key" ON "EmployeePin"("companyId", "pinHash");

CREATE TABLE IF NOT EXISTS "AttendancePinEvidence" (
  "id" BIGSERIAL PRIMARY KEY,
  "attendanceId" BIGINT NOT NULL,
  "photo" TEXT NOT NULL,
  "distance" DOUBLE PRECISION NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AttendancePinEvidence_attendanceId_fkey" FOREIGN KEY ("attendanceId")
    REFERENCES "AttendanceRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "AttendancePinEvidence_attendanceId_key" ON "AttendancePinEvidence"("attendanceId");
