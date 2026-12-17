-- AlterEnum
ALTER TYPE "LoginTokenPurpose" ADD VALUE 'ADMIN_SETUP';

-- AlterEnum
ALTER TYPE "ProjectStatus" ADD VALUE 'DEPOSIT_PAID';

-- AlterTable
ALTER TABLE "reviews" ADD COLUMN     "featuredAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "ip" TEXT,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'CLIENT';

