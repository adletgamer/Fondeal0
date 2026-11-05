-- CreateTable
CREATE TABLE "CrmLeadContact" (
    "id" TEXT NOT NULL,
    "contactRef" TEXT NOT NULL,
    "fullName" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "roleTitle" TEXT,
    "preferredChannel" TEXT,
    "doNotContact" BOOLEAN NOT NULL DEFAULT false,
    "retentionUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrmLeadContact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CrmLeadContact_contactRef_key" ON "CrmLeadContact"("contactRef");

-- CreateIndex
CREATE INDEX "CrmLeadContact_retentionUntil_idx" ON "CrmLeadContact"("retentionUntil");

-- CreateIndex
CREATE INDEX "CrmLeadContact_doNotContact_idx" ON "CrmLeadContact"("doNotContact");
