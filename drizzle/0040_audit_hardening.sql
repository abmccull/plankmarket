-- Audit hardening migration:
-- 1. Create missing content_violations table idempotently with RLS and indexes.
-- 2. Enable RLS and revoke anon/authenticated/PUBLIC grants across all core public tables.
-- 3. Add durable backoff/dead-letter columns for Stripe webhooks and shipment cancellations,
--    and dedicated last_agent_monitor_at on saved_searches.
-- 4. Add missing indexes for Stripe webhooks, order expiry, single default shipping address,
--    and single active offer per buyer/listing.

CREATE TABLE IF NOT EXISTS public.content_violations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id),
  content_type varchar(50) NOT NULL,
  content_body text NOT NULL,
  detections jsonb NOT NULL,
  reviewed boolean NOT NULL DEFAULT false,
  reviewed_by uuid REFERENCES public.users(id),
  reviewed_at timestamptz,
  false_positive boolean NOT NULL DEFAULT false,
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS content_violations_user_id_idx
  ON public.content_violations (user_id);
CREATE INDEX IF NOT EXISTS content_violations_reviewed_idx
  ON public.content_violations (reviewed);
CREATE INDEX IF NOT EXISTS content_violations_content_type_idx
  ON public.content_violations (content_type);
CREATE INDEX IF NOT EXISTS content_violations_reviewed_content_type_idx
  ON public.content_violations (reviewed, content_type);

-- Enable RLS and revoke direct PostgREST table grants on all core tables.
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users',
    'orders',
    'listings',
    'offers',
    'offer_events',
    'disputes',
    'dispute_messages',
    'conversations',
    'messages',
    'media',
    'notifications',
    'reviews',
    'watchlist',
    'saved_searches',
    'platform_settings',
    'listing_promotions',
    'feedback',
    'content_violations'
  ]
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', tbl);
      END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', tbl);
      END IF;
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', tbl);
    END IF;
  END LOOP;
END
$$;

-- Stripe webhook durable inbox backoff & dead-letter support
ALTER TABLE public.stripe_webhook_events
  ADD COLUMN IF NOT EXISTS next_retry_at timestamptz,
  ADD COLUMN IF NOT EXISTS dead_lettered_at timestamptz;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stripe_webhook_events_status_check'
  ) THEN
    ALTER TABLE public.stripe_webhook_events
      DROP CONSTRAINT stripe_webhook_events_status_check;
  END IF;
  ALTER TABLE public.stripe_webhook_events
    ADD CONSTRAINT stripe_webhook_events_status_check
    CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'dead_letter')) NOT VALID;
END
$$;

CREATE INDEX IF NOT EXISTS stripe_webhook_events_retry_due_idx
  ON public.stripe_webhook_events (status, next_retry_at, received_at, id)
  WHERE status IN ('pending', 'failed');

-- Shipment cancellation backoff & terminal-error support
ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS cancellation_attempt_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cancellation_next_retry_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancellation_terminal_error text;

-- Dedicated agent monitor cursor so agentMonitor never overwrites saved-search-alerts last_alert_at
ALTER TABLE public.saved_searches
  ADD COLUMN IF NOT EXISTS last_agent_monitor_at timestamptz;

-- High-value missing indexes
CREATE UNIQUE INDEX IF NOT EXISTS orders_stripe_payment_intent_id_uidx
  ON public.orders (stripe_payment_intent_id)
  WHERE stripe_payment_intent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS orders_offer_id_idx
  ON public.orders (offer_id)
  WHERE offer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS orders_status_created_id_idx
  ON public.orders (status, created_at, id);

CREATE INDEX IF NOT EXISTS listing_promotions_stripe_pi_idx
  ON public.listing_promotions (stripe_payment_intent_id)
  WHERE stripe_payment_intent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS users_stripe_subscription_id_idx
  ON public.users (stripe_subscription_id)
  WHERE stripe_subscription_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS shipping_addresses_one_default_idx
  ON public.shipping_addresses (user_id)
  WHERE is_default = true;

CREATE UNIQUE INDEX IF NOT EXISTS offers_buyer_listing_active_uidx
  ON public.offers (buyer_id, listing_id)
  WHERE status IN ('pending', 'countered');
