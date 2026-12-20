-- AlterTable
ALTER TABLE "deal_investors" ADD COLUMN     "investorMarkup" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "investorMarkupPercent" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "investorMonthlyPayment" DECIMAL(65,30) NOT NULL DEFAULT 0,
ADD COLUMN     "investorTotalReturn" DECIMAL(65,30) NOT NULL DEFAULT 0;
