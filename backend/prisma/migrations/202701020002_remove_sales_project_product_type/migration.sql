-- Consolidate Product Category and legacy Product Type into one field.
UPDATE sales_projects
SET category = COALESCE(NULLIF(BTRIM(category), ''), NULLIF(BTRIM("productType"), ''))
WHERE "productType" IS NOT NULL;

ALTER TABLE sales_projects DROP COLUMN "productType";
