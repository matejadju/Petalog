-- CreateTable
CREATE TABLE "WeightMeasurement" (
    "id" SERIAL NOT NULL,
    "animalId" INTEGER NOT NULL,
    "recordedById" INTEGER NOT NULL,
    "weightKg" DECIMAL(12,2) NOT NULL,
    "measuredOn" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeightMeasurement_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WeightMeasurement_weightKg_check" CHECK ("weightKg" > 0)
);

-- CreateIndex
CREATE INDEX "WeightMeasurement_animalId_measuredOn_createdAt_id_idx" ON "WeightMeasurement"("animalId", "measuredOn", "createdAt", "id");

-- AddForeignKey
ALTER TABLE "WeightMeasurement" ADD CONSTRAINT "WeightMeasurement_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeightMeasurement" ADD CONSTRAINT "WeightMeasurement_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
