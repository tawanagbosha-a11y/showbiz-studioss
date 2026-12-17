-- CreateEnum
CREATE TYPE "FileDecision" AS ENUM ('APPROVED', 'CHANGES_REQUESTED');

-- AlterEnum
ALTER TYPE "LoginTokenPurpose" ADD VALUE 'RESET';

-- AlterTable
ALTER TABLE "files" ADD COLUMN     "decidedAt" TIMESTAMP(3),
ADD COLUMN     "decision" "FileDecision";

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "briefSubmittedAt" TIMESTAMP(3),
ADD COLUMN     "serviceSlugs" TEXT[];

-- AlterTable
ALTER TABLE "reviews" ADD COLUMN     "displayName" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "failedLogins" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lockedUntil" TIMESTAMP(3),
ADD COLUMN     "passwordChangedAt" TIMESTAMP(3),
ADD COLUMN     "recoveryCodeHashes" TEXT[],
ADD COLUMN     "twoFactorEnabledAt" TIMESTAMP(3);

