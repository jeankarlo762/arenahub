-- CreateTable
CREATE TABLE "BarProductPhoto" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "unitId" TEXT,
    "productId" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BarProductPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BarProductPhoto_productId_key" ON "BarProductPhoto"("productId");

-- CreateIndex
CREATE INDEX "BarProductPhoto_tenantId_idx" ON "BarProductPhoto"("tenantId");

-- CreateIndex
CREATE INDEX "BarProductPhoto_unitId_idx" ON "BarProductPhoto"("unitId");

-- AddForeignKey
ALTER TABLE "BarProductPhoto" ADD CONSTRAINT "BarProductPhoto_productId_fkey" FOREIGN KEY ("productId") REFERENCES "BarProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;
