-- CreateEnum
CREATE TYPE "PackageOrigin" AS ENUM ('IMPORT', 'SALE', 'RENEWAL', 'ADJUST', 'CANCEL');

-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "importedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PackageEvent" (
    "id" TEXT NOT NULL,
    "academyId" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "origin" "PackageOrigin" NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT,
    "before" JSONB,
    "after" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PackageEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PackageEvent_academyId_studentId_createdAt_idx" ON "PackageEvent"("academyId", "studentId", "createdAt");

-- CreateIndex
CREATE INDEX "PackageEvent_packageId_idx" ON "PackageEvent"("packageId");

