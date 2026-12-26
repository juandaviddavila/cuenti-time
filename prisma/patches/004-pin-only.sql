-- Lets an administrator allow an employee to mark with the PIN alone. Only adds a
-- column with a default: safe to run before the new code is deployed, and twice.

ALTER TABLE "EmployeePin" ADD COLUMN IF NOT EXISTS "pinOnly" BOOLEAN NOT NULL DEFAULT false;
