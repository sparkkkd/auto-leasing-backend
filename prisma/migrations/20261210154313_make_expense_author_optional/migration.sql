-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_authorId_fkey";

-- AlterTable
ALTER TABLE "Expense" ALTER COLUMN "authorId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
