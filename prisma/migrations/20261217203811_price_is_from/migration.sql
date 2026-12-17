-- AlterTable
ALTER TABLE "rates" ADD COLUMN     "priceIsFrom" BOOLEAN NOT NULL DEFAULT false;

UPDATE "rates" SET "priceIsFrom" = true WHERE "code" = 'video-editing';
