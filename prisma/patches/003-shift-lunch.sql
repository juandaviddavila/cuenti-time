-- Lunch break per shift. Only adds columns with defaults: existing shifts keep
-- working without lunch control. Safe to run before the new code and twice.

ALTER TABLE "Shift"
  ADD COLUMN IF NOT EXISTS "lunchMode" TEXT,
  ADD COLUMN IF NOT EXISTS "lunchStart" TEXT,
  ADD COLUMN IF NOT EXISTS "lunchEnd" TEXT,
  ADD COLUMN IF NOT EXISTS "lunchAltStart" TEXT,
  ADD COLUMN IF NOT EXISTS "lunchAltEnd" TEXT,
  ADD COLUMN IF NOT EXISTS "lunchReturnTolerance" INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS "lunchEarlyTolerance" INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS "lunchRequired" BOOLEAN NOT NULL DEFAULT false;
