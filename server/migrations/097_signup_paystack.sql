-- Paystack for Finder program checkout (card + Airtel Money).
ALTER TABLE signups
  ADD COLUMN IF NOT EXISTS payment_provider VARCHAR(20);

CREATE UNIQUE INDEX IF NOT EXISTS idx_signups_paystack_ref
  ON signups (checkout_request_id)
  WHERE payment_provider = 'paystack' AND checkout_request_id IS NOT NULL;
