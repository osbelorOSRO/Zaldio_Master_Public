ALTER TABLE sales_record
  ADD COLUMN IF NOT EXISTS seller_user_id integer NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'fk_sale_record_seller_user'
  ) THEN
    ALTER TABLE sales_record
      ADD CONSTRAINT fk_sale_record_seller_user
      FOREIGN KEY (seller_user_id)
      REFERENCES usuarios(id)
      ON DELETE SET NULL
      ON UPDATE NO ACTION;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_sale_record_seller_user
  ON sales_record(seller_user_id);
