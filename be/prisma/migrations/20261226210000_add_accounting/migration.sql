-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE');

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "billNumber" TEXT,
ADD COLUMN     "vatAmount" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "InventoryItem" ALTER COLUMN "unitCost" SET DATA TYPE DECIMAL(14,4);

-- AlterTable
ALTER TABLE "Purchase" ADD COLUMN     "billNumber" TEXT,
ADD COLUMN     "paymentMethod" "PaymentMethod",
ADD COLUMN     "vatAmount" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Supplier" ADD COLUMN     "panNumber" TEXT;

-- CreateTable
CREATE TABLE "AccountingSettings" (
    "tenantId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "vatFrom" DATE,
    "panNumber" TEXT,
    "fiscalMonth" INTEGER NOT NULL DEFAULT 7,
    "fiscalDay" INTEGER NOT NULL DEFAULT 17,
    "lockedThrough" DATE,
    "nextNumber" INTEGER NOT NULL DEFAULT 1,
    "syncedTo" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountingSettings_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "AccountType" NOT NULL,
    "systemKey" TEXT,
    "category" TEXT,
    "isMoney" BOOLEAN NOT NULL DEFAULT false,
    "costOfSales" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalEntry" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "type" TEXT NOT NULL,
    "sourceId" TEXT,
    "memo" TEXT NOT NULL,
    "fingerprint" TEXT,
    "reversesId" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalLine" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "supplierId" TEXT,
    "debit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "credit" DECIMAL(14,2) NOT NULL DEFAULT 0,

    CONSTRAINT "JournalLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "quantity" DECIMAL(16,6) NOT NULL,
    "value" DECIMAL(14,2) NOT NULL,
    "source" TEXT NOT NULL,
    "sourceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashCount" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "expected" DECIMAL(14,2) NOT NULL,
    "counted" DECIMAL(14,2) NOT NULL,
    "note" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashCount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Account_id_tenantId_key" ON "Account"("id", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Account_tenantId_code_key" ON "Account"("tenantId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Account_tenantId_systemKey_key" ON "Account"("tenantId", "systemKey");

-- CreateIndex
CREATE UNIQUE INDEX "Account_tenantId_category_key" ON "Account"("tenantId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "JournalEntry_reversesId_key" ON "JournalEntry"("reversesId");

-- CreateIndex
CREATE INDEX "JournalEntry_tenantId_date_idx" ON "JournalEntry"("tenantId", "date");

-- CreateIndex
CREATE INDEX "JournalEntry_tenantId_type_sourceId_idx" ON "JournalEntry"("tenantId", "type", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "JournalEntry_id_tenantId_key" ON "JournalEntry"("id", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "JournalEntry_tenantId_number_key" ON "JournalEntry"("tenantId", "number");

-- CreateIndex
CREATE INDEX "JournalLine_entryId_idx" ON "JournalLine"("entryId");

-- CreateIndex
CREATE INDEX "JournalLine_tenantId_accountId_idx" ON "JournalLine"("tenantId", "accountId");

-- CreateIndex
CREATE INDEX "JournalLine_supplierId_idx" ON "JournalLine"("supplierId");

-- CreateIndex
CREATE INDEX "StockMovement_tenantId_createdAt_idx" ON "StockMovement"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_tenantId_source_sourceId_idx" ON "StockMovement"("tenantId", "source", "sourceId");

-- CreateIndex
CREATE INDEX "CashCount_tenantId_createdAt_idx" ON "CashCount"("tenantId", "createdAt");

-- AddForeignKey
ALTER TABLE "AccountingSettings" ADD CONSTRAINT "AccountingSettings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_reversesId_fkey" FOREIGN KEY ("reversesId") REFERENCES "JournalEntry"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_entryId_tenantId_fkey" FOREIGN KEY ("entryId", "tenantId") REFERENCES "JournalEntry"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_accountId_tenantId_fkey" FOREIGN KEY ("accountId", "tenantId") REFERENCES "Account"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashCount" ADD CONSTRAINT "CashCount_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashCount" ADD CONSTRAINT "CashCount_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashCount" ADD CONSTRAINT "CashCount_accountId_tenantId_fkey" FOREIGN KEY ("accountId", "tenantId") REFERENCES "Account"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;


-- Each line is one side of an entry: a debit or a credit, never both and never negative.
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_one_side" CHECK ("debit" >= 0 AND "credit" >= 0 AND ("debit" > 0) <> ("credit" > 0));

-- An entry must balance when its transaction commits.
CREATE FUNCTION journal_check_balance() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    entry TEXT;
    difference NUMERIC;
BEGIN
    entry := CASE TG_TABLE_NAME WHEN 'JournalEntry' THEN to_jsonb(NEW)->>'id' ELSE to_jsonb(NEW)->>'entryId' END;
    SELECT SUM("debit" - "credit") INTO difference FROM "JournalLine" WHERE "entryId" = entry;
    IF difference IS DISTINCT FROM 0 THEN
        RAISE EXCEPTION 'Journal entry % does not balance (difference %)', entry, difference;
    END IF;
    RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "JournalLine_balance" AFTER INSERT ON "JournalLine" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION journal_check_balance();
CREATE CONSTRAINT TRIGGER "JournalEntry_balance" AFTER INSERT ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION journal_check_balance();

-- Posted entries are permanent. Only deleting the whole cafe (a cascade, so depth > 1) removes them.
CREATE FUNCTION journal_is_permanent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'Posted journal entries cannot be changed or deleted. Reverse them instead.';
END $$;
CREATE TRIGGER "JournalEntry_permanent" BEFORE UPDATE OR DELETE ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION journal_is_permanent();
CREATE TRIGGER "JournalLine_permanent" BEFORE UPDATE OR DELETE ON "JournalLine" FOR EACH ROW EXECUTE FUNCTION journal_is_permanent();

-- Records what every stock change was worth, whichever code (or person) made it.
-- The app names the cause first with set_config('app.stock_ref', 'SALE:<order id>', true).
CREATE FUNCTION stock_log_movement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    item "InventoryItem";
    ref TEXT := COALESCE(current_setting('app.stock_ref', true), '');
    quantity_change NUMERIC := 0;
    value_change NUMERIC := 0;
BEGIN
    IF TG_OP <> 'INSERT' THEN
        item := OLD;
        quantity_change := -OLD."quantity";
        value_change := -ROUND(OLD."quantity" * OLD."unitCost", 2);
    END IF;
    IF TG_OP <> 'DELETE' THEN
        item := NEW;
        quantity_change := quantity_change + NEW."quantity";
        value_change := value_change + ROUND(NEW."quantity" * NEW."unitCost", 2);
    -- Deleting the whole cafe: there are no books left to write to.
    ELSIF NOT EXISTS (SELECT 1 FROM "Tenant" WHERE "id" = OLD."tenantId") THEN
        RETURN NULL;
    END IF;
    IF quantity_change = 0 AND value_change = 0 THEN RETURN NULL; END IF;
    INSERT INTO "StockMovement" ("id", "tenantId", "branchId", "itemId", "itemName", "quantity", "value", "source", "sourceId", "createdAt")
    VALUES (
        gen_random_uuid()::text, item."tenantId", item."branchId", item."id", item."name", quantity_change, value_change,
        CASE WHEN TG_OP = 'INSERT' THEN 'OPENING' WHEN ref = '' THEN 'ADJUSTMENT' ELSE split_part(ref, ':', 1) END,
        CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE NULLIF(split_part(ref, ':', 2), '') END,
        clock_timestamp() AT TIME ZONE 'UTC'
    );
    RETURN NULL;
END $$;
CREATE TRIGGER "InventoryItem_log_movement" AFTER INSERT OR DELETE OR UPDATE OF "quantity", "unitCost" ON "InventoryItem" FOR EACH ROW EXECUTE FUNCTION stock_log_movement();

-- Stock that is already on the shelves is the starting point.
INSERT INTO "StockMovement" ("id", "tenantId", "branchId", "itemId", "itemName", "quantity", "value", "source", "createdAt")
SELECT gen_random_uuid()::text, "tenantId", "branchId", "id", "name", "quantity", ROUND("quantity" * "unitCost", 2), 'OPENING', clock_timestamp() AT TIME ZONE 'UTC'
FROM "InventoryItem" WHERE "quantity" <> 0;
