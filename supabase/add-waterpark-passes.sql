-- =====================================================================
-- Siddhi Farms Resort and Water Park — Water Park Digital QR Pass Store
-- =====================================================================
-- Pass redemption records & manager gate permissions live cleanly inside
-- `public.settings` (`wp_pass:<BOOKING_ID>` & `staff_gate_access`) using
-- optimistic compare-and-swap locking so no schema migration is required
-- before deployment. Keep this optional index to accelerate pass lookups.
-- =====================================================================

create index if not exists idx_settings_wp_pass_prefix
  on public.settings (key text_pattern_ops)
  where key like 'wp_pass:%';
