/*
  Warnings:

  - Added the required column `price` to the `StudentPackage` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Academy" ADD COLUMN     "brandColor" TEXT;

-- AlterTable
ALTER TABLE "ClassSession" ADD COLUMN     "restricted" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ScheduleSlot" ADD COLUMN     "restricted" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
-- Preço congelado: pacotes antigos copiam o preço atual do plano, depois vira obrigatório
ALTER TABLE "StudentPackage" ADD COLUMN "price" DECIMAL(65,30);
UPDATE "StudentPackage" sp SET "price" = p."price" FROM "Plan" p WHERE p."id" = sp."planId";
ALTER TABLE "StudentPackage" ALTER COLUMN "price" SET NOT NULL;
