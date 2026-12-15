-- The restaurant table a dine-in order came from. Only adds a column with a
-- default; every existing order keeps its values and reads as "no table".
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "tableNo" TEXT NOT NULL DEFAULT '';
