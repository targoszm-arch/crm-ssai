-- Remove the Lead Qualification gate on deal creation.
--
-- 20260922202657 made `deals` refuse any INSERT whose contact (or, for a
-- company-only deal, any contact at the company) had no completed
-- lead_qualifications row. In practice it blocked normal deal creation, so the
-- gate is removed.
--
-- This also removes the protection it was added for: an AI agent / the MCP
-- create_deal tool can again insert a deal without a human having filled in the
-- form. Nothing else replaces it.
--
-- The lead_qualifications table, its RLS and the Lead Qualification card on the
-- contact page are deliberately left in place -- the form is now optional, and
-- existing answers are kept.
drop trigger if exists deals_require_lead_qualification on public.deals;
drop function if exists public.enforce_lead_qualification_before_deal();
