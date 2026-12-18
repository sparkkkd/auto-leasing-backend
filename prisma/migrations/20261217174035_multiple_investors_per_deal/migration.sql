/*
  Warnings:

  - You are about to drop the column `investorFirstPaymentDate` on the `deals` table. All the data in the column will be lost.
  - You are about to drop the column `investorId` on the `deals` table. All the data in the column will be lost.
  - You are about to drop the column `investorTotalAmount` on the `deals` table. All the data in the column will be lost.
  - You are about to drop the column `name` on the `investors` table. All the data in the column will be lost.
  - Made the column `middleName` on table `clients` required. This step will fail if there are existing NULL values in that column.
  - Added the required column `address` to the `investors` table without a default value. This is not possible if the table is not empty.
  - Added the required column `birthDate` to the `investors` table without a default value. This is not possible if the table is not empty.
  - Added the required column `firstName` to the `investors` table without a default value. This is not possible if the table is not empty.
  - Added the required column `lastName` to the `investors` table without a default value. This is not possible if the table is not empty.
  - Added the required column `middleName` to the `investors` table without a default value. This is not possible if the table is not empty.
  - Added the required column `passportCode` to the `investors` table without a default value. This is not possible if the table is not empty.
  - Added the required column `passportData` to the `investors` table without a default value. This is not possible if the table is not empty.
  - Added the required column `passportIssueDate` to the `investors` table without a default value. This is not possible if the table is not empty.
  - Added the required column `passportIssuer` to the `investors` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "deals" DROP CONSTRAINT "deals_investorId_fkey";

-- AlterTable
ALTER TABLE "clients" ALTER COLUMN "middleName" SET NOT NULL;

-- AlterTable
ALTER TABLE "deals" DROP COLUMN "investorFirstPaymentDate",
DROP COLUMN "investorId",
DROP COLUMN "investorTotalAmount";

-- AlterTable
ALTER TABLE "investors" DROP COLUMN "name",
ADD COLUMN     "address" TEXT NOT NULL,
ADD COLUMN     "birthDate" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "firstName" TEXT NOT NULL,
ADD COLUMN     "lastName" TEXT NOT NULL,
ADD COLUMN     "middleName" TEXT NOT NULL,
ADD COLUMN     "passportCode" TEXT NOT NULL,
ADD COLUMN     "passportData" TEXT NOT NULL,
ADD COLUMN     "passportIssueDate" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "passportIssuer" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "deal_investors" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "investorId" TEXT NOT NULL,
    "investorTotalAmount" DECIMAL(12,2) NOT NULL,
    "investorFirstPaymentDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deal_investors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "deal_investors_dealId_investorId_key" ON "deal_investors"("dealId", "investorId");

-- AddForeignKey
ALTER TABLE "deal_investors" ADD CONSTRAINT "deal_investors_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_investors" ADD CONSTRAINT "deal_investors_investorId_fkey" FOREIGN KEY ("investorId") REFERENCES "investors"("id") ON DELETE CASCADE ON UPDATE CASCADE;
