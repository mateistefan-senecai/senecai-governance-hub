-- Password resets: a one-time link to set a new password, valid for an hour.
-- Like "User", a reset is global identity, not tenant data. Row-level
-- security shows a reset only to a transaction that carries its token hash
-- (app.reset_token, when the link is opened) or its user id
-- (app.reset_user, set by the app after it has identified the user, to
-- count recent requests and to cancel the other links once one is used).

-- CreateTable
CREATE TABLE "PasswordReset" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordReset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PasswordReset_tokenHash_key" ON "PasswordReset"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordReset_userId_createdAt_idx" ON "PasswordReset"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "PasswordReset" ADD CONSTRAINT "PasswordReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "PasswordReset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PasswordReset" FORCE ROW LEVEL SECURITY;
CREATE POLICY password_reset_insert ON "PasswordReset" FOR INSERT WITH CHECK ("usedAt" IS NULL);
CREATE POLICY password_reset_read ON "PasswordReset" FOR SELECT USING (
  "tokenHash" = NULLIF(current_setting('app.reset_token', true), '')
  OR "userId" = NULLIF(current_setting('app.reset_user', true), '')
);
CREATE POLICY password_reset_update ON "PasswordReset" FOR UPDATE
  USING (
    "tokenHash" = NULLIF(current_setting('app.reset_token', true), '')
    OR "userId" = NULLIF(current_setting('app.reset_user', true), '')
  )
  WITH CHECK ("userId" = NULLIF(current_setting('app.reset_user', true), ''));
GRANT SELECT, INSERT, UPDATE ON "PasswordReset" TO hub_app;
