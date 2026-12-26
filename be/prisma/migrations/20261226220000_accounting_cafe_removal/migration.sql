-- Still checked straight away by default. Removing a whole cafe can postpone the checks to the end
-- (SET CONSTRAINTS ALL DEFERRED), by when the linked rows are gone as well.
ALTER TABLE "JournalEntry" ALTER CONSTRAINT "JournalEntry_branchId_fkey" DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE "JournalEntry" ALTER CONSTRAINT "JournalEntry_reversesId_fkey" DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE "JournalLine" ALTER CONSTRAINT "JournalLine_accountId_tenantId_fkey" DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE "JournalLine" ALTER CONSTRAINT "JournalLine_supplierId_fkey" DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE "CashCount" ALTER CONSTRAINT "CashCount_branchId_fkey" DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE "CashCount" ALTER CONSTRAINT "CashCount_accountId_tenantId_fkey" DEFERRABLE INITIALLY IMMEDIATE;
