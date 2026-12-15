-- Expenses (new table) and the shop's GST number (new column with a default).
-- Additive only: nothing existing changes.
ALTER TABLE "Shop" ADD COLUMN IF NOT EXISTS "gstin" TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "Expense" (
    "id" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "spentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Expense_shopId_spentAt_idx" ON "Expense"("shopId", "spentAt");
DO $$ BEGIN
  ALTER TABLE "Expense" ADD CONSTRAINT "Expense_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
