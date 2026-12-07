-- CreateTable
CREATE TABLE "Shift" (
    "tenantId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "premium" BOOLEAN NOT NULL DEFAULT false,
    "price" DECIMAL(65,30),
    "promoPrice" DECIMAL(65,30),
    "promoLabel" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Shift_pkey" PRIMARY KEY ("tenantId","key")
);
