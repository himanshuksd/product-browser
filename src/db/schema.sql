-- Create products table
CREATE TABLE IF NOT EXISTS products (
  id          BIGSERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  category    TEXT NOT NULL,
  price       NUMERIC(10, 2) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Composite index for cursor pagination (newest first)
-- This is the key index that makes pagination fast
-- Without this, PostgreSQL scans all 200,000 rows every time
CREATE INDEX IF NOT EXISTS idx_products_cursor
  ON products (created_at DESC, id DESC);

-- Index for category filtering
-- Without this, filtering by category is slow on 200k rows
CREATE INDEX IF NOT EXISTS idx_products_category
  ON products (category);

-- Composite index for category + cursor (used when both filter + paginate)
CREATE INDEX IF NOT EXISTS idx_products_category_cursor
  ON products (category, created_at DESC, id DESC);
