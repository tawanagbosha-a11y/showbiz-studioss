-- AlterTable
ALTER TABLE "quote_items" ADD COLUMN     "code" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "quotes" ADD COLUMN     "country" CHAR(2) NOT NULL,
ADD COLUMN     "depositMinor" INTEGER NOT NULL,
ADD COLUMN     "industry" "Industry",
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "publicToken" TEXT NOT NULL,
ADD COLUMN     "revisionLimit" INTEGER,
ADD COLUMN     "rush" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "unpricedServices" TEXT[];

-- AlterTable
ALTER TABLE "rates" ADD COLUMN     "allowQuantity" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "maxQuantity" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "percentBps" INTEGER,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "quotes_publicToken_key" ON "quotes"("publicToken");

