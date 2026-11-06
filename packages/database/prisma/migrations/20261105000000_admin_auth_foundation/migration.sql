-- AlterEnum
ALTER TYPE "StaffRole" ADD VALUE 'Owner';

-- AlterTable
ALTER TABLE "StaffMember" ADD COLUMN     "authUserId" TEXT,
ADD COLUMN     "personId" TEXT,
ALTER COLUMN "privyUserId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "AdminPerson" (
    "id" TEXT NOT NULL,
    "status" "StaffStatus" NOT NULL DEFAULT 'Active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminPerson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuthUser" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminAuthUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuthSession" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "AdminAuthSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuthAccount" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminAuthAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuthVerification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminAuthVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuthTwoFactor" (
    "id" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "backupCodes" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "failedVerificationCount" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),

    CONSTRAINT "AdminAuthTwoFactor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuthRateLimit" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "lastRequest" BIGINT NOT NULL,

    CONSTRAINT "AdminAuthRateLimit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminInvitation" (
    "id" TEXT NOT NULL,
    "authUserId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminBootstrap" (
    "id" INTEGER NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminBootstrap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuthAudit" (
    "id" TEXT NOT NULL,
    "authUserId" TEXT,
    "action" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAuthAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdminAuthUser_email_key" ON "AdminAuthUser"("email");

-- CreateIndex
CREATE UNIQUE INDEX "AdminAuthSession_token_key" ON "AdminAuthSession"("token");

-- CreateIndex
CREATE INDEX "AdminAuthSession_userId_idx" ON "AdminAuthSession"("userId");

-- CreateIndex
CREATE INDEX "AdminAuthAccount_userId_idx" ON "AdminAuthAccount"("userId");

-- CreateIndex
CREATE INDEX "AdminAuthVerification_identifier_idx" ON "AdminAuthVerification"("identifier");

-- CreateIndex
CREATE INDEX "AdminAuthTwoFactor_userId_idx" ON "AdminAuthTwoFactor"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "AdminAuthRateLimit_key_key" ON "AdminAuthRateLimit"("key");

-- CreateIndex
CREATE UNIQUE INDEX "AdminInvitation_authUserId_key" ON "AdminInvitation"("authUserId");

-- CreateIndex
CREATE UNIQUE INDEX "AdminInvitation_tokenHash_key" ON "AdminInvitation"("tokenHash");

-- CreateIndex
CREATE INDEX "AdminAuthAudit_authUserId_createdAt_idx" ON "AdminAuthAudit"("authUserId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StaffMember_authUserId_key" ON "StaffMember"("authUserId");

-- CreateIndex
CREATE INDEX "StaffMember_personId_idx" ON "StaffMember"("personId");

-- AddForeignKey
ALTER TABLE "StaffMember" ADD CONSTRAINT "StaffMember_authUserId_fkey" FOREIGN KEY ("authUserId") REFERENCES "AdminAuthUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffMember" ADD CONSTRAINT "StaffMember_personId_fkey" FOREIGN KEY ("personId") REFERENCES "AdminPerson"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAuthSession" ADD CONSTRAINT "AdminAuthSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AdminAuthUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAuthAccount" ADD CONSTRAINT "AdminAuthAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AdminAuthUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAuthTwoFactor" ADD CONSTRAINT "AdminAuthTwoFactor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AdminAuthUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Existing decisions retain their account FKs. New enforced decisions also
-- compare the stable human identity, so two Owner accounts cannot checker each other.
CREATE FUNCTION "fdo_admin_person_maker_checker"() RETURNS trigger AS $$
DECLARE actor_person TEXT;
DECLARE preparer_person TEXT;
BEGIN
  IF NEW."separationMode" = 'enforced' AND NEW."kind" IN ('Approve', 'Reject') THEN
    SELECT "personId" INTO actor_person FROM "StaffMember" WHERE id = NEW."actorStaffId";
    SELECT "personId" INTO preparer_person FROM "StaffMember" WHERE id = NEW."preparedByStaffId";
    IF actor_person IS NULL OR preparer_person IS NULL OR actor_person = preparer_person THEN
      RAISE EXCEPTION 'admin_person_maker_checker';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "KybDecision_admin_person_maker_checker"
BEFORE INSERT ON "KybDecision" FOR EACH ROW
EXECUTE FUNCTION "fdo_admin_person_maker_checker"();

CREATE FUNCTION "fdo_admin_identity_immutable"() RETURNS trigger AS $$
BEGIN
  IF OLD."personId" IS NOT NULL AND NEW."personId" IS DISTINCT FROM OLD."personId" THEN
    RAISE EXCEPTION 'admin_person_immutable';
  END IF;
  IF OLD."authUserId" IS NOT NULL AND NEW."authUserId" IS DISTINCT FROM OLD."authUserId" THEN
    RAISE EXCEPTION 'admin_auth_user_immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "StaffMember_admin_identity_immutable"
BEFORE UPDATE OF "personId", "authUserId" ON "StaffMember" FOR EACH ROW
EXECUTE FUNCTION "fdo_admin_identity_immutable"();

CREATE FUNCTION "fdo_admin_person_id_immutable"() RETURNS trigger AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'admin_person_id_immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "AdminPerson_id_immutable"
BEFORE UPDATE OF id ON "AdminPerson" FOR EACH ROW
EXECUTE FUNCTION "fdo_admin_person_id_immutable"();

CREATE TRIGGER "AdminAuthAudit_append_only"
BEFORE UPDATE OR DELETE ON "AdminAuthAudit" FOR EACH ROW
EXECUTE FUNCTION "fdo_reject_mutation"();

-- AddForeignKey
ALTER TABLE "AdminInvitation" ADD CONSTRAINT "AdminInvitation_authUserId_fkey" FOREIGN KEY ("authUserId") REFERENCES "AdminAuthUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
