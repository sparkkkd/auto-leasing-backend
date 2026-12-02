-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "previousState" JSONB,
ADD COLUMN     "summary" JSONB;
