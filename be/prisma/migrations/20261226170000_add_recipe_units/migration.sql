-- AlterTable: kitchen units per item, and enough decimals for a single slice or pinch
ALTER TABLE "InventoryItem" ADD COLUMN "unitConversions" JSONB NOT NULL DEFAULT '[]',
ALTER COLUMN "quantity" SET DATA TYPE DECIMAL(16,6);

-- AlterTable
ALTER TABLE "RecipeIngredient" ADD COLUMN "unit" TEXT;
