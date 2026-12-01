-- Highlights, shared highlights and digests (ADR 0063). Expand only, no backfill: four new tables,
-- same-user composite FKs with cascade, CHECKs mirroring the contract limits, and two trigram GIN
-- indexes on the passage and the note ("In your highlights" search). A share can only pick OWN
-- highlights of ITS OWN link: `link_share_highlights` repeats `link_id` and `origin` and both
-- composite FKs include them. Received copies are deduplicated per link by a partial unique index.

-- CreateTable
CREATE TABLE "highlights" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "prefix" TEXT NOT NULL DEFAULT '',
    "suffix" TEXT NOT NULL DEFAULT '',
    "start_offset" INTEGER NOT NULL,
    "end_offset" INTEGER NOT NULL,
    "text_hash" CHAR(64) NOT NULL,
    "anchored" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "origin" VARCHAR(8) NOT NULL DEFAULT 'own',
    "from_name" VARCHAR(50),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "highlights_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "highlights_text_check" CHECK (char_length("text") BETWEEN 1 AND 2000),
    CONSTRAINT "highlights_prefix_check" CHECK (char_length("prefix") <= 32),
    CONSTRAINT "highlights_suffix_check" CHECK (char_length("suffix") <= 32),
    CONSTRAINT "highlights_note_check" CHECK ("note" IS NULL OR char_length("note") BETWEEN 1 AND 2000),
    CONSTRAINT "highlights_offsets_check" CHECK ("start_offset" >= 0 AND "start_offset" < "end_offset"),
    CONSTRAINT "highlights_text_hash_check" CHECK ("text_hash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "highlights_origin_check" CHECK ("origin" IN ('own', 'received')),
    CONSTRAINT "highlights_from_name_check" CHECK (
        "from_name" IS NULL OR ("origin" = 'received' AND char_length("from_name") BETWEEN 1 AND 50)
    )
);

-- CreateTable
CREATE TABLE "link_shares" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "token" VARCHAR(22) NOT NULL,
    "show_notes" BOOLEAN NOT NULL DEFAULT true,
    "show_name" BOOLEAN NOT NULL DEFAULT true,
    "show_digest" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "link_shares_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "link_shares_token_check" CHECK ("token" ~ '^[A-Za-z0-9_-]{22}$')
);

-- CreateTable
CREATE TABLE "link_share_highlights" (
    "share_id" UUID NOT NULL,
    "highlight_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "origin" VARCHAR(8) NOT NULL DEFAULT 'own',

    CONSTRAINT "link_share_highlights_pkey" PRIMARY KEY ("share_id","highlight_id"),
    CONSTRAINT "link_share_highlights_origin_check" CHECK ("origin" = 'own')
);

-- CreateTable
CREATE TABLE "link_digests" (
    "link_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" VARCHAR(16) NOT NULL,
    "goal" VARCHAR(200) NOT NULL DEFAULT '',
    "points" JSONB NOT NULL DEFAULT '[]',
    "quote_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "source" VARCHAR(4) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "link_digests_pkey" PRIMARY KEY ("link_id"),
    CONSTRAINT "link_digests_kind_check" CHECK (
        "kind" IN ('key-points', 'summary', 'action-steps', 'terms', 'questions', 'goal')
    ),
    CONSTRAINT "link_digests_source_check" CHECK ("source" IN ('ai', 'user')),
    CONSTRAINT "link_digests_points_check" CHECK (
        jsonb_typeof("points") = 'array' AND jsonb_array_length("points") <= 12
    ),
    -- Every point is a string of at most 500 characters (`DIGEST_LIMIT.PointMax`); the regex counts
    -- (strict, so a nested array counts as not a string) 501 = 3 x 167 characters because a regex repetition count is limited to 255.
    CONSTRAINT "link_digests_point_length_check" CHECK (
        NOT jsonb_path_exists("points", 'strict $[*] ? (@.type() != "string" || @ like_regex "^(.{167}){3}" flag "s")')
    ),
    CONSTRAINT "link_digests_quote_ids_check" CHECK (
        "quote_ids" IS NULL OR coalesce(cardinality("quote_ids"), 0) <= 12
    )
);

-- CreateIndex
CREATE UNIQUE INDEX "highlights_id_user_id_link_id_origin_key" ON "highlights"("id", "user_id", "link_id", "origin");

-- CreateIndex (raw: Prisma cannot express a partial expression index)
CREATE UNIQUE INDEX "highlights_received_text_key" ON "highlights"("user_id", "link_id", md5("text")) WHERE "origin" = 'received';

-- CreateIndex
CREATE INDEX "highlights_user_id_link_id_start_offset_idx" ON "highlights"("user_id", "link_id", "start_offset");

-- CreateIndex
CREATE INDEX "highlights_user_id_created_at_id_idx" ON "highlights"("user_id", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "highlights_text_trgm_idx" ON "highlights" USING GIN ("text" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "highlights_note_trgm_idx" ON "highlights" USING GIN ("note" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "link_shares_link_id_key" ON "link_shares"("link_id");

-- CreateIndex
CREATE UNIQUE INDEX "link_shares_token_key" ON "link_shares"("token");

-- CreateIndex
CREATE INDEX "link_shares_user_id_idx" ON "link_shares"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "link_shares_id_user_id_link_id_key" ON "link_shares"("id", "user_id", "link_id");

-- CreateIndex
CREATE INDEX "link_share_highlights_highlight_id_user_id_idx" ON "link_share_highlights"("highlight_id", "user_id");

-- CreateIndex
CREATE INDEX "link_digests_user_id_idx" ON "link_digests"("user_id");

-- AddForeignKey
ALTER TABLE "highlights" ADD CONSTRAINT "highlights_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "highlights" ADD CONSTRAINT "highlights_link_id_user_id_fkey" FOREIGN KEY ("link_id", "user_id") REFERENCES "links"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "link_shares" ADD CONSTRAINT "link_shares_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "link_shares" ADD CONSTRAINT "link_shares_link_id_user_id_fkey" FOREIGN KEY ("link_id", "user_id") REFERENCES "links"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "link_share_highlights" ADD CONSTRAINT "link_share_highlights_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "link_share_highlights" ADD CONSTRAINT "link_share_highlights_share_id_user_id_link_id_fkey" FOREIGN KEY ("share_id", "user_id", "link_id") REFERENCES "link_shares"("id", "user_id", "link_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "link_share_highlights" ADD CONSTRAINT "link_share_highlights_highlight_id_user_id_link_id_origin_fkey" FOREIGN KEY ("highlight_id", "user_id", "link_id", "origin") REFERENCES "highlights"("id", "user_id", "link_id", "origin") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "link_digests" ADD CONSTRAINT "link_digests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "link_digests" ADD CONSTRAINT "link_digests_link_id_user_id_fkey" FOREIGN KEY ("link_id", "user_id") REFERENCES "links"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;
