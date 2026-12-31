import { query } from '../config/db.js'
import { buildCatalogSeedSql } from '../config/programCatalogSeed.js'
import { buildMemberPerksSeedSql } from '../config/memberPerksSeed.js'
import { buildPolicySeedSql } from '../config/policySeed.js'

const MIGRATIONS: { name: string; sql: string }[] = [
  {
    name: '001_guest_commerce',
    sql: `
      ALTER TABLE tickets ADD COLUMN IF NOT EXISTS phone VARCHAR(20);
      ALTER TABLE tickets ADD COLUMN IF NOT EXISTS checkout_request_id VARCHAR(100);
      ALTER TABLE tickets ADD COLUMN IF NOT EXISTS purchase_batch_id UUID;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS checkout_request_id VARCHAR(100);
      ALTER TABLE equipment_hire ADD COLUMN IF NOT EXISTS phone VARCHAR(20);
      ALTER TABLE equipment_hire ADD COLUMN IF NOT EXISTS mpesa_receipt VARCHAR(100);
      ALTER TABLE equipment_hire ADD COLUMN IF NOT EXISTS checkout_request_id VARCHAR(100);
      CREATE INDEX IF NOT EXISTS idx_tickets_batch ON tickets(purchase_batch_id);
    `,
  },
  {
    name: '002_ticket_batches',
    sql: `
      ALTER TABLE tickets ADD COLUMN IF NOT EXISTS purchase_batch_id UUID;
      CREATE INDEX IF NOT EXISTS idx_tickets_batch ON tickets(purchase_batch_id);
    `,
  },
  {
    name: '003_sponsorship_tiers',
    sql: `
      CREATE TABLE IF NOT EXISTS sponsorship_tiers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        slug VARCHAR(50) UNIQUE NOT NULL,
        name VARCHAR(200) NOT NULL,
        price_display VARCHAR(50) NOT NULL,
        benefits JSONB NOT NULL DEFAULT '[]',
        icon VARCHAR(50) DEFAULT 'Handshake',
        sort_order INT DEFAULT 0,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_sponsorship_tiers_active ON sponsorship_tiers(is_active);
      CREATE INDEX IF NOT EXISTS idx_sponsorship_tiers_sort ON sponsorship_tiers(sort_order);
      INSERT INTO sponsorship_tiers (slug, name, price_display, benefits, icon, sort_order)
      VALUES
        ('community', 'Community Partner', 'KES 50,000', '["Logo on event banners", "Social media shout-out", "2 complimentary event entries"]'::jsonb, 'Building2', 1),
        ('title', 'Title Sponsor', 'KES 150,000', '["Title naming on one flagship event", "Logo on TRFC merch", "Booth at 3 events", "Newsletter feature"]'::jsonb, 'Megaphone', 2),
        ('premier', 'Premier Partner', 'KES 300,000', '["Season-long brand presence", "Exclusive category naming rights", "Coach-led brand activation", "Priority vendor onboarding"]'::jsonb, 'Crown', 3)
      ON CONFLICT (slug) DO NOTHING;
    `,
  },
  {
    name: '004_payment_callbacks',
    sql: `
      CREATE TABLE IF NOT EXISTS payment_callbacks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        checkout_request_id VARCHAR(100) UNIQUE NOT NULL,
        mpesa_receipt_number VARCHAR(100),
        merchant_request_id VARCHAR(100),
        response_body JSONB,
        payment_status VARCHAR(20),
        created_at TIMESTAMP DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_tickets_checkout ON tickets(checkout_request_id);
    `,
  },
  {
    name: '005_gallery_hero',
    sql: `
      ALTER TABLE gallery
        ADD COLUMN IF NOT EXISTS show_on_hero BOOLEAN DEFAULT false,
        ADD COLUMN IF NOT EXISTS hero_sort_order INT DEFAULT 0;
      CREATE INDEX IF NOT EXISTS idx_gallery_hero
        ON gallery (hero_sort_order)
        WHERE show_on_hero = true;
    `,
  },
  {
    name: '006_site_typography',
    sql: `
      CREATE TABLE IF NOT EXISTS site_typography (
        id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        display_font VARCHAR(100) NOT NULL DEFAULT 'Bebas Neue',
        body_font VARCHAR(100) NOT NULL DEFAULT 'Barlow',
        condensed_font VARCHAR(100) NOT NULL DEFAULT 'Barlow Condensed',
        sans_font VARCHAR(100) NOT NULL DEFAULT 'Inter',
        updated_at TIMESTAMP DEFAULT NOW(),
        updated_by UUID REFERENCES users(id)
      );
      INSERT INTO site_typography (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
    `,
  },
  {
    name: '007_ticket_paystack',
    sql: `
      ALTER TABLE tickets ADD COLUMN IF NOT EXISTS email VARCHAR(150);
      ALTER TABLE tickets ADD COLUMN IF NOT EXISTS payment_provider VARCHAR(20);
      CREATE INDEX IF NOT EXISTS idx_tickets_email ON tickets(email);
    `,
  },
  {
    name: '008_fail_pending_paystack_tickets',
    sql: `
      UPDATE tickets
      SET payment_status = 'failed'
      WHERE payment_provider = 'paystack'
        AND payment_status = 'pending';
    `,
  },
  {
    name: '009_ticket_attendee_name',
    sql: `
      ALTER TABLE tickets ADD COLUMN IF NOT EXISTS attendee_name VARCHAR(150);
    `,
  },
  {
    name: '010_medals',
    sql: `
      CREATE TABLE IF NOT EXISTS medal_tiers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        slug VARCHAR(50) UNIQUE NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        benefits JSONB NOT NULL DEFAULT '[]',
        image_url TEXT,
        sort_order INT DEFAULT 0,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS medal_options (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tier_id UUID NOT NULL REFERENCES medal_tiers(id) ON DELETE CASCADE,
        distance_km INT NOT NULL,
        price NUMERIC(10,2) NOT NULL,
        capacity INT,
        is_active BOOLEAN DEFAULT true,
        UNIQUE (tier_id, distance_km)
      );
      CREATE TABLE IF NOT EXISTS medal_purchases (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        medal_option_id UUID NOT NULL REFERENCES medal_options(id) ON DELETE RESTRICT,
        purchase_batch_id UUID,
        buyer_name VARCHAR(150),
        phone VARCHAR(20),
        email VARCHAR(150),
        payment_provider VARCHAR(20),
        payment_status VARCHAR(20) DEFAULT 'pending',
        mpesa_receipt VARCHAR(100),
        checkout_request_id VARCHAR(100),
        created_at TIMESTAMP DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_medal_tiers_active ON medal_tiers(is_active);
      CREATE INDEX IF NOT EXISTS idx_medal_tiers_sort ON medal_tiers(sort_order);
      CREATE INDEX IF NOT EXISTS idx_medal_options_tier ON medal_options(tier_id);
      CREATE INDEX IF NOT EXISTS idx_medal_purchases_user ON medal_purchases(user_id);
      CREATE INDEX IF NOT EXISTS idx_medal_purchases_option ON medal_purchases(medal_option_id);
      CREATE INDEX IF NOT EXISTS idx_medal_purchases_batch ON medal_purchases(purchase_batch_id);
      CREATE INDEX IF NOT EXISTS idx_medal_purchases_checkout ON medal_purchases(checkout_request_id);
      CREATE INDEX IF NOT EXISTS idx_medal_purchases_email ON medal_purchases(email);
      INSERT INTO medal_tiers (slug, name, description, benefits, sort_order)
      VALUES
        ('bronze', 'Bronze', 'Start your TRFC challenge journey with the Bronze medal.', '["Official Bronze medal", "Finisher recognition", "Digital challenge badge"]'::jsonb, 1),
        ('silver', 'Silver', 'Step up with the Silver medal for dedicated distance runners.', '["Official Silver medal", "Finisher recognition", "Digital challenge badge", "Priority event updates"]'::jsonb, 2),
        ('gold', 'Gold', 'The Gold medal for runners chasing the longest challenge distances.', '["Official Gold medal", "Finisher recognition", "Digital challenge badge", "Priority event updates", "Club recognition"]'::jsonb, 3)
      ON CONFLICT (slug) DO NOTHING;
      INSERT INTO medal_options (tier_id, distance_km, price, capacity)
      SELECT t.id, v.distance_km, v.price, NULL
      FROM medal_tiers t
      JOIN (
        VALUES
          ('bronze', 10, 1500.00),
          ('bronze', 15, 2000.00),
          ('silver', 10, 2500.00),
          ('silver', 15, 3000.00),
          ('gold', 10, 4000.00),
          ('gold', 15, 5000.00)
      ) AS v(slug, distance_km, price) ON t.slug = v.slug
      ON CONFLICT (tier_id, distance_km) DO NOTHING;
    `,
  },
  {
    name: '011_scan_checkin',
    sql: `
      ALTER TABLE tickets
        ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS checked_in_by UUID REFERENCES users(id);
      ALTER TABLE medal_purchases
        ADD COLUMN IF NOT EXISTS redeemed_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS redeemed_by UUID REFERENCES users(id);
      CREATE INDEX IF NOT EXISTS idx_tickets_checked_in ON tickets(checked_in_at);
      CREATE INDEX IF NOT EXISTS idx_medal_purchases_redeemed ON medal_purchases(redeemed_at);
    `,
  },
  {
    name: '012_analytics_indexes',
    sql: `
      CREATE INDEX IF NOT EXISTS idx_orders_payment_created ON orders(payment_status, created_at);
      CREATE INDEX IF NOT EXISTS idx_tickets_payment_created ON tickets(payment_status, created_at);
      CREATE INDEX IF NOT EXISTS idx_equipment_hire_payment_created ON equipment_hire(payment_status, created_at);
      CREATE INDEX IF NOT EXISTS idx_medal_purchases_payment_created ON medal_purchases(payment_status, created_at);
      CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at);
    `,
  },
  {
    name: '013_event_ticket_types',
    sql: `
      CREATE TABLE IF NOT EXISTS event_ticket_types (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        name VARCHAR(100) NOT NULL,
        description TEXT,
        price NUMERIC(10,2) NOT NULL,
        capacity INT,
        sort_order INT DEFAULT 0,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE (event_id, name)
      );

      CREATE INDEX IF NOT EXISTS idx_event_ticket_types_event ON event_ticket_types(event_id);
      CREATE INDEX IF NOT EXISTS idx_event_ticket_types_active ON event_ticket_types(is_active);

      ALTER TABLE tickets
        ADD COLUMN IF NOT EXISTS ticket_type_id UUID REFERENCES event_ticket_types(id) ON DELETE RESTRICT,
        ADD COLUMN IF NOT EXISTS unit_price NUMERIC(10,2);

      CREATE INDEX IF NOT EXISTS idx_tickets_ticket_type ON tickets(ticket_type_id);

      INSERT INTO event_ticket_types (event_id, name, price, capacity, sort_order, is_active)
      SELECT e.id, 'General Admission', COALESCE(e.price, 0), e.capacity, 0, true
      FROM events e
      WHERE NOT EXISTS (
        SELECT 1 FROM event_ticket_types t WHERE t.event_id = e.id
      );

      UPDATE tickets t
      SET
        ticket_type_id = ett.id,
        unit_price = COALESCE(t.unit_price, ett.price)
      FROM event_ticket_types ett
      WHERE t.event_id = ett.event_id
        AND ett.name = 'General Admission'
        AND t.ticket_type_id IS NULL;
    `,
  },
  {
    name: '014_onboarding_signups',
    sql: `
      ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
      ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS whatsapp VARCHAR(20),
        ADD COLUMN IF NOT EXISTS source VARCHAR(20) DEFAULT 'website',
        ADD COLUMN IF NOT EXISTS access_tier VARCHAR(10) DEFAULT 'free',
        ADD COLUMN IF NOT EXISTS plus_purchased_at TIMESTAMP,
        ADD COLUMN IF NOT EXISTS elite_expires_at TIMESTAMP,
        ADD COLUMN IF NOT EXISTS phone_normalized VARCHAR(15);

      UPDATE users
      SET phone_normalized = CASE
        WHEN regexp_replace(phone, '\\D', '', 'g') ~ '^254[17][0-9]{8}$'
          THEN regexp_replace(phone, '\\D', '', 'g')
        WHEN regexp_replace(phone, '\\D', '', 'g') ~ '^0[17][0-9]{8}$'
          THEN '254' || substring(regexp_replace(phone, '\\D', '', 'g') FROM 2)
        WHEN regexp_replace(phone, '\\D', '', 'g') ~ '^[17][0-9]{8}$'
          THEN '254' || regexp_replace(phone, '\\D', '', 'g')
        ELSE NULL
      END
      WHERE phone_normalized IS NULL AND phone IS NOT NULL;

      CREATE INDEX IF NOT EXISTS idx_users_phone_normalized ON users(phone_normalized);

      CREATE TABLE IF NOT EXISTS signups (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        program VARCHAR(20) NOT NULL,
        tier VARCHAR(10) NOT NULL,
        is_returning BOOLEAN DEFAULT false,
        amount INT NOT NULL DEFAULT 0,
        payment_status VARCHAR(20) NOT NULL DEFAULT 'n/a',
        checkout_request_id VARCHAR(100),
        mpesa_receipt VARCHAR(100),
        whatsapp_sent_at TIMESTAMP,
        quiz_answers JSONB,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_signups_user ON signups(user_id);
      CREATE INDEX IF NOT EXISTS idx_signups_checkout ON signups(checkout_request_id);
      CREATE INDEX IF NOT EXISTS idx_signups_created ON signups(created_at);
      CREATE INDEX IF NOT EXISTS idx_signups_program_tier ON signups(program, tier);
    `,
  },
  {
    name: '015_product_categories',
    sql: `
      CREATE TABLE IF NOT EXISTS product_categories (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        slug VARCHAR(80) UNIQUE NOT NULL,
        name VARCHAR(50) NOT NULL,
        description TEXT,
        image_url TEXT,
        sort_order INT DEFAULT 0,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_product_categories_active
        ON product_categories(is_active, sort_order);

      ALTER TABLE products
        ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES product_categories(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);

      INSERT INTO product_categories (slug, name)
      SELECT DISTINCT ON (s.slug) s.slug, s.name
      FROM (
        SELECT
          trim(both '-' from lower(regexp_replace(trim(category), '[^a-zA-Z0-9]+', '-', 'g'))) AS slug,
          initcap(trim(category)) AS name
        FROM products
        WHERE category IS NOT NULL AND trim(category) <> ''
      ) s
      WHERE s.slug <> ''
      ORDER BY s.slug, s.name
      ON CONFLICT (slug) DO NOTHING;

      UPDATE products p
      SET category_id = c.id
      FROM product_categories c
      WHERE p.category_id IS NULL
        AND p.category IS NOT NULL
        AND c.slug = trim(both '-' from lower(regexp_replace(trim(p.category), '[^a-zA-Z0-9]+', '-', 'g')));
    `,
  },
  {
    name: '016_flash_sales',
    sql: `
      ALTER TABLE tickets ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
      ALTER TABLE tickets ALTER COLUMN paid_at TYPE TIMESTAMPTZ;
      UPDATE tickets SET paid_at = created_at WHERE payment_status = 'paid' AND paid_at IS NULL;

      CREATE OR REPLACE FUNCTION set_ticket_paid_at() RETURNS trigger AS $fn$
      BEGIN
        IF NEW.payment_status = 'paid'
           AND OLD.payment_status IS DISTINCT FROM 'paid'
           AND NEW.paid_at IS NULL THEN
          NEW.paid_at := NOW();
        END IF;
        RETURN NEW;
      END;
      $fn$ LANGUAGE plpgsql;

      DROP TRIGGER IF EXISTS trg_ticket_paid_at ON tickets;
      CREATE TRIGGER trg_ticket_paid_at BEFORE UPDATE ON tickets
        FOR EACH ROW EXECUTE FUNCTION set_ticket_paid_at();
      CREATE INDEX IF NOT EXISTS idx_tickets_paid_at ON tickets(paid_at);

      CREATE TABLE IF NOT EXISTS flash_sales (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        sale_price NUMERIC(10,2) NOT NULL CHECK (sale_price >= 0),
        quantity_limit INT CHECK (quantity_limit IS NULL OR quantity_limit > 0),
        starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        ends_at TIMESTAMPTZ,
        sort_order INT DEFAULT 0,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      ALTER TABLE flash_sales
        ALTER COLUMN starts_at TYPE TIMESTAMPTZ,
        ALTER COLUMN ends_at TYPE TIMESTAMPTZ;
      CREATE INDEX IF NOT EXISTS idx_flash_sales_live ON flash_sales(is_active, starts_at, ends_at);

      ALTER TABLE order_items
        ADD COLUMN IF NOT EXISTS flash_sale_id UUID REFERENCES flash_sales(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS idx_order_items_flash_sale ON order_items(flash_sale_id);
    `,
  },
  {
    name: '017_order_email',
    sql: `
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS email VARCHAR(150);
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS confirmation_email_sent_at TIMESTAMPTZ;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS stock_decremented_at TIMESTAMPTZ;
      UPDATE orders SET stock_decremented_at = created_at
        WHERE payment_status = 'paid' AND stock_decremented_at IS NULL;
    `,
  },
  {
    name: '018_product_variants',
    sql: `
      CREATE TABLE IF NOT EXISTS product_variants (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        size VARCHAR(20) NOT NULL,
        stock INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
        sort_order INT NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (product_id, size)
      );
      CREATE INDEX IF NOT EXISTS idx_product_variants_product ON product_variants(product_id, is_active);

      ALTER TABLE products ADD COLUMN IF NOT EXISTS distance_options JSONB NOT NULL DEFAULT '[]';

      ALTER TABLE order_items
        ADD COLUMN IF NOT EXISTS variant_id UUID REFERENCES product_variants(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS size VARCHAR(20),
        ADD COLUMN IF NOT EXISTS distance VARCHAR(20);
      CREATE INDEX IF NOT EXISTS idx_order_items_variant ON order_items(variant_id);
    `,
  },
  {
    name: '019_flash_reminder_emails',
    sql: `
      CREATE TABLE IF NOT EXISTS flash_reminder_emails (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(150) NOT NULL,
        ticket_id UUID REFERENCES tickets(id) ON DELETE SET NULL,
        stage SMALLINT NOT NULL CHECK (stage BETWEEN 1 AND 3),
        status VARCHAR(20) NOT NULL DEFAULT 'sending',
        error TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        sent_at TIMESTAMPTZ
      );
    `,
  },
  {
    name: '020_flash_reminder_per_ticket',
    sql: `
      DROP INDEX IF EXISTS uq_flash_reminder_email_stage;
      CREATE UNIQUE INDEX IF NOT EXISTS uq_flash_reminder_ticket_stage
        ON flash_reminder_emails (ticket_id, stage);
    `,
  },
  {
    name: '021_captains',
    sql: `
      CREATE TABLE IF NOT EXISTS regions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(100) UNIQUE NOT NULL,
        slug VARCHAR(100) UNIQUE NOT NULL,
        code VARCHAR(5) UNIQUE NOT NULL,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS captains (
        user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        region_id UUID NOT NULL REFERENCES regions(id),
        referral_code VARCHAR(20) UNIQUE NOT NULL,
        commission_rate NUMERIC(5,4) NOT NULL DEFAULT 0.10
          CHECK (commission_rate >= 0 AND commission_rate <= 1),
        payout_phone VARCHAR(15),
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_captains_region ON captains(region_id);

      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS referred_by_captain_id UUID REFERENCES captains(user_id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS referred_at TIMESTAMPTZ;
      CREATE INDEX IF NOT EXISTS idx_users_referred_by ON users(referred_by_captain_id);

      CREATE TABLE IF NOT EXISTS captain_payouts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        captain_id UUID NOT NULL REFERENCES captains(user_id),
        amount NUMERIC(10,2) NOT NULL,
        mpesa_receipt VARCHAR(100),
        note TEXT,
        paid_by UUID REFERENCES users(id),
        paid_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_captain_payouts_captain ON captain_payouts(captain_id);

      CREATE TABLE IF NOT EXISTS captain_commissions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        captain_id UUID NOT NULL REFERENCES captains(user_id),
        referred_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        source_type VARCHAR(20) NOT NULL,
        source_id UUID NOT NULL,
        match_method VARCHAR(10) NOT NULL,
        base_amount NUMERIC(10,2) NOT NULL,
        rate NUMERIC(5,4) NOT NULL,
        amount NUMERIC(10,2) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        payout_id UUID REFERENCES captain_payouts(id),
        approved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (source_type, source_id)
      );
      CREATE INDEX IF NOT EXISTS idx_captain_commissions_captain_status
        ON captain_commissions(captain_id, status);
      CREATE INDEX IF NOT EXISTS idx_captain_commissions_created ON captain_commissions(created_at);

      -- Skips existing zones before building rows: later migrations add NOT NULL columns
      -- (regions.referral_code), which ON CONFLICT DO NOTHING would not get past.
      INSERT INTO regions (name, slug, code)
      SELECT v.name, v.slug, v.code
      FROM (VALUES
        ('Nairobi', 'nairobi', 'NRB'),
        ('Mombasa', 'mombasa', 'MSA'),
        ('Kisumu', 'kisumu', 'KSM'),
        ('Nakuru', 'nakuru', 'NKR'),
        ('Eldoret', 'eldoret', 'ELD')
      ) AS v(name, slug, code)
      WHERE NOT EXISTS (
        SELECT 1 FROM regions r WHERE r.code = v.code OR r.slug = v.slug OR r.name = v.name
      );
    `,
  },
  {
    name: '022_zones',
    sql: `
      ALTER TABLE tickets ADD COLUMN IF NOT EXISTS zone_id UUID REFERENCES regions(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS idx_tickets_zone ON tickets(zone_id);

      CREATE TABLE IF NOT EXISTS product_zones (
        product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        zone_id UUID NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
        PRIMARY KEY (product_id, zone_id)
      );
      CREATE INDEX IF NOT EXISTS idx_product_zones_zone ON product_zones(zone_id);
    `,
  },
  {
    name: '023_ticket_recovery',
    sql: `
      CREATE INDEX IF NOT EXISTS idx_tickets_mpesa_receipt_upper ON tickets (UPPER(mpesa_receipt));
      CREATE INDEX IF NOT EXISTS idx_tickets_phone ON tickets (phone);

      CREATE TABLE IF NOT EXISTS ticket_email_changes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        checkout_request_id VARCHAR(100) NOT NULL,
        old_email VARCHAR(150),
        new_email VARCHAR(150) NOT NULL,
        changed_by_type VARCHAR(10) NOT NULL CHECK (changed_by_type IN ('guest', 'admin')),
        changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_ticket_email_changes_ref ON ticket_email_changes(checkout_request_id);
    `,
  },
  {
    name: '024_flash_share_links',
    sql: `
      CREATE TABLE IF NOT EXISTS flash_share_links (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code VARCHAR(32) UNIQUE NOT NULL,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        zone_id UUID REFERENCES regions(id) ON DELETE SET NULL,
        max_uses INT NOT NULL DEFAULT 3 CHECK (max_uses > 0),
        use_count INT NOT NULL DEFAULT 0,
        sent_to VARCHAR(150),
        expires_at TIMESTAMPTZ NOT NULL,
        revoked_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_flash_share_links_created ON flash_share_links(created_at);

      CREATE TABLE IF NOT EXISTS flash_share_redemptions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        link_id UUID NOT NULL REFERENCES flash_share_links(id) ON DELETE CASCADE,
        phone VARCHAR(15) NOT NULL,
        email VARCHAR(150) NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (link_id, phone),
        UNIQUE (link_id, email)
      );

      ALTER TABLE orders ADD COLUMN IF NOT EXISTS flash_share_redemption_id UUID
        REFERENCES flash_share_redemptions(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS idx_orders_flash_redemption ON orders(flash_share_redemption_id);
    `,
  },
  {
    name: '025_ticket_commissions',
    sql: `
      -- Tickets that existed before captain ticket commissions launched are never commissioned.
      ALTER TABLE tickets ADD COLUMN IF NOT EXISTS commission_eligible BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE tickets ALTER COLUMN commission_eligible SET DEFAULT true;
    `,
  },
  {
    name: '026_password_resets',
    sql: `
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash VARCHAR(64) UNIQUE NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user ON password_reset_tokens(user_id);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
    `,
  },
  {
    name: '027_member_captain_and_consent',
    sql: `
      -- captain_id is the member's captain (chosen or referred); only referred_by_captain_id earns commission.
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS captain_id UUID REFERENCES captains(user_id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS captain_chosen_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS marketing_opt_in BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS marketing_opt_in_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS welcome_whatsapp_sent_at TIMESTAMPTZ;
      CREATE INDEX IF NOT EXISTS idx_users_captain ON users(captain_id);
      UPDATE users SET captain_id = referred_by_captain_id
      WHERE captain_id IS NULL AND referred_by_captain_id IS NOT NULL;
    `,
  },
  {
    name: '028_wallets',
    sql: `
      CREATE TABLE IF NOT EXISTS wallets (
        user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        balance NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      -- Append-only ledger. amount is signed: positive credits the wallet, negative debits it.
      CREATE TABLE IF NOT EXISTS wallet_transactions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type VARCHAR(30) NOT NULL,
        amount NUMERIC(12,2) NOT NULL,
        balance_after NUMERIC(12,2),
        status VARCHAR(20) NOT NULL DEFAULT 'completed',
        reference_type VARCHAR(30),
        reference_id UUID,
        phone VARCHAR(20),
        checkout_request_id VARCHAR(100),
        mpesa_receipt VARCHAR(100),
        note TEXT,
        created_by UUID REFERENCES users(id),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      -- What the member paid through M-Pesa for this entry (top-ups and M-Pesa installments); amount is the wallet effect.
      ALTER TABLE wallet_transactions ADD COLUMN IF NOT EXISTS mpesa_amount NUMERIC(12,2);
      CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON wallet_transactions(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wallet_tx_checkout ON wallet_transactions(checkout_request_id);
      ALTER TABLE tickets ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
    `,
  },
  {
    name: '029_ticket_cancellations',
    sql: `
      CREATE TABLE IF NOT EXISTS ticket_cancellations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        ticket_id UUID NOT NULL UNIQUE REFERENCES tickets(id),
        credited_amount NUMERIC(12,2) NOT NULL,
        wallet_transaction_id UUID REFERENCES wallet_transactions(id),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_ticket_cancellations_user ON ticket_cancellations(user_id, created_at);
    `,
  },
  {
    name: '030_installments',
    sql: `
      ALTER TABLE events ADD COLUMN IF NOT EXISTS installments_allowed INT NOT NULL DEFAULT 0;
      CREATE TABLE IF NOT EXISTS ticket_payment_plans (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        purchase_batch_id UUID NOT NULL UNIQUE,
        event_id UUID NOT NULL REFERENCES events(id),
        total_amount NUMERIC(12,2) NOT NULL,
        amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
        installment_count INT NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        completed_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_payment_plans_user ON ticket_payment_plans(user_id, status);
      CREATE TABLE IF NOT EXISTS ticket_plan_installments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        plan_id UUID NOT NULL REFERENCES ticket_payment_plans(id) ON DELETE CASCADE,
        seq INT NOT NULL,
        amount NUMERIC(12,2) NOT NULL,
        due_at TIMESTAMPTZ NOT NULL,
        paid_at TIMESTAMPTZ,
        checkout_request_id VARCHAR(100),
        wallet_transaction_id UUID REFERENCES wallet_transactions(id),
        last_reminded_at TIMESTAMPTZ,
        UNIQUE (plan_id, seq)
      );
      CREATE INDEX IF NOT EXISTS idx_plan_installments_checkout ON ticket_plan_installments(checkout_request_id);
      CREATE INDEX IF NOT EXISTS idx_plan_installments_due ON ticket_plan_installments(due_at) WHERE paid_at IS NULL;
    `,
  },
  {
    name: '031_gallery_program_photo',
    sql: `
      ALTER TABLE gallery ADD COLUMN IF NOT EXISTS program_photo VARCHAR(20);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_gallery_program_photo
        ON gallery (program_photo)
        WHERE program_photo IS NOT NULL;
    `,
  },
  {
    name: '032_wallet_limits',
    sql: `
      CREATE TABLE IF NOT EXISTS wallet_settings (
        id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        cap_multiplier NUMERIC(5,2) NOT NULL DEFAULT 1.5,
        tickets_per_event INT NOT NULL DEFAULT 4,
        cap_floor NUMERIC(12,2) NOT NULL DEFAULT 5000,
        cap_ceiling NUMERIC(12,2) NOT NULL DEFAULT 100000,
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        updated_by UUID REFERENCES users(id)
      );
      INSERT INTO wallet_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
    `,
  },
  {
    name: '033_page_videos',
    sql: `
      CREATE TABLE IF NOT EXISTS page_videos (
        slot VARCHAR(50) PRIMARY KEY,
        source VARCHAR(10) NOT NULL CHECK (source IN ('upload', 'link')),
        provider VARCHAR(10) NOT NULL CHECK (provider IN ('file', 'youtube', 'vimeo')),
        video_url TEXT NOT NULL,
        poster_url TEXT,
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        updated_by UUID REFERENCES users(id)
      );
    `,
  },
  {
    name: '034_program_enrollments',
    sql: `
      CREATE TABLE IF NOT EXISTS program_enrollments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        program VARCHAR(20) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        amount INT NOT NULL DEFAULT 0,
        quiz_answers JSONB,
        enrolled_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (user_id, program)
      );
      CREATE INDEX IF NOT EXISTS idx_program_enrollments_user ON program_enrollments(user_id, status);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS member_until TIMESTAMPTZ;
    `,
  },
  {
    name: '035_meta_conversions',
    sql: `
      -- Buyer's browser details captured when checkout starts, so the later M-Pesa callback can report a website event.
      CREATE TABLE IF NOT EXISTS meta_checkout_context (
        reference VARCHAR(120) PRIMARY KEY,
        client_ip VARCHAR(64),
        user_agent TEXT,
        fbp VARCHAR(255),
        fbc VARCHAR(255),
        source_url TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      -- One row per Conversions API event, so callbacks and status polls never report the same purchase twice.
      CREATE TABLE IF NOT EXISTS meta_events (
        event_id VARCHAR(160) PRIMARY KEY,
        event_name VARCHAR(40) NOT NULL,
        value NUMERIC(12,2),
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        error TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `,
  },
  {
    name: '036_ticket_credits',
    sql: `
      CREATE TABLE IF NOT EXISTS ticket_rules_settings (
        id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        credit_days INT NOT NULL DEFAULT 60,
        early_notice_hours INT NOT NULL DEFAULT 24,
        deposit_pct NUMERIC(5,2) NOT NULL DEFAULT 30,
        deposit_round_to INT NOT NULL DEFAULT 10,
        default_deadline_days INT NOT NULL DEFAULT 3,
        priority_release_days INT NOT NULL DEFAULT 7,
        mark_present_hours INT NOT NULL DEFAULT 48,
        captain_profit_share_enabled BOOLEAN NOT NULL DEFAULT true,
        captain_profit_share_pct NUMERIC(5,2) NOT NULL DEFAULT 20,
        terms_version VARCHAR(20) NOT NULL DEFAULT '2026-10',
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        updated_by UUID REFERENCES users(id)
      );
      INSERT INTO ticket_rules_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

      -- One row per credit. Ticket value is the sum of remaining over active, unexpired credits.
      CREATE TABLE IF NOT EXISTS ticket_credits (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        source_ticket_id UUID REFERENCES tickets(id) ON DELETE SET NULL,
        source_plan_id UUID REFERENCES ticket_payment_plans(id) ON DELETE SET NULL,
        source_event_id UUID REFERENCES events(id) ON DELETE SET NULL,
        reason VARCHAR(20) NOT NULL,
        captain_id UUID REFERENCES captains(user_id) ON DELETE SET NULL,
        amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
        remaining NUMERIC(12,2) NOT NULL CHECK (remaining >= 0),
        available_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        note TEXT,
        created_by UUID REFERENCES users(id),
        notified_at TIMESTAMPTZ,
        reminded_14d_at TIMESTAMPTZ,
        reminded_7d_at TIMESTAMPTZ,
        reminded_2d_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_ticket_credits_user ON ticket_credits(user_id, status, expires_at);
      CREATE INDEX IF NOT EXISTS idx_ticket_credits_source_ticket ON ticket_credits(source_ticket_id);

      CREATE TABLE IF NOT EXISTS ticket_credit_uses (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        credit_id UUID NOT NULL REFERENCES ticket_credits(id) ON DELETE CASCADE,
        purchase_batch_id UUID,
        plan_id UUID REFERENCES ticket_payment_plans(id) ON DELETE SET NULL,
        payment_tx_id UUID REFERENCES wallet_transactions(id) ON DELETE SET NULL,
        amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
        status VARCHAR(20) NOT NULL DEFAULT 'held',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        settled_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_credit_uses_credit ON ticket_credit_uses(credit_id, status);
      CREATE INDEX IF NOT EXISTS idx_credit_uses_tx ON ticket_credit_uses(payment_tx_id);
      CREATE INDEX IF NOT EXISTS idx_credit_uses_batch ON ticket_credit_uses(purchase_batch_id);

      ALTER TABLE tickets
        ADD COLUMN IF NOT EXISTS referral_captain_id UUID REFERENCES captains(user_id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS terms_version VARCHAR(20),
        ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
      CREATE INDEX IF NOT EXISTS idx_tickets_referral_captain ON tickets(referral_captain_id);

      -- Existing wallet balances become ticket value valid for 60 days from the conversion day.
      -- Runs once (guarded by legacy_converted_at); from then on wallets.balance is only a cached
      -- total recomputed from ticket_credits.
      ALTER TABLE ticket_rules_settings ADD COLUMN IF NOT EXISTS legacy_converted_at TIMESTAMPTZ;
      WITH converted AS (
        INSERT INTO ticket_credits (user_id, reason, amount, remaining, available_from, expires_at, note)
        SELECT user_id, 'legacy', balance, balance, NOW(),
               (((NOW() AT TIME ZONE 'Africa/Nairobi')::date + 60) + TIME '23:59:59') AT TIME ZONE 'Africa/Nairobi',
               'Earlier wallet amount converted to ticket value'
        FROM wallets
        WHERE balance > 0
          AND (SELECT legacy_converted_at FROM ticket_rules_settings WHERE id = 1) IS NULL
        RETURNING id, user_id, amount
      )
      INSERT INTO wallet_transactions (user_id, type, amount, balance_after, status, reference_type, reference_id, note)
      SELECT user_id, 'credit_added', amount, amount, 'completed', 'ticket_credit', id,
             'Earlier wallet amount converted to ticket value'
      FROM converted;
      UPDATE ticket_rules_settings SET legacy_converted_at = NOW() WHERE id = 1 AND legacy_converted_at IS NULL;
      UPDATE wallets w SET balance = COALESCE((
        SELECT SUM(c.remaining) FROM ticket_credits c WHERE c.user_id = w.user_id AND c.status = 'active'
      ), 0)
      WHERE balance <> COALESCE((
        SELECT SUM(c.remaining) FROM ticket_credits c WHERE c.user_id = w.user_id AND c.status = 'active'
      ), 0);
    `,
  },
  {
    name: '037_payment_deadline',
    sql: `
      ALTER TABLE events ADD COLUMN IF NOT EXISTS payment_deadline_days INT;
      ALTER TABLE ticket_payment_plans
        ADD COLUMN IF NOT EXISTS deadline_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS deposit_amount NUMERIC(12,2),
        ADD COLUMN IF NOT EXISTS reminded_7d_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS reminded_3d_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS reminded_0d_at TIMESTAMPTZ;
      -- Plans created before deadlines existed keep their old rule: due by the start of event day.
      UPDATE ticket_payment_plans p SET deadline_at = (e.event_date::date::timestamp) AT TIME ZONE 'Africa/Nairobi'
      FROM events e WHERE e.id = p.event_id AND p.deadline_at IS NULL;
      CREATE INDEX IF NOT EXISTS idx_payment_plans_deadline ON ticket_payment_plans(deadline_at) WHERE status = 'active';
    `,
  },
  {
    name: '038_attendance',
    sql: `
      ALTER TABLE tickets
        ADD COLUMN IF NOT EXISTS attendance_status VARCHAR(20),
        ADD COLUMN IF NOT EXISTS cancel_notice_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS marked_present_by UUID REFERENCES users(id),
        ADD COLUMN IF NOT EXISTS marked_present_at TIMESTAMPTZ;
      CREATE INDEX IF NOT EXISTS idx_tickets_attendance ON tickets(user_id, attendance_status);
      ALTER TABLE events
        ADD COLUMN IF NOT EXISTS scan_list_confirmed_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS scan_list_confirmed_by UUID REFERENCES users(id),
        ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS cancel_reason TEXT;
      CREATE TABLE IF NOT EXISTS event_zones (
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        zone_id UUID NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
        PRIMARY KEY (event_id, zone_id)
      );
      CREATE INDEX IF NOT EXISTS idx_event_zones_zone ON event_zones(zone_id);
      -- No-show credit is only given for events after the rules launched, never for older events.
      ALTER TABLE ticket_rules_settings ADD COLUMN IF NOT EXISTS attendance_since TIMESTAMPTZ NOT NULL DEFAULT NOW();
    `,
  },
  {
    name: '039_member_priority',
    sql: `
      ALTER TABLE events
        ADD COLUMN IF NOT EXISTS member_priority_pct INT CHECK (member_priority_pct BETWEEN 0 AND 100),
        ADD COLUMN IF NOT EXISTS priority_release_notified_at TIMESTAMPTZ;
      ALTER TABLE tickets ADD COLUMN IF NOT EXISTS seat_pool VARCHAR(10);
      CREATE TABLE IF NOT EXISTS event_waitlist (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        name VARCHAR(150),
        email VARCHAR(150) NOT NULL,
        phone VARCHAR(20),
        notified_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (event_id, email)
      );
      CREATE INDEX IF NOT EXISTS idx_event_waitlist_event ON event_waitlist(event_id, notified_at, created_at);
    `,
  },
  {
    name: '040_event_settlements',
    sql: `
      CREATE TABLE IF NOT EXISTS event_costs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        label VARCHAR(150) NOT NULL,
        amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
        created_by UUID REFERENCES users(id),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_event_costs_event ON event_costs(event_id);
      CREATE TABLE IF NOT EXISTS event_settlements (
        event_id UUID PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
        revenue NUMERIC(12,2) NOT NULL,
        costs NUMERIC(12,2) NOT NULL,
        gross_profit NUMERIC(12,2) NOT NULL,
        pct NUMERIC(5,2) NOT NULL,
        used_count INT NOT NULL,
        per_ticket_value NUMERIC(12,4) NOT NULL,
        captain_pool NUMERIC(12,2) NOT NULL,
        approved_by UUID REFERENCES users(id),
        approved_at TIMESTAMPTZ DEFAULT NOW()
      );
      -- One line per captain per settled event; each line is the source of one captain_commissions row.
      CREATE TABLE IF NOT EXISTS event_settlement_lines (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id UUID NOT NULL REFERENCES event_settlements(event_id) ON DELETE CASCADE,
        captain_id UUID NOT NULL REFERENCES captains(user_id),
        used_tickets INT NOT NULL,
        amount NUMERIC(12,2) NOT NULL,
        UNIQUE (event_id, captain_id)
      );
    `,
  },
  {
    name: '041_clothing_delivery',
    sql: `
      ALTER TABLE product_categories ADD COLUMN IF NOT EXISTS is_clothing BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_date DATE;
    `,
  },
  {
    name: '042_settlement_payout_reminder',
    sql: `
      ALTER TABLE event_settlements ADD COLUMN IF NOT EXISTS payout_reminded_at TIMESTAMPTZ;
    `,
  },
  {
    name: '043_zone_referrals',
    sql: `
      -- Referrals and commission money belong to a zone (region), not a captain. The lead captain
      -- receives the zone's payouts. Old captain columns stay for history and legacy referral codes.
      -- Backfills run once, when regions.referral_code is first added.
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns WHERE table_name = 'regions' AND column_name = 'referral_code'
        ) THEN
          ALTER TABLE regions
            ADD COLUMN referral_code VARCHAR(20) UNIQUE,
            ADD COLUMN commission_rate NUMERIC(5,4) NOT NULL DEFAULT 0.10
              CHECK (commission_rate >= 0 AND commission_rate <= 1),
            ADD COLUMN lead_captain_id UUID REFERENCES captains(user_id) ON DELETE SET NULL;
          UPDATE regions SET referral_code = code;
          ALTER TABLE regions ALTER COLUMN referral_code SET NOT NULL;
          UPDATE regions r SET commission_rate = COALESCE(
            (SELECT MAX(c.commission_rate) FROM captains c WHERE c.region_id = r.id AND c.status = 'active'), 0.10);
          UPDATE regions r SET lead_captain_id = (
            SELECT c.user_id FROM captains c WHERE c.region_id = r.id AND c.status = 'active'
            ORDER BY c.created_at ASC LIMIT 1);

          ALTER TABLE users ADD COLUMN referred_by_region_id UUID REFERENCES regions(id) ON DELETE SET NULL;
          UPDATE users u SET referred_by_region_id = c.region_id
          FROM captains c WHERE c.user_id = u.referred_by_captain_id;

          ALTER TABLE tickets ADD COLUMN referral_region_id UUID REFERENCES regions(id) ON DELETE SET NULL;
          UPDATE tickets t SET referral_region_id = c.region_id
          FROM captains c WHERE c.user_id = t.referral_captain_id;

          ALTER TABLE ticket_credits ADD COLUMN region_id UUID REFERENCES regions(id) ON DELETE SET NULL;
          UPDATE ticket_credits tc SET region_id = c.region_id
          FROM captains c WHERE c.user_id = tc.captain_id;

          ALTER TABLE captain_commissions ADD COLUMN region_id UUID REFERENCES regions(id);
          UPDATE captain_commissions cc SET region_id = c.region_id
          FROM captains c WHERE c.user_id = cc.captain_id;
          ALTER TABLE captain_commissions ALTER COLUMN region_id SET NOT NULL;
          ALTER TABLE captain_commissions ALTER COLUMN captain_id DROP NOT NULL;

          ALTER TABLE captain_payouts ADD COLUMN region_id UUID REFERENCES regions(id);
          UPDATE captain_payouts p SET region_id = c.region_id
          FROM captains c WHERE c.user_id = p.captain_id;
          ALTER TABLE captain_payouts ALTER COLUMN region_id SET NOT NULL;
          ALTER TABLE captain_payouts ALTER COLUMN captain_id DROP NOT NULL;

          ALTER TABLE event_settlement_lines ADD COLUMN region_id UUID REFERENCES regions(id);
          UPDATE event_settlement_lines l SET region_id = c.region_id
          FROM captains c WHERE c.user_id = l.captain_id;
          ALTER TABLE event_settlement_lines ALTER COLUMN region_id SET NOT NULL;
          ALTER TABLE event_settlement_lines ALTER COLUMN captain_id DROP NOT NULL;
          ALTER TABLE event_settlement_lines DROP CONSTRAINT IF EXISTS event_settlement_lines_event_id_captain_id_key;
        END IF;
      END $$;

      CREATE INDEX IF NOT EXISTS idx_users_referred_by_region ON users(referred_by_region_id);
      CREATE INDEX IF NOT EXISTS idx_tickets_referral_region ON tickets(referral_region_id);
      CREATE INDEX IF NOT EXISTS idx_captain_commissions_region_status ON captain_commissions(region_id, status);
      CREATE INDEX IF NOT EXISTS idx_captain_payouts_region ON captain_payouts(region_id);
      -- Lines settled before this migration are per captain, so two may share a zone.
      CREATE UNIQUE INDEX IF NOT EXISTS idx_settlement_lines_event_region
        ON event_settlement_lines(event_id, region_id) WHERE captain_id IS NULL;
    `,
  },
  {
    name: '044_site_images',
    sql: `
      -- Program card photos move out of the gallery. The copy runs once, when the table is created,
      -- so a photo an admin later removes is not restored on the next start.
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.tables WHERE table_name = 'site_images'
        ) THEN
          CREATE TABLE site_images (
            slot VARCHAR(50) PRIMARY KEY,
            image_url TEXT NOT NULL,
            alt_text VARCHAR(255),
            updated_at TIMESTAMPTZ DEFAULT NOW(),
            updated_by UUID REFERENCES users(id) ON DELETE SET NULL
          );
          INSERT INTO site_images (slot, image_url, alt_text)
          SELECT 'program_' || program_photo, media_url, LEFT(caption, 255) FROM gallery
          WHERE program_photo IS NOT NULL AND media_type = 'image'
          ON CONFLICT (slot) DO NOTHING;
        END IF;
      END $$;
    `,
  },
  {
    name: '045_results_cover_site_image',
    sql: `
      -- The results video cover moves from Page Videos to Site Images. Clearing poster_url after
      -- the copy keeps this a one-time move, so a cover removed in Site Images stays removed.
      INSERT INTO site_images (slot, image_url)
      SELECT 'find_results_cover', poster_url FROM page_videos
      WHERE slot = 'find_results' AND poster_url IS NOT NULL
      ON CONFLICT (slot) DO NOTHING;
      UPDATE page_videos SET poster_url = NULL WHERE slot = 'find_results' AND poster_url IS NOT NULL;
    `,
  },
  {
    name: '046_welcome_email',
    sql: `
      ALTER TABLE users ADD COLUMN IF NOT EXISTS welcome_email_sent_at TIMESTAMPTZ;
    `,
  },
  {
    name: '047_welcome_video',
    sql: `
      -- Migrations re-run on every boot, so existing users are only marked done when the columns are first added.
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'users' AND column_name = 'welcome_video_done_at'
        ) THEN
          ALTER TABLE users
            ADD COLUMN welcome_video_shows INT NOT NULL DEFAULT 0,
            ADD COLUMN welcome_video_done_at TIMESTAMPTZ;
          UPDATE users SET welcome_video_done_at = NOW();
        END IF;
      END $$;
    `,
  },
  {
    name: '048_signup_answers',
    sql: `
      ALTER TABLE regions ADD COLUMN IF NOT EXISTS stretch VARCHAR(150);

      -- Kept apart from users so login details and survey answers stay separate.
      CREATE TABLE IF NOT EXISTS member_answers (
        user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        hardest_now VARCHAR(40),
        hardest_now_other VARCHAR(120),
        goal_3m VARCHAR(40),
        time_with_trfc VARCHAR(40),
        want_more VARCHAR(40),
        exercise_frequency VARCHAR(40),
        zone VARCHAR(100),
        zone_region_id UUID REFERENCES regions(id) ON DELETE SET NULL,
        contact_consent BOOLEAN NOT NULL DEFAULT false,
        contact_consent_at TIMESTAMPTZ,
        contact_consent_text TEXT,
        answers_saved_at TIMESTAMPTZ,
        answers_updated_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_member_answers_zone_region ON member_answers(zone_region_id);
    `,
  },
  {
    name: '049_reach_out',
    sql: `
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ;
      CREATE INDEX IF NOT EXISTS idx_users_last_active ON users(last_active_at);

      ALTER TABLE member_answers
        ADD COLUMN IF NOT EXISTS outreach_status VARCHAR(20) NOT NULL DEFAULT 'not_contacted';
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'member_answers_outreach_status_check') THEN
          ALTER TABLE member_answers ADD CONSTRAINT member_answers_outreach_status_check
            CHECK (outreach_status IN ('not_contacted', 'contacted', 'replied', 'not_interested'));
        END IF;
      END $$;

      -- History is append-only: entries are never updated or deleted by the app.
      CREATE TABLE IF NOT EXISTS outreach_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status VARCHAR(20) NOT NULL,
        note TEXT,
        contacted_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_outreach_log_user ON outreach_log(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS reach_out_saved_filters (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(100) NOT NULL,
        filters JSONB NOT NULL,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS reach_out_access_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        action VARCHAR(10) NOT NULL,
        filters JSONB,
        row_count INT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_reach_out_access_log_created ON reach_out_access_log(created_at DESC);
    `,
  },
  {
    name: '050_member_checkins',
    sql: `
      -- Same alphabet as memberPass.ts: no 0/O or 1/I, so codes can be read out and typed.
      CREATE OR REPLACE FUNCTION gen_member_code() RETURNS VARCHAR AS $$
        SELECT string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
        FROM generate_series(1, 10)
      $$ LANGUAGE sql VOLATILE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS member_code VARCHAR(12);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_member_code ON users(member_code);
      DO $$
      DECLARE r RECORD;
      BEGIN
        FOR r IN SELECT id FROM users WHERE member_code IS NULL LOOP
          UPDATE users SET member_code = gen_member_code() WHERE id = r.id;
        END LOOP;
      END $$;
      ALTER TABLE users ALTER COLUMN member_code SET DEFAULT gen_member_code();

      ALTER TABLE events ADD COLUMN IF NOT EXISTS is_community_run BOOLEAN NOT NULL DEFAULT false;
      CREATE INDEX IF NOT EXISTS idx_events_community_run ON events(event_date) WHERE is_community_run;

      CREATE TABLE IF NOT EXISTS event_checkins (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        scanned_by UUID REFERENCES users(id) ON DELETE SET NULL,
        scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        method VARCHAR(10) NOT NULL DEFAULT 'qr' CHECK (method IN ('qr', 'code', 'ticket')),
        UNIQUE (event_id, user_id)
      );
      CREATE INDEX IF NOT EXISTS idx_event_checkins_user ON event_checkins(user_id);

      ALTER TABLE ticket_rules_settings
        ADD COLUMN IF NOT EXISTS community_run_time TIME NOT NULL DEFAULT '06:30',
        ADD COLUMN IF NOT EXISTS community_run_location VARCHAR(200) NOT NULL DEFAULT 'TBA';
    `,
  },
  {
    name: '051_captain_payout_splits',
    sql: `
      -- Tickets are paid to zones through the event profit share, not referral commission.
      UPDATE captain_commissions SET status = 'reversed', approved_at = NULL
      WHERE source_type = 'ticket' AND status IN ('pending', 'approved');

      -- A zone payout is shared equally by the zone's active captains, each paid by their own M-Pesa transfer.
      CREATE TABLE IF NOT EXISTS captain_payout_splits (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        payout_id UUID NOT NULL REFERENCES captain_payouts(id) ON DELETE CASCADE,
        captain_id UUID NOT NULL REFERENCES captains(user_id),
        amount NUMERIC(10,2) NOT NULL,
        payout_phone VARCHAR(15),
        mpesa_receipt VARCHAR(100) NOT NULL,
        UNIQUE (payout_id, captain_id)
      );
      CREATE INDEX IF NOT EXISTS idx_captain_payout_splits_captain ON captain_payout_splits(captain_id);

      -- Payouts made before splits went wholly to one captain.
      INSERT INTO captain_payout_splits (payout_id, captain_id, amount, payout_phone, mpesa_receipt)
      SELECT p.id, p.captain_id, p.amount, c.payout_phone, COALESCE(p.mpesa_receipt, '')
      FROM captain_payouts p
      LEFT JOIN captains c ON c.user_id = p.captain_id
      WHERE p.captain_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM captain_payout_splits s WHERE s.payout_id = p.id);
    `,
  },
  {
    name: '052_cancel_deadline_days',
    sql: `
      -- Tickets can be given up until 11:59 pm Nairobi this many days before the event day; early_notice_hours is unused.
      ALTER TABLE ticket_rules_settings ADD COLUMN IF NOT EXISTS cancel_deadline_days INT NOT NULL DEFAULT 3;
      ALTER TABLE ticket_rules_settings ALTER COLUMN terms_version SET DEFAULT '2026-11';
      -- Only moves the original version on, so a version an admin sets later is never overwritten.
      UPDATE ticket_rules_settings SET terms_version = '2026-11' WHERE id = 1 AND terms_version = '2026-10';
    `,
  },
  {
    name: '053_captain_photos',
    sql: `
      -- Shown to members when they choose a captain.
      ALTER TABLE captains ADD COLUMN IF NOT EXISTS photo_url TEXT;
    `,
  },
  {
    name: '054_guest_claim_indexes',
    sql: `
      -- Registration links earlier guest purchases by email and phone.
      CREATE INDEX IF NOT EXISTS idx_tickets_guest_email ON tickets (LOWER(TRIM(email))) WHERE user_id IS NULL;
      CREATE INDEX IF NOT EXISTS idx_orders_guest_email ON orders (LOWER(TRIM(email))) WHERE user_id IS NULL;
      CREATE INDEX IF NOT EXISTS idx_medal_purchases_guest_email ON medal_purchases (LOWER(TRIM(email))) WHERE user_id IS NULL;
    `,
  },
  {
    name: '055_page_video_orientation',
    sql: `
      -- Shorts already saved are marked portrait only when the column is first added, so an admin's later choice is kept.
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'page_videos' AND column_name = 'orientation'
        ) THEN
          ALTER TABLE page_videos
            ADD COLUMN orientation VARCHAR(10) NOT NULL DEFAULT 'landscape'
            CHECK (orientation IN ('landscape', 'portrait'));
          UPDATE page_videos SET orientation = 'portrait'
          WHERE provider = 'youtube' AND video_url LIKE '%youtube.com/shorts/%';
        END IF;
      END $$;
    `,
  },
  {
    name: '056_announcements',
    sql: `
      CREATE TABLE IF NOT EXISTS announcements (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title VARCHAR(150) NOT NULL,
        body TEXT NOT NULL,
        link_url TEXT,
        link_label VARCHAR(40),
        kind VARCHAR(10) NOT NULL CHECK (kind IN ('important', 'news')),
        audience VARCHAR(10) NOT NULL CHECK (audience IN ('all', 'members', 'free')),
        send_email BOOLEAN NOT NULL DEFAULT false,
        published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        archived_at TIMESTAMPTZ,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL
      );
      CREATE INDEX IF NOT EXISTS idx_announcements_published ON announcements(published_at DESC);

      CREATE TABLE IF NOT EXISTS announcement_reads (
        announcement_id UUID NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (announcement_id, user_id)
      );

      -- One row per recipient, so a restart never emails anyone twice.
      CREATE TABLE IF NOT EXISTS announcement_emails (
        announcement_id UUID NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        email TEXT NOT NULL,
        status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
        error TEXT,
        claimed_at TIMESTAMPTZ,
        sent_at TIMESTAMPTZ,
        PRIMARY KEY (announcement_id, user_id)
      );
      CREATE INDEX IF NOT EXISTS idx_announcement_emails_status ON announcement_emails(status);
    `,
  },
  {
    name: '057_program_progress',
    sql: `
      CREATE TABLE IF NOT EXISTS program_session_progress (
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        program VARCHAR(40) NOT NULL,
        week INT NOT NULL,
        day INT NOT NULL,
        rounds_done INT NOT NULL DEFAULT 0,
        completed_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, program, week, day)
      );

      -- One check-in per week; the count of check-ins is how many weeks are open.
      CREATE TABLE IF NOT EXISTS program_checkins (
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        program VARCHAR(40) NOT NULL,
        week INT NOT NULL,
        answers JSONB NOT NULL DEFAULT '{}',
        submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        captain_notified BOOLEAN NOT NULL DEFAULT false,
        PRIMARY KEY (user_id, program, week)
      );
    `,
  },
  {
    name: '058_program_catalog_versions',
    sql: `
      CREATE TABLE IF NOT EXISTS programs (
        id VARCHAR(40) PRIMARY KEY,
        slug VARCHAR(60) NOT NULL UNIQUE,
        name VARCHAR(80) NOT NULL,
        status VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
        is_core BOOLEAN NOT NULL DEFAULT false,
        sort_order INT NOT NULL DEFAULT 100,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- Each program has at most one draft and one published version; older published ones are kept as superseded.
      CREATE TABLE IF NOT EXISTS program_versions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        state VARCHAR(12) NOT NULL CHECK (state IN ('draft', 'published', 'superseded')),
        content JSONB NOT NULL,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        published_by UUID REFERENCES users(id) ON DELETE SET NULL,
        published_at TIMESTAMPTZ
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uq_program_versions_draft ON program_versions(program_id) WHERE state = 'draft';
      CREATE UNIQUE INDEX IF NOT EXISTS uq_program_versions_published ON program_versions(program_id) WHERE state = 'published';
      CREATE INDEX IF NOT EXISTS idx_program_versions_program ON program_versions(program_id, created_at DESC);

      ${buildCatalogSeedSql()}

      ALTER TABLE program_enrollments ALTER COLUMN program TYPE VARCHAR(40);
      ALTER TABLE program_session_progress ALTER COLUMN program TYPE VARCHAR(40);
      ALTER TABLE program_checkins ALTER COLUMN program TYPE VARCHAR(40);

      -- NOT VALID: only new rows are checked, so an old unknown program value never blocks start-up.
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_program_enrollments_program') THEN
          ALTER TABLE program_enrollments ADD CONSTRAINT fk_program_enrollments_program
            FOREIGN KEY (program) REFERENCES programs(id) NOT VALID;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_program_session_progress_program') THEN
          ALTER TABLE program_session_progress ADD CONSTRAINT fk_program_session_progress_program
            FOREIGN KEY (program) REFERENCES programs(id) NOT VALID;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_program_checkins_program') THEN
          ALTER TABLE program_checkins ADD CONSTRAINT fk_program_checkins_program
            FOREIGN KEY (program) REFERENCES programs(id) NOT VALID;
        END IF;
      END $$;
    `,
  },
  {
    name: '059_drop_program_content_tables',
    sql: `
      -- Content now lives in program_versions; 058 has already carried these rows over.
      DROP TABLE IF EXISTS program_days;
      DROP TABLE IF EXISTS program_weeks;
      DROP TABLE IF EXISTS program_plans;
    `,
  },
  {
    name: '060_coach_hiring',
    sql: `
      CREATE TABLE IF NOT EXISTS coach_applications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        full_name VARCHAR(120) NOT NULL,
        phone VARCHAR(20) NOT NULL,
        email VARCHAR(255) NOT NULL,
        location VARCHAR(120) NOT NULL,
        social_url TEXT NOT NULL,
        experience TEXT NOT NULL,
        can_give_3_hours BOOLEAN NOT NULL,
        hours TEXT[] NOT NULL DEFAULT '{}',
        worked_harder TEXT NOT NULL,
        answers JSONB NOT NULL DEFAULT '{}'::jsonb,
        video_url TEXT NOT NULL,
        video_source VARCHAR(10) NOT NULL CHECK (video_source IN ('upload', 'link')),
        video_public_id TEXT,
        agreed_standards_at TIMESTAMPTZ NOT NULL,
        agreed_storage_at TIMESTAMPTZ NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'new'
          CHECK (status IN ('new', 'reviewing', 'call_booked', 'accepted', 'not_now')),
        handled_by UUID REFERENCES users(id) ON DELETE SET NULL,
        notes TEXT,
        status_changed_at TIMESTAMPTZ,
        submission_key VARCHAR(64) NOT NULL UNIQUE,
        ip_hash VARCHAR(64),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_coach_applications_status ON coach_applications(status);
      CREATE INDEX IF NOT EXISTS idx_coach_applications_created ON coach_applications(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_coach_applications_email ON coach_applications(lower(email));

      CREATE TABLE IF NOT EXISTS hiring_settings (
        id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        notify_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      INSERT INTO hiring_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
    `,
  },
  {
    name: '061_google_auth',
    sql: `
      ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(64);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id) WHERE google_id IS NOT NULL;
    `,
  },
  {
    name: '062_membership',
    sql: `
      CREATE TABLE IF NOT EXISTS membership_settings (
        id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        standard_price NUMERIC(10,2) NOT NULL DEFAULT 2447,
        founding_price NUMERIC(10,2) NOT NULL DEFAULT 1997,
        founding_limit INT NOT NULL DEFAULT 100,
        founding_deadline TIMESTAMPTZ NOT NULL DEFAULT '2026-12-31 23:59:59+03',
        renewal_price NUMERIC(10,2) NOT NULL DEFAULT 1997,
        renewal_grace_days INT NOT NULL DEFAULT 30,
        sales_open_at TIMESTAMPTZ NOT NULL DEFAULT '2026-12-01 00:00:00+03',
        sales_paused BOOLEAN NOT NULL DEFAULT false,
        updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      INSERT INTO membership_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

      CREATE TABLE IF NOT EXISTS memberships (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        price_type VARCHAR(12) NOT NULL CHECK (price_type IN ('founding', 'standard', 'renewal', 'gift')),
        amount NUMERIC(10,2) NOT NULL DEFAULT 0,
        status VARCHAR(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'cancelled')),
        starts_at TIMESTAMPTZ NOT NULL,
        ends_at TIMESTAMPTZ NOT NULL,
        checkout_request_id VARCHAR(100) UNIQUE,
        mpesa_receipt VARCHAR(50),
        phone VARCHAR(20),
        hold_expires_at TIMESTAMPTZ,
        granted_by UUID REFERENCES users(id) ON DELETE SET NULL,
        note TEXT,
        over_limit BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        paid_at TIMESTAMPTZ,
        cancelled_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_memberships_user_status ON memberships(user_id, status);
      CREATE INDEX IF NOT EXISTS idx_memberships_founding ON memberships(status)
        WHERE price_type = 'founding' AND status IN ('paid', 'pending');

      CREATE TABLE IF NOT EXISTS membership_reminders (
        membership_id UUID NOT NULL REFERENCES memberships(id) ON DELETE CASCADE,
        kind VARCHAR(12) NOT NULL,
        sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (membership_id, kind)
      );

      CREATE TABLE IF NOT EXISTS member_perks (
        key VARCHAR(40) PRIMARY KEY,
        title VARCHAR(160) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status VARCHAR(12) NOT NULL DEFAULT 'coming_soon' CHECK (status IN ('on', 'coming_soon', 'hidden')),
        sort_order INT NOT NULL DEFAULT 0,
        icon VARCHAR(40),
        link_url TEXT,
        button_label VARCHAR(60),
        settings JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      ${buildMemberPerksSeedSql()}

      -- Members who existed before this table get their current year as a gift, so history is complete.
      INSERT INTO memberships (user_id, price_type, amount, status, starts_at, ends_at, paid_at, note)
      SELECT u.id, 'gift', 0, 'paid', u.member_until - INTERVAL '12 months', u.member_until, NOW(), 'Imported'
      FROM users u
      WHERE u.member_until > NOW()
        AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id);
    `,
  },
  {
    name: '063_membership_phase2',
    sql: `
      ALTER TABLE events ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
      ALTER TABLE events ADD COLUMN IF NOT EXISTS member_early_booking BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE event_ticket_types ADD COLUMN IF NOT EXISTS members_only BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE products ADD COLUMN IF NOT EXISTS member_discount_eligible BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS member_discount_amount NUMERIC(10,2) NOT NULL DEFAULT 0;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS member_discount_membership_id UUID
        REFERENCES memberships(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS idx_orders_member_discount ON orders(member_discount_membership_id)
        WHERE member_discount_membership_id IS NOT NULL;

      -- One row per transferred ticket; the unique ticket_id allows a single transfer.
      CREATE TABLE IF NOT EXISTS ticket_transfers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        ticket_id UUID NOT NULL UNIQUE REFERENCES tickets(id) ON DELETE CASCADE,
        from_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        to_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_ticket_transfers_to ON ticket_transfers(to_user_id);

      -- Only rewrites the original Phase 1 copy, so later admin edits are kept.
      UPDATE member_perks
      SET title = 'Free ticket transfer',
          description = 'Give your ticket to another TRFC account for free, up to the cancel deadline.',
          status = 'on'
      WHERE key = 'ticket_swap' AND description LIKE 'Give your ticket to another member or move it%';
      UPDATE member_perks
      SET title = 'KSh 300 off one shop order a year',
          description = 'Take KSh 300 off one shop order each membership year on marked items.'
      WHERE key = 'clothes_discount' AND description = 'Take KSh 300 off one TRFC clothes order each membership year.';
    `,
  },
  {
    name: '064_coach_application_cv',
    sql: `
      ALTER TABLE coach_applications ADD COLUMN IF NOT EXISTS cv_url TEXT;
      ALTER TABLE coach_applications ADD COLUMN IF NOT EXISTS cv_public_id TEXT;
      ALTER TABLE coach_applications ADD COLUMN IF NOT EXISTS cv_file_name VARCHAR(200);
    `,
  },
  {
    name: '065_order_receipt_collection',
    sql: `
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS collected_at TIMESTAMPTZ;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS collected_by UUID REFERENCES users(id) ON DELETE SET NULL;
    `,
  },
  {
    name: '066_membership_phase3',
    sql: `
      CREATE TABLE IF NOT EXISTS member_guides (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title VARCHAR(160) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        category VARCHAR(20) NOT NULL CHECK (category IN ('grocery', 'cooking', 'mindset', 'workouts')),
        public_id TEXT NOT NULL,
        file_name VARCHAR(200) NOT NULL,
        bytes INT NOT NULL DEFAULT 0,
        sort_order INT NOT NULL DEFAULT 0,
        is_published BOOLEAN NOT NULL DEFAULT false,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_member_guides_published ON member_guides(is_published, category, sort_order);

      CREATE TABLE IF NOT EXISTS member_polls (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        question VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        opens_at TIMESTAMPTZ NOT NULL,
        closes_at TIMESTAMPTZ NOT NULL,
        closed_early_at TIMESTAMPTZ,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CHECK (closes_at > opens_at)
      );
      CREATE TABLE IF NOT EXISTS member_poll_options (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        poll_id UUID NOT NULL REFERENCES member_polls(id) ON DELETE CASCADE,
        label VARCHAR(120) NOT NULL,
        sort_order INT NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_member_poll_options_poll ON member_poll_options(poll_id, sort_order);
      -- One row per member per poll; changing a vote updates the row.
      CREATE TABLE IF NOT EXISTS member_votes (
        poll_id UUID NOT NULL REFERENCES member_polls(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        option_id UUID NOT NULL REFERENCES member_poll_options(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (poll_id, user_id)
      );
      CREATE INDEX IF NOT EXISTS idx_member_votes_option ON member_votes(option_id);

      CREATE TABLE IF NOT EXISTS live_qa_reminders (
        session_at TIMESTAMPTZ PRIMARY KEY,
        sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- Only switches on perks still carrying the original copy, so admin edits are kept.
      UPDATE member_perks SET status = 'on', link_url = '/dashboard/guides', button_label = 'Open the library'
      WHERE key = 'guides' AND status = 'coming_soon' AND description = 'Grocery, cooking, mindset and workout guides.';
      UPDATE member_perks
      SET status = 'on', settings = jsonb_build_object('zoom_url', '', 'next_at', '', 'title', '', 'notes', '')
      WHERE key = 'live_qa' AND status = 'coming_soon'
        AND description = 'A live Q&A on Zoom every month. The link and a reminder will be in your account.';
      UPDATE member_perks SET status = 'on', link_url = '/dashboard/vote', button_label = 'Vote now'
      WHERE key = 'member_vote' AND status = 'coming_soon' AND description = 'Vote on hike routes and next year''s events.';
    `,
  },
  {
    name: '067_privacy_consent',
    sql: `
      CREATE TABLE IF NOT EXISTS policy_documents (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        slug VARCHAR(40) NOT NULL CHECK (slug IN ('privacy-members', 'privacy-applicants', 'terms')),
        version VARCHAR(20) NOT NULL,
        title VARCHAR(200) NOT NULL,
        intro TEXT NOT NULL DEFAULT '',
        sections JSONB NOT NULL DEFAULT '[]'::jsonb,
        last_updated DATE NOT NULL DEFAULT CURRENT_DATE,
        is_material BOOLEAN NOT NULL DEFAULT false,
        status VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
        published_at TIMESTAMPTZ,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (slug, version)
      );
      CREATE INDEX IF NOT EXISTS idx_policy_documents_published ON policy_documents(slug, published_at DESC)
        WHERE status = 'published';

      CREATE TABLE IF NOT EXISTS privacy_settings (
        key VARCHAR(60) PRIMARY KEY,
        value JSONB NOT NULL,
        updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- Append-only: a withdrawn consent is a new row with granted = false.
      CREATE TABLE IF NOT EXISTS consent_records (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        coach_application_id UUID,
        consent_type VARCHAR(30) NOT NULL
          CHECK (consent_type IN ('terms_privacy', 'age_18_plus', 'marketing_email', 'applicant_privacy', 'captain_whatsapp')),
        granted BOOLEAN NOT NULL,
        policy_slug VARCHAR(40),
        policy_version VARCHAR(20),
        captain_id UUID,
        source VARCHAR(30) NOT NULL,
        ip_hash VARCHAR(64),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_consent_records_user ON consent_records(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_consent_records_application ON consent_records(coach_application_id);

      ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_version_accepted VARCHAR(20);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_accepted_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS age_confirmed_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS marketing_prompt_seen_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS deletion_requested_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS anonymised_at TIMESTAMPTZ;

      CREATE TABLE IF NOT EXISTS captain_whatsapp_shares (
        member_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        captain_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        enabled BOOLEAN NOT NULL DEFAULT false,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (member_id, captain_id)
      );
      CREATE INDEX IF NOT EXISTS idx_captain_whatsapp_shares_captain ON captain_whatsapp_shares(captain_id) WHERE enabled;

      ALTER TABLE coach_applications ADD COLUMN IF NOT EXISTS privacy_version_accepted VARCHAR(20);
      ALTER TABLE coach_applications ADD COLUMN IF NOT EXISTS privacy_agreed_at TIMESTAMPTZ;
      ALTER TABLE coach_applications ADD COLUMN IF NOT EXISTS hired_at TIMESTAMPTZ;
      ALTER TABLE coach_applications ADD COLUMN IF NOT EXISTS coaching_ended_at TIMESTAMPTZ;
      ALTER TABLE coach_applications ADD COLUMN IF NOT EXISTS delete_after TIMESTAMPTZ;
      ALTER TABLE coach_applications ALTER COLUMN agreed_storage_at DROP NOT NULL;
      UPDATE coach_applications SET delete_after = created_at + INTERVAL '12 months'
        WHERE delete_after IS NULL AND status <> 'accepted';
      UPDATE coach_applications SET hired_at = COALESCE(status_changed_at, updated_at)
        WHERE hired_at IS NULL AND status = 'accepted';

      ${buildPolicySeedSql()}
    `,
  },
  {
    name: '068_flash_sale_unlocks',
    sql: `
      -- A flash sale with no rows here is open to every ticket holder. A row with a NULL
      -- ticket_type_id unlocks the sale for any ticket to that event.
      CREATE TABLE IF NOT EXISTS flash_sale_unlocks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        flash_sale_id UUID NOT NULL REFERENCES flash_sales(id) ON DELETE CASCADE,
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        ticket_type_id UUID REFERENCES event_ticket_types(id) ON DELETE CASCADE
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uq_flash_sale_unlocks ON flash_sale_unlocks (
        flash_sale_id, event_id, COALESCE(ticket_type_id, '00000000-0000-0000-0000-000000000000'::uuid)
      );
      CREATE INDEX IF NOT EXISTS idx_flash_sale_unlocks_sale ON flash_sale_unlocks(flash_sale_id);
    `,
  },
  {
    name: '069_captain_dashboard',
    sql: `
      -- Who opened the captain dashboard or exported/copied a member list. Admin-only; kept 12 months.
      CREATE TABLE IF NOT EXISTS captain_access_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        region_id UUID REFERENCES regions(id) ON DELETE SET NULL,
        action VARCHAR(10) NOT NULL CHECK (action IN ('open', 'export', 'copy')),
        row_count INT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_captain_access_log_created ON captain_access_log(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_captain_access_log_user ON captain_access_log(user_id, created_at DESC);

      -- One row per browser per day that opened a zone link; visitor_id is a random id kept by the browser.
      CREATE TABLE IF NOT EXISTS referral_link_visits (
        region_id UUID NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
        visitor_id VARCHAR(40) NOT NULL,
        visit_date DATE NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (region_id, visitor_id, visit_date)
      );
      CREATE INDEX IF NOT EXISTS idx_referral_link_visits_region_date ON referral_link_visits(region_id, visit_date);
    `,
  },
  {
    name: '070_coach_role',
    sql: `
      CREATE TABLE IF NOT EXISTS coaches (
        user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        application_id UUID UNIQUE REFERENCES coach_applications(id) ON DELETE SET NULL,
        status VARCHAR(12) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active', 'suspended')),
        phone VARCHAR(20),
        terms_accepted_at TIMESTAMPTZ NOT NULL,
        terms_version VARCHAR(20),
        activated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_coaches_status ON coaches(status);

      CREATE TABLE IF NOT EXISTS coach_invitations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        application_id UUID NOT NULL REFERENCES coach_applications(id) ON DELETE CASCADE,
        email VARCHAR(255) NOT NULL,
        token_hash VARCHAR(64) NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_coach_invitations_application ON coach_invitations(application_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_coach_invitations_token ON coach_invitations(token_hash)
        WHERE used_at IS NULL;

      CREATE TABLE IF NOT EXISTS coach_program_assignments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        coach_id UUID NOT NULL REFERENCES coaches(user_id) ON DELETE CASCADE,
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,
        assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (coach_id, program_id)
      );
      CREATE INDEX IF NOT EXISTS idx_coach_program_assignments_program ON coach_program_assignments(program_id);

      ALTER TABLE coach_applications
        ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS idx_coach_applications_user ON coach_applications(user_id)
        WHERE user_id IS NOT NULL;

      -- Include every consent_type used by later migrations (e.g. progress_data in 084).
      -- This migration re-runs on every boot, so a narrower list would fail once those rows exist.
      ALTER TABLE consent_records DROP CONSTRAINT IF EXISTS consent_records_consent_type_check;
      ALTER TABLE consent_records ADD CONSTRAINT consent_records_consent_type_check
        CHECK (consent_type IN (
          'terms_privacy', 'age_18_plus', 'marketing_email', 'applicant_privacy',
          'captain_whatsapp', 'coach_terms', 'progress_data'
        ));
    `,
  },
  {
    name: '071_coach_reviews',
    sql: `
      CREATE TABLE IF NOT EXISTS coach_activity_reviews (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        coach_id UUID NOT NULL REFERENCES coaches(user_id) ON DELETE CASCADE,
        participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        activity_type VARCHAR(12) NOT NULL CHECK (activity_type IN ('session', 'checkin')),
        week INT NOT NULL CHECK (week > 0),
        day INT CHECK (day IS NULL OR day > 0),
        review_status VARCHAR(24) NOT NULL
          CHECK (review_status IN ('reviewed', 'needs_clarification', 'flagged')),
        note TEXT,
        reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT coach_activity_reviews_day_shape CHECK (
          (activity_type = 'session' AND day IS NOT NULL)
          OR (activity_type = 'checkin' AND day IS NULL)
        )
      );
      -- Separate unique indexes: NULL day on check-ins would not conflict under a plain UNIQUE.
      CREATE UNIQUE INDEX IF NOT EXISTS uq_coach_reviews_session
        ON coach_activity_reviews (coach_id, participant_id, program_id, week, day)
        WHERE activity_type = 'session';
      CREATE UNIQUE INDEX IF NOT EXISTS uq_coach_reviews_checkin
        ON coach_activity_reviews (coach_id, participant_id, program_id, week)
        WHERE activity_type = 'checkin';
      CREATE INDEX IF NOT EXISTS idx_coach_reviews_participant
        ON coach_activity_reviews (program_id, participant_id, reviewed_at DESC);
      CREATE INDEX IF NOT EXISTS idx_coach_reviews_queue
        ON coach_activity_reviews (coach_id, review_status, reviewed_at DESC);

      CREATE TABLE IF NOT EXISTS coach_feedback (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        coach_id UUID NOT NULL REFERENCES coaches(user_id) ON DELETE CASCADE,
        participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        related_review_id UUID REFERENCES coach_activity_reviews(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_coach_feedback_participant
        ON coach_feedback (program_id, participant_id, created_at DESC);
    `,
  },
  {
    name: '072_coach_messaging',
    sql: `
      -- One coach per program: keep newest assignment when duplicates exist
      DELETE FROM coach_program_assignments a
      USING coach_program_assignments b
      WHERE a.program_id = b.program_id
        AND (
          a.assigned_at < b.assigned_at
          OR (a.assigned_at = b.assigned_at AND a.id::text < b.id::text)
        );

      ALTER TABLE coach_program_assignments
        DROP CONSTRAINT IF EXISTS coach_program_assignments_coach_id_program_id_key;

      CREATE UNIQUE INDEX IF NOT EXISTS uq_coach_program_assignments_program
        ON coach_program_assignments(program_id);

      CREATE TABLE IF NOT EXISTS coach_conversations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (program_id, participant_id)
      );

      CREATE TABLE IF NOT EXISTS coach_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        conversation_id UUID NOT NULL REFERENCES coach_conversations(id) ON DELETE CASCADE,
        sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        read_at TIMESTAMPTZ
      );

      CREATE INDEX IF NOT EXISTS idx_coach_messages_conversation
        ON coach_messages(conversation_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_coach_conversations_last
        ON coach_conversations(last_message_at DESC);
    `,
  },
  {
    name: '073_credit_spend_targets',
    sql: `
      -- Ticket value can also be held against shop orders and medal batches.
      ALTER TABLE ticket_credit_uses
        ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS medal_batch_id UUID;
      CREATE INDEX IF NOT EXISTS idx_credit_uses_order ON ticket_credit_uses(order_id) WHERE order_id IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_credit_uses_medal_batch ON ticket_credit_uses(medal_batch_id) WHERE medal_batch_id IS NOT NULL;
    `,
  },
  {
    name: '074_memberships_over_limit',
    sql: `
      -- Older local DBs created memberships before over_limit existed in 062_membership.
      ALTER TABLE memberships
        ADD COLUMN IF NOT EXISTS over_limit BOOLEAN NOT NULL DEFAULT false;
    `,
  },
  {
    name: '075_private_ticket_types',
    sql: `
      -- Hidden ticket types reachable only via a stable /t/:token link (not listed on the public site).
      ALTER TABLE event_ticket_types
        ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS private_token TEXT;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_event_ticket_types_private_token
        ON event_ticket_types(private_token) WHERE private_token IS NOT NULL;
    `,
  },
  {
    name: '076_season_points',
    sql: `
      CREATE TABLE IF NOT EXISTS seasons (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(80) NOT NULL,
        starts_at TIMESTAMPTZ NOT NULL,
        ends_at TIMESTAMPTZ NOT NULL,
        frozen_at TIMESTAMPTZ,
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('upcoming', 'active', 'frozen', 'closed')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      INSERT INTO seasons (id, name, starts_at, ends_at, status)
      SELECT 'a1000000-0000-4000-8000-000000000001'::uuid,
             'Season 1',
             '2027-01-02 00:00:00+03'::timestamptz,
             '2027-07-31 23:59:59+03'::timestamptz,
             'active'
      WHERE NOT EXISTS (SELECT 1 FROM seasons WHERE name = 'Season 1');

      CREATE TABLE IF NOT EXISTS points_settings (
        id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        zone_run_points INT NOT NULL DEFAULT 10,
        common_run_points INT NOT NULL DEFAULT 15,
        hike_fitfest_points INT NOT NULL DEFAULT 30,
        marathon_points INT NOT NULL DEFAULT 30,
        streak_bonus_points INT NOT NULL DEFAULT 10,
        streak_length INT NOT NULL DEFAULT 4,
        scan_grace_hours INT NOT NULL DEFAULT 2,
        race_cutoff_at TIMESTAMPTZ NOT NULL DEFAULT '2027-03-31 20:59:59+00'::timestamptz,
        mom_reward_points INT NOT NULL DEFAULT 100,
        mombasa_min_saturdays INT NOT NULL DEFAULT 10,
        consistent_min_saturdays INT NOT NULL DEFAULT 8,
        zone_of_year_min_members INT NOT NULL DEFAULT 10,
        top_referrer_min INT NOT NULL DEFAULT 3,
        most_improved_min_finishes INT NOT NULL DEFAULT 10,
        common_run_distance_km NUMERIC(5,2) NOT NULL DEFAULT 10,
        spend_kes_per_point INT NOT NULL DEFAULT 50,
        redeem_kes_per_point INT NOT NULL DEFAULT 2,
        referral_reward_points INT NOT NULL DEFAULT 100,
        reward_expiry_months INT NOT NULL DEFAULT 12,
        rank_alert_gap INT NOT NULL DEFAULT 10,
        missing_scan_report_days INT NOT NULL DEFAULT 7,
        missing_scan_decide_days INT NOT NULL DEFAULT 7,
        captain_weight_attendance NUMERIC(5,2) NOT NULL DEFAULT 40,
        captain_weight_new_members NUMERIC(5,2) NOT NULL DEFAULT 30,
        captain_weight_feedback NUMERIC(5,2) NOT NULL DEFAULT 20,
        captain_weight_clean_scans NUMERIC(5,2) NOT NULL DEFAULT 10,
        captain_support_threshold NUMERIC(5,2) NOT NULL DEFAULT 50,
        trip_fee_set_aside_kes NUMERIC(10,2) NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ,
        updated_by UUID REFERENCES users(id) ON DELETE SET NULL
      );
      INSERT INTO points_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS fully_paid_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS referral_code VARCHAR(20);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_code
        ON users(referral_code) WHERE referral_code IS NOT NULL;
      UPDATE users u SET fully_paid_at = sub.first_paid
      FROM (
        SELECT user_id, MIN(paid_at) AS first_paid
        FROM memberships
        WHERE status = 'paid' AND paid_at IS NOT NULL
        GROUP BY user_id
      ) sub
      WHERE u.id = sub.user_id AND u.fully_paid_at IS NULL;

      ALTER TABLE regions ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ;

      ALTER TABLE events
        ADD COLUMN IF NOT EXISTS season_id UUID REFERENCES seasons(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS points_kind VARCHAR(20) NOT NULL DEFAULT 'none'
          CHECK (points_kind IN ('zone_run', 'common_run', 'hike', 'fit_fest', 'marathon', 'none')),
        ADD COLUMN IF NOT EXISTS ends_at TIMESTAMPTZ;
      UPDATE events SET season_id = (SELECT id FROM seasons WHERE name = 'Season 1' LIMIT 1)
      WHERE season_id IS NULL
        AND event_date >= '2027-01-02'::timestamptz
        AND event_date < '2027-08-01'::timestamptz;
      UPDATE events SET points_kind = 'common_run'
      WHERE is_community_run = true AND points_kind = 'none';

      CREATE TABLE IF NOT EXISTS points_ledger (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE RESTRICT,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        event_id UUID REFERENCES events(id) ON DELETE SET NULL,
        checkin_id UUID REFERENCES event_checkins(id) ON DELETE SET NULL,
        points INT NOT NULL,
        kind VARCHAR(20) NOT NULL CHECK (kind IN ('scan', 'streak_bonus', 'adjustment')),
        reason TEXT,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_points_ledger_user_season ON points_ledger(user_id, season_id);
      CREATE INDEX IF NOT EXISTS idx_points_ledger_season ON points_ledger(season_id, created_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_points_ledger_scan_checkin
        ON points_ledger(checkin_id) WHERE kind = 'scan' AND checkin_id IS NOT NULL;

      CREATE TABLE IF NOT EXISTS qr_secrets (
        user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        secret TEXT NOT NULL,
        rotated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS event_headcounts (
        event_id UUID PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
        count INT NOT NULL CHECK (count >= 0),
        entered_by UUID REFERENCES users(id) ON DELETE SET NULL,
        entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS missing_scan_reports (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
        note TEXT,
        decided_by UUID REFERENCES users(id) ON DELETE SET NULL,
        decided_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_id, event_id)
      );
      CREATE INDEX IF NOT EXISTS idx_missing_scan_pending
        ON missing_scan_reports(status, created_at) WHERE status = 'pending';

      CREATE TABLE IF NOT EXISTS points_flags (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        type VARCHAR(40) NOT NULL,
        event_id UUID REFERENCES events(id) ON DELETE SET NULL,
        captain_id UUID REFERENCES users(id) ON DELETE SET NULL,
        detail TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
        resolved_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_points_flags_open ON points_flags(created_at DESC) WHERE resolved_at IS NULL;

      CREATE TABLE IF NOT EXISTS zone_lock_snapshots (
        season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        zone_id UUID NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
        captain_id UUID REFERENCES captains(user_id) ON DELETE SET NULL,
        locked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (season_id, user_id)
      );

      CREATE TABLE IF NOT EXISTS zone_changes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        old_captain_id UUID REFERENCES captains(user_id) ON DELETE SET NULL,
        new_captain_id UUID REFERENCES captains(user_id) ON DELETE SET NULL,
        old_zone_id UUID REFERENCES regions(id) ON DELETE SET NULL,
        new_zone_id UUID REFERENCES regions(id) ON DELETE SET NULL,
        changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        reason TEXT,
        changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS reward_ledger (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        points INT NOT NULL,
        kind VARCHAR(20) NOT NULL
          CHECK (kind IN ('earn_spend', 'referral', 'redeem', 'expire', 'adjustment', 'mom_prize')),
        source_ref VARCHAR(100),
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        reason TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_reward_ledger_user ON reward_ledger(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_reward_ledger_expire
        ON reward_ledger(expires_at) WHERE kind IN ('earn_spend', 'referral', 'adjustment', 'mom_prize') AND points > 0;

      CREATE TABLE IF NOT EXISTS member_referrals (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        referrer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        referred_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'cleared', 'cancelled')),
        cleared_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (referred_id)
      );
      CREATE INDEX IF NOT EXISTS idx_member_referrals_referrer ON member_referrals(referrer_id, status);

      CREATE TABLE IF NOT EXISTS award_entries (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
        award VARCHAR(40) NOT NULL,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        source VARCHAR(20) NOT NULL DEFAULT 'self'
          CHECK (source IN ('self', 'nomination')),
        payload JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_award_entries_season ON award_entries(season_id, award);

      CREATE TABLE IF NOT EXISTS captain_feedback (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        month CHAR(7) NOT NULL,
        rating_1 SMALLINT NOT NULL CHECK (rating_1 BETWEEN 1 AND 5),
        rating_2 SMALLINT NOT NULL CHECK (rating_2 BETWEEN 1 AND 5),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_id, captain_id, month)
      );

      CREATE TABLE IF NOT EXISTS captain_scores (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
        zone_id UUID NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
        month CHAR(7) NOT NULL,
        attendance_growth NUMERIC(8,2) NOT NULL DEFAULT 0,
        new_members NUMERIC(8,2) NOT NULL DEFAULT 0,
        feedback NUMERIC(8,2) NOT NULL DEFAULT 0,
        clean_scans NUMERIC(8,2) NOT NULL DEFAULT 0,
        total NUMERIC(8,2) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (season_id, zone_id, month)
      );

      CREATE TABLE IF NOT EXISTS finish_times (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        seconds INT NOT NULL CHECK (seconds > 0),
        recorded_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (event_id, user_id)
      );
      CREATE INDEX IF NOT EXISTS idx_finish_times_user ON finish_times(user_id, created_at);
    `,
  },
  {
    name: '077_points_gaps',
    sql: `
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS points_disqualified_season_id UUID REFERENCES seasons(id) ON DELETE SET NULL;

      ALTER TABLE orders
        ADD COLUMN IF NOT EXISTS reward_points_applied INT NOT NULL DEFAULT 0;

      ALTER TABLE announcements
        ADD COLUMN IF NOT EXISTS target_user_id UUID REFERENCES users(id) ON DELETE CASCADE;

      CREATE INDEX IF NOT EXISTS idx_announcements_target_user
        ON announcements(target_user_id) WHERE target_user_id IS NOT NULL;

      CREATE TABLE IF NOT EXISTS points_alert_claims (
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        kind VARCHAR(40) NOT NULL,
        period_key VARCHAR(40) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, kind, period_key)
      );

      CREATE TABLE IF NOT EXISTS points_disputes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'approved', 'rejected')),
        decided_by UUID REFERENCES users(id) ON DELETE SET NULL,
        decided_at TIMESTAMPTZ,
        coach_id UUID REFERENCES users(id) ON DELETE SET NULL,
        other_captain_id UUID REFERENCES users(id) ON DELETE SET NULL,
        decision_note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_points_disputes_pending
        ON points_disputes(status, created_at) WHERE status = 'pending';

      CREATE TABLE IF NOT EXISTS award_winners (
        season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
        award VARCHAR(40) NOT NULL,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        decided_by UUID REFERENCES users(id) ON DELETE SET NULL,
        decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (season_id, award)
      );
    `,
  },
  {
    name: '078_finder_body_photo_meta',
    sql: `
      CREATE TABLE IF NOT EXISTS finder_body_photo_meta (
        slot VARCHAR(40) PRIMARY KEY,
        label TEXT NOT NULL,
        bf_min NUMERIC(4,1),
        bf_max NUMERIC(4,1),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_by UUID REFERENCES users(id) ON DELETE SET NULL
      );
    `,
  },
  {
    name: '079_find_client_story_meta',
    sql: `
      CREATE TABLE IF NOT EXISTS find_client_story_meta (
        slot VARCHAR(40) PRIMARY KEY,
        category VARCHAR(60) NOT NULL,
        quote TEXT NOT NULL,
        client_name VARCHAR(120) NOT NULL,
        result VARCHAR(160) NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_by UUID REFERENCES users(id) ON DELETE SET NULL
      );
    `,
  },
  {
    name: '080_event_other_revenues',
    sql: `
      CREATE TABLE IF NOT EXISTS event_other_revenues (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        label VARCHAR(150) NOT NULL,
        amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
        created_by UUID REFERENCES users(id),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_event_other_revenues_event ON event_other_revenues(event_id);
      ALTER TABLE event_settlements ADD COLUMN IF NOT EXISTS other_revenue NUMERIC(12,2) NOT NULL DEFAULT 0;
    `,
  },
  {
    name: '081_finder_slot_meta',
    sql: `
      CREATE TABLE IF NOT EXISTS finder_slot_meta (
        slot VARCHAR(50) PRIMARY KEY,
        badge VARCHAR(60),
        caption VARCHAR(160),
        quote TEXT,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_by UUID REFERENCES users(id) ON DELETE SET NULL
      );
    `,
  },
  {
    name: '082_gender_batches_freeze',
    sql: `
      -- Gender decides which coach group (women's or men's) a member joins.
      ALTER TABLE users ADD COLUMN IF NOT EXISTS gender VARCHAR(5);
      ALTER TABLE users DROP CONSTRAINT IF EXISTS users_gender_check;
      ALTER TABLE users ADD CONSTRAINT users_gender_check CHECK (gender IS NULL OR gender IN ('woman', 'man'));

      -- Fill gender from finder answers where the member already gave them.
      UPDATE users u
      SET gender = CASE s.sex WHEN 'women' THEN 'woman' WHEN 'men' THEN 'man' END
      FROM (
        SELECT DISTINCT ON (user_id) user_id, quiz_answers #>> '{answers,sex}' AS sex
        FROM program_enrollments
        WHERE quiz_answers IS NOT NULL AND quiz_answers #>> '{answers,sex}' IN ('women', 'men')
        ORDER BY user_id, enrolled_at DESC
      ) s
      WHERE u.id = s.user_id AND u.gender IS NULL;

      -- Monthly batches: weeks open on set dates, one at a time.
      CREATE TABLE IF NOT EXISTS program_batches (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        name VARCHAR(80) NOT NULL,
        start_date DATE NOT NULL,
        enrol_closes_on DATE NOT NULL,
        graduation_date DATE,
        status VARCHAR(12) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled')),
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT program_batches_close_before_start CHECK (enrol_closes_on <= start_date)
      );
      CREATE INDEX IF NOT EXISTS idx_program_batches_program ON program_batches(program_id, start_date);

      CREATE TABLE IF NOT EXISTS program_batch_weeks (
        batch_id UUID NOT NULL REFERENCES program_batches(id) ON DELETE CASCADE,
        week INT NOT NULL CHECK (week > 0),
        opens_on DATE NOT NULL,
        PRIMARY KEY (batch_id, week)
      );

      -- Members enrolled before batches existed keep batch_id NULL and stay on the check-in-only rule.
      ALTER TABLE program_enrollments
        ADD COLUMN IF NOT EXISTS batch_id UUID REFERENCES program_batches(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS idx_program_enrollments_batch ON program_enrollments(batch_id) WHERE batch_id IS NOT NULL;

      ALTER TABLE signups
        ADD COLUMN IF NOT EXISTS batch_id UUID REFERENCES program_batches(id) ON DELETE SET NULL;

      -- One whole-week freeze per program enrolment, started by the member.
      CREATE TABLE IF NOT EXISTS program_freezes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        enrollment_id UUID NOT NULL UNIQUE REFERENCES program_enrollments(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        program VARCHAR(40) NOT NULL,
        starts_on DATE NOT NULL,
        ends_on DATE NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT program_freezes_window CHECK (ends_on > starts_on)
      );
      CREATE INDEX IF NOT EXISTS idx_program_freezes_user ON program_freezes(user_id, program);
    `,
  },
  {
    name: '083_coach_home_members_messages',
    sql: `
      -- One row per member per day they used the app. Feeds the coach's weekly sign-ins chart.
      CREATE TABLE IF NOT EXISTS member_activity_days (
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        day DATE NOT NULL,
        PRIMARY KEY (user_id, day)
      );
      CREATE INDEX IF NOT EXISTS idx_member_activity_days_day ON member_activity_days(day);

      -- Automatic messages (welcome, pain flag) are marked so they never clear the reply clock.
      ALTER TABLE coach_messages ADD COLUMN IF NOT EXISTS kind VARCHAR(12) NOT NULL DEFAULT 'message';
      ALTER TABLE coach_messages DROP CONSTRAINT IF EXISTS coach_messages_kind_check;
      ALTER TABLE coach_messages
        ADD CONSTRAINT coach_messages_kind_check CHECK (kind IN ('message', 'welcome', 'pain_flag'));
      CREATE UNIQUE INDEX IF NOT EXISTS idx_coach_messages_one_welcome
        ON coach_messages(conversation_id) WHERE kind = 'welcome';

      ALTER TABLE coaches ADD COLUMN IF NOT EXISTS welcome_template TEXT;

      CREATE TABLE IF NOT EXISTS coach_saved_replies (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        coach_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(60) NOT NULL,
        body TEXT NOT NULL,
        sort_order INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_coach_saved_replies_coach ON coach_saved_replies(coach_id, sort_order);

      -- A coach's pain or injury flag for a member. Admins mark it handled.
      CREATE TABLE IF NOT EXISTS coach_pain_flags (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        coach_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        message_id UUID REFERENCES coach_messages(id) ON DELETE SET NULL,
        coach_note TEXT,
        status VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'handled')),
        handled_by UUID REFERENCES users(id) ON DELETE SET NULL,
        handled_at TIMESTAMPTZ,
        email_sent_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_coach_pain_flags_status ON coach_pain_flags(status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_coach_pain_flags_member ON coach_pain_flags(participant_id, program_id);

      -- A win the coach has replied to leaves the wins feed.
      CREATE TABLE IF NOT EXISTS coach_win_replies (
        coach_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        win_key VARCHAR(160) NOT NULL,
        replied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (coach_id, win_key)
      );
    `,
  },
  {
    name: '084_member_page',
    sql: `
      -- A coach's private notes about a member. Always read with the coach's own id.
      CREATE TABLE IF NOT EXISTS coach_member_notes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        coach_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_coach_member_notes_lookup
        ON coach_member_notes(coach_id, participant_id, program_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_coach_member_notes_participant ON coach_member_notes(participant_id);

      -- A weigh-in and photo set a member adds at the start, halfway or finish, or at any time.
      CREATE TABLE IF NOT EXISTS member_progress_entries (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        enrollment_id UUID NOT NULL REFERENCES program_enrollments(id) ON DELETE CASCADE,
        checkpoint VARCHAR(8) NOT NULL CHECK (checkpoint IN ('start', 'halfway', 'finish', 'extra')),
        weight_kg NUMERIC(5,1) CHECK (weight_kg IS NULL OR (weight_kg >= 25 AND weight_kg <= 400)),
        taken_on DATE NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_member_progress_one_checkpoint
        ON member_progress_entries(enrollment_id, checkpoint) WHERE checkpoint <> 'extra';
      CREATE INDEX IF NOT EXISTS idx_member_progress_entries_user ON member_progress_entries(user_id, program_id, taken_on);

      -- Photos are stored privately; only the Cloudinary id is kept here.
      CREATE TABLE IF NOT EXISTS member_progress_photos (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        entry_id UUID NOT NULL REFERENCES member_progress_entries(id) ON DELETE CASCADE,
        angle VARCHAR(5) NOT NULL CHECK (angle IN ('front', 'side', 'back')),
        public_id VARCHAR(255) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (entry_id, angle)
      );

      -- Who opened a member's progress, kept for 12 months.
      CREATE TABLE IF NOT EXISTS member_progress_views (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        coach_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_member_progress_views_participant ON member_progress_views(participant_id, viewed_at DESC);

      ALTER TABLE consent_records DROP CONSTRAINT IF EXISTS consent_records_consent_type_check;
      ALTER TABLE consent_records ADD CONSTRAINT consent_records_consent_type_check
        CHECK (consent_type IN (
          'terms_privacy', 'age_18_plus', 'marketing_email', 'applicant_privacy',
          'captain_whatsapp', 'coach_terms', 'progress_data'
        ));
    `,
  },
  {
    name: '085_december_bonuses_granted',
    sql: `
      -- Snapshot of December offer bonuses locked in at paid Finder activation.
      ALTER TABLE program_enrollments
        ADD COLUMN IF NOT EXISTS bonuses_granted JSONB;
    `,
  },
  {
    name: '086_december_bonus_guides',
    sql: `
      -- PDF assets for the six December offer bonuses (separate from member_guides).
      CREATE TABLE IF NOT EXISTS december_bonus_guides (
        bonus_number SMALLINT PRIMARY KEY CHECK (bonus_number BETWEEN 1 AND 6),
        title VARCHAR(160) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        public_id TEXT NOT NULL,
        file_name VARCHAR(200) NOT NULL,
        bytes INT NOT NULL DEFAULT 0,
        is_published BOOLEAN NOT NULL DEFAULT false,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `,
  },
  {
    name: '087_finder_leads',
    sql: `
      -- Lean capture for people who finish Find My Program but do not pay.
      CREATE TABLE IF NOT EXISTS finder_leads (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(150) NOT NULL,
        name VARCHAR(100),
        program VARCHAR(40),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        reminder_count SMALLINT NOT NULL DEFAULT 0,
        last_reminded_at TIMESTAMPTZ,
        converted_at TIMESTAMPTZ,
        unsubscribed_at TIMESTAMPTZ
      );
      -- Email is always stored lowercased by the API.
      CREATE UNIQUE INDEX IF NOT EXISTS uq_finder_leads_email ON finder_leads (email);
      CREATE INDEX IF NOT EXISTS idx_finder_leads_remind
        ON finder_leads (converted_at, unsubscribed_at, reminder_count, created_at);
    `,
  },
  {
    // programs.id and enrollments already allow 40; signups was left at 20 and broke Finder checkout.
    name: '088_signups_program_varchar',
    sql: `
      ALTER TABLE signups ALTER COLUMN program TYPE VARCHAR(40);
    `,
  },
  {
    name: '089_program_commission_10_percent',
    sql: `
      -- Program commission rate moved from 30% to 10%. Reprice unpaid rows; leave paid history alone.
      UPDATE captain_commissions
      SET rate = 0.10,
          amount = ROUND(base_amount * 0.10, 2)
      WHERE source_type = 'program'
        AND status IN ('pending', 'approved');
    `,
  },
  {
    name: '090_finder_funnel_events',
    sql: `
      -- Anonymous Find My Program step traffic for drop-off charts (no quiz answers).
      CREATE TABLE IF NOT EXISTS finder_funnel_events (
        id BIGSERIAL PRIMARY KEY,
        session_id UUID NOT NULL,
        step_id VARCHAR(40) NOT NULL,
        event VARCHAR(16) NOT NULL CHECK (event IN ('view', 'complete', 'abandon')),
        phase VARCHAR(24),
        goal VARCHAR(40),
        sex VARCHAR(10),
        program_id VARCHAR(40),
        is_returning BOOLEAN,
        occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_finder_funnel_occurred ON finder_funnel_events (occurred_at);
      CREATE INDEX IF NOT EXISTS idx_finder_funnel_step ON finder_funnel_events (step_id, occurred_at);
      CREATE INDEX IF NOT EXISTS idx_finder_funnel_session ON finder_funnel_events (session_id, occurred_at);
    `,
  },
  {
    name: '091_coach_groups',
    sql: `
      -- One shared group chat per program and gender, led by the assigned coach.
      CREATE TABLE IF NOT EXISTS coach_groups (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        gender VARCHAR(5) NOT NULL CHECK (gender IN ('woman', 'man')),
        posting_mode VARCHAR(12) NOT NULL DEFAULT 'everyone' CHECK (posting_mode IN ('everyone', 'coaches_only')),
        auto_post_settings JSONB NOT NULL DEFAULT '{"first_session":true,"full_week":true,"streak":true,"finished":true}'::jsonb,
        pinned_message_id UUID,
        archived_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (program_id, gender)
      );
      CREATE INDEX IF NOT EXISTS idx_coach_groups_program ON coach_groups(program_id);

      CREATE TABLE IF NOT EXISTS coach_group_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        group_id UUID NOT NULL REFERENCES coach_groups(id) ON DELETE CASCADE,
        sender_id UUID REFERENCES users(id) ON DELETE SET NULL,
        kind VARCHAR(16) NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'week_sheet', 'auto_win')),
        body TEXT NOT NULL,
        meta JSONB,
        removed_at TIMESTAMPTZ,
        removed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_coach_group_messages_group ON coach_group_messages(group_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS coach_group_reactions (
        message_id UUID NOT NULL REFERENCES coach_group_messages(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        emoji VARCHAR(16) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (message_id, user_id, emoji)
      );

      CREATE TABLE IF NOT EXISTS coach_group_reads (
        group_id UUID NOT NULL REFERENCES coach_groups(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (group_id, user_id)
      );

      -- Backfill women's and men's groups for every program already assigned to a coach.
      INSERT INTO coach_groups (program_id, gender)
      SELECT DISTINCT cpa.program_id, g.gender
      FROM coach_program_assignments cpa
      CROSS JOIN (VALUES ('woman'), ('man')) AS g(gender)
      ON CONFLICT (program_id, gender) DO NOTHING;
    `,
  },
  {
    name: '092_coach_schedule',
    sql: `
      -- Private coach notes about a whole program (not per-member notes).
      CREATE TABLE IF NOT EXISTS coach_program_notes (
        coach_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        body TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (coach_id, program_id)
      );

      -- Report a problem: coach note emailed to every admin.
      CREATE TABLE IF NOT EXISTS coach_program_reports (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        coach_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        note TEXT NOT NULL,
        email_sent_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_coach_program_reports_program ON coach_program_reports(program_id, created_at DESC);

      -- Sunday check-in settings: one Zoom call per program covering both gender groups.
      CREATE TABLE IF NOT EXISTS coach_sunday_settings (
        program_id VARCHAR(40) PRIMARY KEY REFERENCES programs(id) ON DELETE CASCADE,
        zoom_link TEXT,
        agenda JSONB NOT NULL DEFAULT '{}'::jsonb,
        enabled BOOLEAN NOT NULL DEFAULT TRUE,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS coach_sunday_occurrences (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        call_date DATE NOT NULL,
        starts_at TIMESTAMPTZ NOT NULL,
        zoom_link TEXT,
        agenda JSONB NOT NULL DEFAULT '{}'::jsonb,
        recording_url TEXT,
        held_at TIMESTAMPTZ,
        recap_sent_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (program_id, call_date)
      );
      CREATE INDEX IF NOT EXISTS idx_coach_sunday_occurrences_program ON coach_sunday_occurrences(program_id, call_date DESC);

      CREATE TABLE IF NOT EXISTS coach_sunday_attendance (
        occurrence_id UUID NOT NULL REFERENCES coach_sunday_occurrences(id) ON DELETE CASCADE,
        participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status VARCHAR(20) NOT NULL CHECK (status IN ('joined_live', 'watched_recording', 'missed')),
        marked_by UUID REFERENCES users(id) ON DELETE SET NULL,
        marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (occurrence_id, participant_id)
      );

      CREATE TABLE IF NOT EXISTS coach_sunday_reminders (
        occurrence_id UUID NOT NULL REFERENCES coach_sunday_occurrences(id) ON DELETE CASCADE,
        channel VARCHAR(8) NOT NULL CHECK (channel IN ('email', 'group')),
        stage VARCHAR(16) NOT NULL CHECK (stage IN ('saturday_eve', 'hour_before')),
        sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (occurrence_id, channel, stage)
      );

      -- Coach reply windows shown to members.
      CREATE TABLE IF NOT EXISTS coach_availability (
        coach_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        note TEXT NOT NULL DEFAULT 'Replies within 6 hours',
        timezone TEXT NOT NULL DEFAULT 'Africa/Nairobi',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS coach_availability_slots (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        coach_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
        start_minute SMALLINT NOT NULL CHECK (start_minute >= 0 AND start_minute < 1440),
        end_minute SMALLINT NOT NULL CHECK (end_minute > 0 AND end_minute <= 1440),
        CHECK (end_minute > start_minute),
        UNIQUE (coach_id, weekday, start_minute, end_minute)
      );
      CREATE INDEX IF NOT EXISTS idx_coach_availability_slots_coach ON coach_availability_slots(coach_id);

      -- Simple group sessions: Q&A, graduation, Saturday community run.
      CREATE TABLE IF NOT EXISTS coach_sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        coach_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        program_id VARCHAR(40) REFERENCES programs(id) ON DELETE CASCADE,
        kind VARCHAR(16) NOT NULL CHECK (kind IN ('qa', 'graduation', 'saturday_run')),
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        starts_at TIMESTAMPTZ NOT NULL,
        duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes > 0 AND duration_minutes <= 480),
        seat_limit INTEGER CHECK (seat_limit IS NULL OR (seat_limit > 0 AND seat_limit <= 500)),
        repeat VARCHAR(12) NOT NULL DEFAULT 'none' CHECK (repeat IN ('none', 'weekly', 'monthly')),
        series_id UUID NOT NULL DEFAULT gen_random_uuid(),
        cancelled_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_coach_sessions_coach ON coach_sessions(coach_id, starts_at);
      CREATE INDEX IF NOT EXISTS idx_coach_sessions_program ON coach_sessions(program_id, starts_at);
      CREATE INDEX IF NOT EXISTS idx_coach_sessions_series ON coach_sessions(series_id);

      CREATE TABLE IF NOT EXISTS coach_session_attendance (
        session_id UUID NOT NULL REFERENCES coach_sessions(id) ON DELETE CASCADE,
        participant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status VARCHAR(12) NOT NULL CHECK (status IN ('attended', 'missed')),
        marked_by UUID REFERENCES users(id) ON DELETE SET NULL,
        marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (session_id, participant_id)
      );
    `,
  },
  {
    name: '093_coach_pay',
    sql: `
      -- M-Pesa number for coach commission payouts (admin records receipts manually).
      ALTER TABLE coaches ADD COLUMN IF NOT EXISTS payout_phone VARCHAR(15);

      CREATE TABLE IF NOT EXISTS coach_commissions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        coach_id UUID NOT NULL REFERENCES coaches(user_id) ON DELETE CASCADE,
        member_id UUID REFERENCES users(id) ON DELETE SET NULL,
        program_id VARCHAR(40) NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
        source_type VARCHAR(20) NOT NULL DEFAULT 'program' CHECK (source_type IN ('program')),
        source_id UUID NOT NULL,
        base_amount NUMERIC(12,2) NOT NULL CHECK (base_amount >= 0),
        rate NUMERIC(5,4) NOT NULL DEFAULT 0.30 CHECK (rate >= 0 AND rate <= 1),
        amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
        status VARCHAR(12) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'approved', 'paid', 'reversed')),
        payout_id UUID,
        approved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (source_type, source_id)
      );
      CREATE INDEX IF NOT EXISTS idx_coach_commissions_coach ON coach_commissions(coach_id, status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_coach_commissions_status ON coach_commissions(status, created_at DESC);

      CREATE TABLE IF NOT EXISTS coach_payouts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        coach_id UUID NOT NULL REFERENCES coaches(user_id) ON DELETE CASCADE,
        amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
        mpesa_receipt VARCHAR(100) NOT NULL,
        payout_phone VARCHAR(15),
        note TEXT,
        paid_by UUID REFERENCES users(id) ON DELETE SET NULL,
        paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_coach_payouts_coach ON coach_payouts(coach_id, paid_at DESC);

      ALTER TABLE coach_commissions
        DROP CONSTRAINT IF EXISTS coach_commissions_payout_id_fkey;
      ALTER TABLE coach_commissions
        ADD CONSTRAINT coach_commissions_payout_id_fkey
        FOREIGN KEY (payout_id) REFERENCES coach_payouts(id) ON DELETE SET NULL;
    `,
  },
  {
    name: '094_captain_member_actions',
    sql: `
      CREATE TABLE IF NOT EXISTS captain_member_actions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        member_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        kind VARCHAR(20) NOT NULL CHECK (kind IN ('welcome', 'follow_up')),
        channel VARCHAR(20) NOT NULL CHECK (channel IN ('whatsapp', 'logged_only')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uq_captain_welcome
        ON captain_member_actions (captain_id, member_id) WHERE kind = 'welcome';
      CREATE INDEX IF NOT EXISTS idx_captain_actions_member
        ON captain_member_actions (member_id, kind, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_captain_actions_captain_month
        ON captain_member_actions (captain_id, kind, created_at DESC);
    `,
  },
  {
    name: '095_captain_messaging',
    sql: `
      CREATE TABLE IF NOT EXISTS captain_conversations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        member_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (captain_id, member_id)
      );
      CREATE INDEX IF NOT EXISTS idx_captain_conversations_last
        ON captain_conversations(last_message_at DESC);
      CREATE INDEX IF NOT EXISTS idx_captain_conversations_member
        ON captain_conversations(member_id, last_message_at DESC);

      CREATE TABLE IF NOT EXISTS captain_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        conversation_id UUID NOT NULL REFERENCES captain_conversations(id) ON DELETE CASCADE,
        sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        kind VARCHAR(12) NOT NULL DEFAULT 'message'
          CHECK (kind IN ('message', 'welcome', 'follow_up')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        read_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_captain_messages_conversation
        ON captain_messages(conversation_id, created_at);

      ALTER TABLE captain_member_actions DROP CONSTRAINT IF EXISTS captain_member_actions_channel_check;
      ALTER TABLE captain_member_actions
        ADD CONSTRAINT captain_member_actions_channel_check
        CHECK (channel IN ('whatsapp', 'logged_only', 'app'));
    `,
  },
  {
    name: '096_captain_points',
    sql: `
      CREATE TABLE IF NOT EXISTS captain_points_settings (
        id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        lead_saturday_points INT NOT NULL DEFAULT 10,
        lead_midweek_points INT NOT NULL DEFAULT 8,
        present_community_points INT NOT NULL DEFAULT 10,
        host_community_points INT NOT NULL DEFAULT 30,
        present_paid_points INT NOT NULL DEFAULT 15,
        meeting_points INT NOT NULL DEFAULT 10,
        report_on_time_points INT NOT NULL DEFAULT 10,
        scan_saturday_points INT NOT NULL DEFAULT 1,
        scan_community_points INT NOT NULL DEFAULT 2,
        scan_paid_points INT NOT NULL DEFAULT 4,
        signup_activity_points INT NOT NULL DEFAULT 3,
        signup_activity_cap INT NOT NULL DEFAULT 60,
        welcome_points INT NOT NULL DEFAULT 2,
        friend_referral_points INT NOT NULL DEFAULT 5,
        membership_points INT NOT NULL DEFAULT 15,
        program_points INT NOT NULL DEFAULT 15,
        merch_points INT NOT NULL DEFAULT 3,
        follow_up_points INT NOT NULL DEFAULT 1,
        follow_up_cap INT NOT NULL DEFAULT 30,
        whatsapp_share_goal_points INT NOT NULL DEFAULT 10,
        saturday_attendance_bonus_points INT NOT NULL DEFAULT 15,
        miss_paid_penalty INT NOT NULL DEFAULT 150,
        miss_host_community_penalty INT NOT NULL DEFAULT 100,
        miss_lead_saturday_penalty INT NOT NULL DEFAULT 30,
        miss_community_penalty INT NOT NULL DEFAULT 30,
        miss_meeting_penalty INT NOT NULL DEFAULT 20,
        report_late_penalty INT NOT NULL DEFAULT 20,
        rule_break_penalty INT NOT NULL DEFAULT 50,
        serious_breach_penalty INT NOT NULL DEFAULT 150,
        monthly_safe_line INT NOT NULL DEFAULT 100,
        points_start_month CHAR(7) NOT NULL DEFAULT '2026-12',
        updated_at TIMESTAMPTZ,
        updated_by UUID REFERENCES users(id) ON DELETE SET NULL
      );
      INSERT INTO captain_points_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

      CREATE TABLE IF NOT EXISTS captain_points_ledger (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        points INT NOT NULL,
        kind VARCHAR(40) NOT NULL,
        month CHAR(7) NOT NULL,
        note TEXT,
        source_type VARCHAR(40),
        source_id UUID,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_captain_points_ledger_captain_month
        ON captain_points_ledger(captain_id, month, created_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_captain_points_source
        ON captain_points_ledger(kind, source_type, source_id)
        WHERE source_type IS NOT NULL AND source_id IS NOT NULL;

      ALTER TABLE events ADD COLUMN IF NOT EXISTS lead_captain_id UUID REFERENCES captains(user_id) ON DELETE SET NULL;
      ALTER TABLE events ADD COLUMN IF NOT EXISTS host_region_id UUID REFERENCES regions(id) ON DELETE SET NULL;

      CREATE TABLE IF NOT EXISTS captain_event_attendance (
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        status VARCHAR(12) NOT NULL CHECK (status IN ('present', 'absent', 'excused')),
        role VARCHAR(12) NOT NULL DEFAULT 'attendee'
          CHECK (role IN ('attendee', 'lead', 'host')),
        waived BOOLEAN NOT NULL DEFAULT false,
        note TEXT,
        confirmed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (event_id, captain_id)
      );

      CREATE TABLE IF NOT EXISTS captain_meetings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title TEXT NOT NULL DEFAULT 'Bi-weekly meeting',
        meeting_at TIMESTAMPTZ NOT NULL,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_captain_meetings_at ON captain_meetings(meeting_at DESC);

      CREATE TABLE IF NOT EXISTS captain_meeting_attendance (
        meeting_id UUID NOT NULL REFERENCES captain_meetings(id) ON DELETE CASCADE,
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        status VARCHAR(12) NOT NULL CHECK (status IN ('present', 'absent', 'excused')),
        waived BOOLEAN NOT NULL DEFAULT false,
        note TEXT,
        confirmed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (meeting_id, captain_id)
      );

      CREATE TABLE IF NOT EXISTS captain_reports (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        period_key VARCHAR(20) NOT NULL,
        status VARCHAR(12) NOT NULL CHECK (status IN ('on_time', 'late', 'missing')),
        submitted_at TIMESTAMPTZ,
        decided_by UUID REFERENCES users(id) ON DELETE SET NULL,
        decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        note TEXT,
        UNIQUE (captain_id, period_key)
      );

      CREATE TABLE IF NOT EXISTS captain_whatsapp_group_sizes (
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        month CHAR(7) NOT NULL,
        headcount INT NOT NULL CHECK (headcount >= 0),
        entered_by UUID REFERENCES users(id) ON DELETE SET NULL,
        entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (captain_id, month)
      );

      CREATE TABLE IF NOT EXISTS captain_rule_breaks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        severity VARCHAR(12) NOT NULL CHECK (severity IN ('rule', 'serious')),
        points INT NOT NULL,
        reason TEXT NOT NULL,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_captain_rule_breaks_captain
        ON captain_rule_breaks(captain_id, created_at DESC);
    `,
  },
  {
    name: '097_signup_paystack',
    sql: `
      ALTER TABLE signups
        ADD COLUMN IF NOT EXISTS payment_provider VARCHAR(20);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_signups_paystack_ref
        ON signups (checkout_request_id)
        WHERE payment_provider = 'paystack' AND checkout_request_id IS NOT NULL;
    `,
  },
  {
    name: '098_batch_places_limit',
    sql: `
      ALTER TABLE program_batches
        ADD COLUMN IF NOT EXISTS places_limit INT NOT NULL DEFAULT 100;
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'program_batches_places_limit_positive'
        ) THEN
          ALTER TABLE program_batches
            ADD CONSTRAINT program_batches_places_limit_positive CHECK (places_limit > 0);
        END IF;
      END $$;
    `,
  },
  {
    name: '099_captain_ladder',
    sql: `
      ALTER TABLE captain_points_settings
        ADD COLUMN IF NOT EXISTS relegation_score_line INT NOT NULL DEFAULT 60,
        ADD COLUMN IF NOT EXISTS warnings_start_month CHAR(7) NOT NULL DEFAULT '2027-01',
        ADD COLUMN IF NOT EXISTS ladder_steps JSONB NOT NULL DEFAULT '[
          {"share":0.125,"points":250},
          {"share":0.15,"points":700},
          {"share":0.175,"points":2000},
          {"share":0.20,"points":4000},
          {"share":0.225,"points":5550},
          {"share":0.25,"points":7200},
          {"share":0.275,"points":8900},
          {"share":0.30,"points":10700}
        ]'::jsonb;

      UPDATE captains c
      SET commission_rate = r.commission_rate
      FROM regions r
      WHERE r.id = c.region_id
        AND c.commission_rate = 0.10
        AND r.commission_rate IS DISTINCT FROM 0.10;

      CREATE TABLE IF NOT EXISTS captain_ladder_offsets (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        month CHAR(7) NOT NULL,
        points INT NOT NULL,
        reason VARCHAR(20) NOT NULL CHECK (reason IN ('relegation', 'demotion')),
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (captain_id, month, reason)
      );
      CREATE INDEX IF NOT EXISTS idx_captain_ladder_offsets_captain
        ON captain_ladder_offsets(captain_id);

      CREATE TABLE IF NOT EXISTS captain_month_closes (
        month CHAR(7) PRIMARY KEY,
        status VARCHAR(12) NOT NULL CHECK (status IN ('draft', 'closed')),
        drafted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        closed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        closed_at TIMESTAMPTZ
      );

      CREATE TABLE IF NOT EXISTS captain_month_results (
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        month CHAR(7) NOT NULL,
        month_score INT NOT NULL,
        raw_total INT NOT NULL,
        ladder_total INT NOT NULL,
        outcome VARCHAR(16) NOT NULL
          CHECK (outcome IN ('practice', 'safe', 'warning', 'relegated', 'demoted')),
        rate_before NUMERIC(5,4) NOT NULL,
        rate_after NUMERIC(5,4) NOT NULL,
        needs_hc_review BOOLEAN NOT NULL DEFAULT false,
        PRIMARY KEY (captain_id, month)
      );
      CREATE INDEX IF NOT EXISTS idx_captain_month_results_month
        ON captain_month_results(month, outcome);

      CREATE TABLE IF NOT EXISTS captain_raise_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        from_rate NUMERIC(5,4) NOT NULL,
        to_rate NUMERIC(5,4) NOT NULL,
        ladder_total INT NOT NULL,
        eligible_month CHAR(7) NOT NULL,
        status VARCHAR(12) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'approved', 'rejected')),
        decided_by UUID REFERENCES users(id) ON DELETE SET NULL,
        decided_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uq_captain_raise_pending
        ON captain_raise_requests(captain_id)
        WHERE status = 'pending';
      CREATE INDEX IF NOT EXISTS idx_captain_raise_requests_status
        ON captain_raise_requests(status, created_at DESC);
    `,
  },
  {
    name: '100_member_care',
    sql: `
      ALTER TABLE captain_points_settings
        ADD COLUMN IF NOT EXISTS new_member_days INT NOT NULL DEFAULT 28,
        ADD COLUMN IF NOT EXISTS at_risk_saturdays INT NOT NULL DEFAULT 4,
        ADD COLUMN IF NOT EXISTS flagged_saturdays INT NOT NULL DEFAULT 6,
        ADD COLUMN IF NOT EXISTS flag_min_follow_ups INT NOT NULL DEFAULT 2,
        ADD COLUMN IF NOT EXISTS removal_saturdays INT NOT NULL DEFAULT 2,
        ADD COLUMN IF NOT EXISTS excuse_max_days INT NOT NULL DEFAULT 28,
        ADD COLUMN IF NOT EXISTS flagged_return_points INT NOT NULL DEFAULT 20;

      CREATE TABLE IF NOT EXISTS captain_member_excuses (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        member_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        reason TEXT NOT NULL,
        starts_on DATE NOT NULL,
        ends_on DATE NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CHECK (ends_on >= starts_on)
      );
      CREATE INDEX IF NOT EXISTS idx_captain_member_excuses_member
        ON captain_member_excuses(member_id, ends_on DESC);

      CREATE TABLE IF NOT EXISTS member_care_state (
        member_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        flagged_at TIMESTAMPTZ,
        pending_removal_at TIMESTAMPTZ,
        removed_at TIMESTAMPTZ,
        removed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        restored_at TIMESTAMPTZ
      );

      CREATE TABLE IF NOT EXISTS member_removal_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        member_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        captain_id UUID REFERENCES captains(user_id) ON DELETE SET NULL,
        status VARCHAR(12) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'approved', 'rejected')),
        decided_by UUID REFERENCES users(id) ON DELETE SET NULL,
        decided_at TIMESTAMPTZ,
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uq_member_removal_pending
        ON member_removal_requests(member_id)
        WHERE status = 'pending';
      CREATE INDEX IF NOT EXISTS idx_member_removal_requests_status
        ON member_removal_requests(status, created_at DESC);
    `,
  },
  {
    name: '101_captain_leaderboard',
    sql: `
      ALTER TABLE captain_points_settings
        ADD COLUMN IF NOT EXISTS cotm_first_points INT NOT NULL DEFAULT 80,
        ADD COLUMN IF NOT EXISTS cotm_second_points INT NOT NULL DEFAULT 50,
        ADD COLUMN IF NOT EXISTS cotm_third_points INT NOT NULL DEFAULT 30,
        ADD COLUMN IF NOT EXISTS cotm_start_month CHAR(7) NOT NULL DEFAULT '2027-01';

      CREATE TABLE IF NOT EXISTS captain_cotm_awards (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        month CHAR(7) NOT NULL,
        place INT NOT NULL CHECK (place IN (1, 2, 3)),
        month_score INT NOT NULL,
        points INT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (captain_id, month)
      );
      CREATE INDEX IF NOT EXISTS idx_captain_cotm_awards_month
        ON captain_cotm_awards(month, place);
    `,
  },
  {
    name: '102_captain_earn_actions',
    sql: `
      ALTER TABLE captain_points_settings
        ADD COLUMN IF NOT EXISTS program_finish_points INT NOT NULL DEFAULT 20,
        ADD COLUMN IF NOT EXISTS testimonial_points INT NOT NULL DEFAULT 10,
        ADD COLUMN IF NOT EXISTS captain_program_finish_points INT NOT NULL DEFAULT 30;

      ALTER TABLE testimonials
        ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS idx_testimonials_user
        ON testimonials(user_id) WHERE user_id IS NOT NULL;
    `,
  },
  {
    name: '103_captain_reports_posts_feedback',
    sql: `
      ALTER TABLE captain_points_settings
        ADD COLUMN IF NOT EXISTS captain_post_points INT NOT NULL DEFAULT 3,
        ADD COLUMN IF NOT EXISTS captain_post_cap INT NOT NULL DEFAULT 12,
        ADD COLUMN IF NOT EXISTS social_post_points INT NOT NULL DEFAULT 5,
        ADD COLUMN IF NOT EXISTS social_post_cap INT NOT NULL DEFAULT 4,
        ADD COLUMN IF NOT EXISTS event_feedback_points INT NOT NULL DEFAULT 3;

      ALTER TABLE captain_reports ADD COLUMN IF NOT EXISTS body TEXT;
      ALTER TABLE captain_reports ALTER COLUMN decided_at DROP NOT NULL;
      ALTER TABLE captain_reports ALTER COLUMN decided_at DROP DEFAULT;
      ALTER TABLE captain_reports DROP CONSTRAINT IF EXISTS captain_reports_status_check;
      ALTER TABLE captain_reports
        ADD CONSTRAINT captain_reports_status_check
        CHECK (status IN ('pending', 'on_time', 'late', 'missing'));

      CREATE TABLE IF NOT EXISTS captain_member_posts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        kind VARCHAR(16) NOT NULL CHECK (kind IN ('announcement', 'motivation')),
        title VARCHAR(150) NOT NULL,
        body TEXT NOT NULL,
        published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_captain_member_posts_captain
        ON captain_member_posts(captain_id, published_at DESC);

      CREATE TABLE IF NOT EXISTS captain_member_post_reads (
        post_id UUID NOT NULL REFERENCES captain_member_posts(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (post_id, user_id)
      );

      CREATE TABLE IF NOT EXISTS captain_social_posts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        captain_id UUID NOT NULL REFERENCES captains(user_id) ON DELETE CASCADE,
        event_id UUID REFERENCES events(id) ON DELETE SET NULL,
        url TEXT NOT NULL,
        note TEXT,
        status VARCHAR(12) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'approved', 'rejected')),
        decided_by UUID REFERENCES users(id) ON DELETE SET NULL,
        decided_at TIMESTAMPTZ,
        reject_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_captain_social_posts_status
        ON captain_social_posts(status, created_at DESC);

      CREATE TABLE IF NOT EXISTS event_feedback_sends (
        event_id UUID PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
        sent_by UUID REFERENCES users(id) ON DELETE SET NULL,
        sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        scanned_count INT NOT NULL DEFAULT 0,
        emailed_count INT NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS event_feedback_emails (
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        email TEXT NOT NULL,
        status VARCHAR(12) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
        claimed_at TIMESTAMPTZ,
        sent_at TIMESTAMPTZ,
        error TEXT,
        PRIMARY KEY (event_id, user_id)
      );
      CREATE INDEX IF NOT EXISTS idx_event_feedback_emails_status
        ON event_feedback_emails(status, event_id);

      CREATE TABLE IF NOT EXISTS event_replies (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        kind VARCHAR(16) NOT NULL CHECK (kind IN ('feedback', 'testimonial')),
        message TEXT NOT NULL,
        testimonial_id UUID REFERENCES testimonials(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (event_id, user_id)
      );

      ALTER TABLE testimonials
        ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES events(id) ON DELETE SET NULL;
    `,
  },
  {
    name: '104_issues_and_captain_replace',
    sql: `
      ALTER TABLE captain_points_settings
        ADD COLUMN IF NOT EXISTS issue_solve_points INT NOT NULL DEFAULT 5;

      CREATE TABLE IF NOT EXISTS member_issues (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        captain_id UUID REFERENCES captains(user_id) ON DELETE SET NULL,
        kind VARCHAR(16) NOT NULL CHECK (kind IN ('feedback', 'issue')),
        message TEXT NOT NULL,
        status VARCHAR(12) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'solved')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        solved_at TIMESTAMPTZ,
        solved_by UUID REFERENCES users(id) ON DELETE SET NULL
      );
      CREATE INDEX IF NOT EXISTS idx_member_issues_captain
        ON member_issues(captain_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_member_issues_status
        ON member_issues(status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_member_issues_user
        ON member_issues(user_id, created_at DESC);
    `,
  },
  {
    name: '105_event_planner',
    sql: `
      CREATE TABLE IF NOT EXISTS event_planner_settings (
        id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        reward_fund NUMERIC(12,2) NOT NULL DEFAULT 200,
        improvement_pct NUMERIC(5,2) NOT NULL DEFAULT 10,
        captain_share_pct NUMERIC(5,2) NOT NULL DEFAULT 20,
        paid_manager_pct NUMERIC(5,2) NOT NULL DEFAULT 20,
        community_manager_pct NUMERIC(5,2) NOT NULL DEFAULT 10,
        community_host_pct NUMERIC(5,2) NOT NULL DEFAULT 10,
        ticket_points_quarter INT NOT NULL DEFAULT 4,
        ticket_points_half INT NOT NULL DEFAULT 4,
        ticket_points_three_quarter INT NOT NULL DEFAULT 6,
        ticket_points_target INT NOT NULL DEFAULT 6,
        extra_ticket_points INT NOT NULL DEFAULT 1,
        extra_ticket_cap INT NOT NULL DEFAULT 10,
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        updated_by UUID REFERENCES users(id)
      );
      INSERT INTO event_planner_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

      ALTER TABLE event_ticket_types ADD COLUMN IF NOT EXISTS base_price NUMERIC(10,2);
      UPDATE event_ticket_types SET base_price = price WHERE base_price IS NULL;
      ALTER TABLE event_ticket_types ALTER COLUMN base_price SET DEFAULT 0;

      CREATE TABLE IF NOT EXISTS event_planners (
        event_id UUID PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
        reward_fund NUMERIC(12,2) NOT NULL DEFAULT 0,
        improvement_pct NUMERIC(5,2) NOT NULL DEFAULT 10,
        captain_share_pct NUMERIC(5,2) NOT NULL DEFAULT 20,
        manager_pct NUMERIC(5,2),
        host_pct NUMERIC(5,2),
        previous_event_id UUID REFERENCES events(id) ON DELETE SET NULL,
        previous_profit_manual NUMERIC(12,2),
        custom_tickets INT,
        points_quarter INT,
        points_half INT,
        points_three_quarter INT,
        points_target INT,
        extra_ticket_points INT,
        extra_ticket_cap INT,
        closed_at TIMESTAMPTZ,
        actual_tickets INT,
        actual_revenue NUMERIC(12,2),
        actual_costs NUMERIC(12,2),
        actual_trfc_keeps NUMERIC(12,2),
        planned_snapshot JSONB,
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        updated_by UUID REFERENCES users(id)
      );

      CREATE TABLE IF NOT EXISTS event_planner_cost_lines (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        kind VARCHAR(16) NOT NULL CHECK (kind IN ('fixed', 'per_head')),
        label VARCHAR(150) NOT NULL,
        amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
        sort_order INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_event_planner_cost_lines_event
        ON event_planner_cost_lines(event_id, kind, sort_order);

      CREATE TABLE IF NOT EXISTS event_planner_changes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        field VARCHAR(80) NOT NULL,
        old_value TEXT,
        new_value TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_event_planner_changes_event
        ON event_planner_changes(event_id, created_at DESC);

      UPDATE events SET points_kind = 'common_run'
      WHERE is_community_run = true AND (points_kind IS NULL OR points_kind = 'none');
    `,
  },
  {
    name: '106_event_planner_phase2',
    sql: `
      ALTER TABLE event_planner_settings
        ADD COLUMN IF NOT EXISTS captain_share_raise_pct NUMERIC(5,2) NOT NULL DEFAULT 30,
        ADD COLUMN IF NOT EXISTS captain_share_raise_at DATE;

      ALTER TABLE event_planners
        ADD COLUMN IF NOT EXISTS prices_published_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS captain_rewards_snapshot JSONB;

      ALTER TABLE tickets
        ADD COLUMN IF NOT EXISTS captain_discount_pct NUMERIC(5,2),
        ADD COLUMN IF NOT EXISTS captain_reward_fund NUMERIC(12,2);

      ALTER TABLE event_settlements
        ADD COLUMN IF NOT EXISTS reward_fund_total NUMERIC(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS manager_share NUMERIC(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS host_share NUMERIC(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS host_share_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS trfc_keeps NUMERIC(12,2),
        ADD COLUMN IF NOT EXISTS host_region_id UUID REFERENCES regions(id) ON DELETE SET NULL;

      CREATE TABLE IF NOT EXISTS event_host_checklists (
        event_id UUID PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
        venue_confirmed BOOLEAN NOT NULL DEFAULT false,
        route_confirmed BOOLEAN NOT NULL DEFAULT false,
        volunteers_organized BOOLEAN NOT NULL DEFAULT false,
        venue_verified_by UUID REFERENCES users(id) ON DELETE SET NULL,
        route_verified_by UUID REFERENCES users(id) ON DELETE SET NULL,
        volunteers_verified_by UUID REFERENCES users(id) ON DELETE SET NULL,
        venue_verified_at TIMESTAMPTZ,
        route_verified_at TIMESTAMPTZ,
        volunteers_verified_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS event_settlement_host_lines (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id UUID NOT NULL REFERENCES event_settlements(event_id) ON DELETE CASCADE,
        region_id UUID NOT NULL REFERENCES regions(id),
        amount NUMERIC(12,2) NOT NULL,
        UNIQUE (event_id, region_id)
      );
    `,
  },
  {
    name: '107_kpi_dashboard',
    sql: `
      CREATE TABLE IF NOT EXISTS kpi_targets (
        month CHAR(7) NOT NULL,
        metric_key VARCHAR(40) NOT NULL,
        floor NUMERIC(14,2),
        realistic NUMERIC(14,2),
        stretch NUMERIC(14,2),
        PRIMARY KEY (month, metric_key)
      );

      INSERT INTO kpi_targets (month, metric_key, floor, realistic, stretch) VALUES
        ('2026-12', 'free_accounts', NULL, 970, NULL),
        ('2027-01', 'free_accounts', NULL, 1600, NULL),
        ('2027-02', 'free_accounts', NULL, 1950, NULL),
        ('2027-03', 'free_accounts', 1600, 2300, 2800),
        ('2026-12', 'whatsapp_share', NULL, 30, NULL),
        ('2027-01', 'whatsapp_share', NULL, 50, NULL),
        ('2027-02', 'whatsapp_share', NULL, 60, NULL),
        ('2027-03', 'whatsapp_share', 50, 70, 85),
        ('2027-01', 'paid_memberships', NULL, 60, NULL),
        ('2027-02', 'paid_memberships', NULL, 90, NULL),
        ('2027-03', 'paid_memberships', 70, 110, 150),
        ('2027-01', 'membership_revenue', NULL, 119820, NULL),
        ('2027-02', 'membership_revenue', NULL, 179730, NULL),
        ('2027-03', 'membership_revenue', NULL, 229670, NULL),
        ('2027-01', 'saturday_3plus', 100, 150, 200),
        ('2026-12', 'captains_100plus', 8, 9, 11),
        ('2027-01', 'captains_100plus', 8, 9, 11),
        ('2027-02', 'captains_100plus', 8, 9, 11),
        ('2027-03', 'captains_100plus', 8, 9, 11)
      ON CONFLICT (month, metric_key) DO NOTHING;
    `,
  },
  {
    name: '108_kpi_dashboard_phase2',
    sql: `
      CREATE TABLE IF NOT EXISTS kpi_month_inputs (
        month CHAR(7) PRIMARY KEY,
        ad_spend NUMERIC(14,2),
        updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS kpi_changes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        month CHAR(7) NOT NULL,
        field VARCHAR(80) NOT NULL,
        old_value TEXT,
        new_value TEXT,
        changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_kpi_changes_month
        ON kpi_changes(month, created_at DESC);

      INSERT INTO kpi_targets (month, metric_key, floor, realistic, stretch) VALUES
        ('2027-01', 'fit_fest_tickets', NULL, 113, 150)
      ON CONFLICT (month, metric_key) DO NOTHING;
    `,
  },
  {
    name: '109_kpi_dashboard_phase3',
    sql: `
      CREATE TABLE IF NOT EXISTS kpi_month_closes (
        month CHAR(7) PRIMARY KEY,
        status VARCHAR(16) NOT NULL DEFAULT 'closed',
        snapshot JSONB NOT NULL,
        closed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        closed_at TIMESTAMPTZ,
        reopened_by UUID REFERENCES users(id) ON DELETE SET NULL,
        reopened_at TIMESTAMPTZ
      );

      INSERT INTO kpi_targets (month, metric_key, floor, realistic, stretch) VALUES
        ('2027-03', 'march_retention', 35, 50, 65)
      ON CONFLICT (month, metric_key) DO NOTHING;
    `,
  },
  {
    name: '110_coach_kpi_month_closes',
    sql: `
      CREATE TABLE IF NOT EXISTS coach_kpi_month_closes (
        month CHAR(7) PRIMARY KEY,
        status VARCHAR(16) NOT NULL DEFAULT 'closed',
        snapshot JSONB NOT NULL,
        closed_by UUID REFERENCES users(id) ON DELETE SET NULL,
        closed_at TIMESTAMPTZ,
        reopened_by UUID REFERENCES users(id) ON DELETE SET NULL,
        reopened_at TIMESTAMPTZ
      );
    `,
  },
]

export async function runMigrations() {
  for (const migration of MIGRATIONS) {
    try {
      await query(migration.sql)
      console.log(`✓ Migration applied: ${migration.name}`)
    } catch (error) {
      console.error(`✗ Migration failed: ${migration.name}`, error)
      throw error
    }
  }
}
