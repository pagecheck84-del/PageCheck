CREATE TABLE "proof_assets" (
    "id" SERIAL NOT NULL,
    "review_id" INTEGER NOT NULL,
    "uploaded_by_id" INTEGER NOT NULL,
    "verified_by_id" INTEGER,
    "storage_key" VARCHAR(512) NOT NULL,
    "mime_type" VARCHAR(64) NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "verification_state" VARCHAR(32) NOT NULL DEFAULT 'pending',
    "scan_state" VARCHAR(32) NOT NULL DEFAULT 'not_scanned',
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proof_assets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "proof_assets_byte_size_check" CHECK ("byte_size" BETWEEN 1 AND 4194304),
    CONSTRAINT "proof_assets_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT "proof_assets_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT "proof_assets_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);

CREATE UNIQUE INDEX "proof_assets_storage_key_key" ON "proof_assets"("storage_key");
CREATE INDEX "proof_assets_review_id_created_at_index" ON "proof_assets"("review_id", "created_at");
