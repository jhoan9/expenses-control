-- Migration 016: Increase decimal precision to 8 for quantity columns in positions
ALTER TABLE positions ALTER COLUMN quantity TYPE numeric(18,8);
ALTER TABLE positions ALTER COLUMN remaining_quantity TYPE numeric(18,8);
ALTER TABLE positions ALTER COLUMN unit_price TYPE numeric(18,8);
ALTER TABLE positions ALTER COLUMN commission TYPE numeric(18,8);
ALTER TABLE positions ALTER COLUMN total_cost TYPE numeric(18,8);

-- Also increase precision for related monetary columns
ALTER TABLE income ALTER COLUMN amount TYPE numeric(18,8);
ALTER TABLE expenses ALTER COLUMN amount TYPE numeric(18,8);
ALTER TABLE account_movements ALTER COLUMN amount TYPE numeric(18,8);
ALTER TABLE account_movements ALTER COLUMN balance_before TYPE numeric(18,8);
ALTER TABLE account_movements ALTER COLUMN balance_after TYPE numeric(18,8);
ALTER TABLE budget_items ALTER COLUMN amount TYPE numeric(18,8);
ALTER TABLE third_party_movements ALTER COLUMN amount TYPE numeric(18,8);
ALTER TABLE accounts ALTER COLUMN balance TYPE numeric(18,8);
ALTER TABLE accounts ALTER COLUMN credit_limit TYPE numeric(18,8);
