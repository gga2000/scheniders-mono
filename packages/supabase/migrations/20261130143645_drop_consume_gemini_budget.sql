-- Round 5, IA-R4-03 (security audit, 30 Nov 2026): consume_gemini_budget
-- (20261129211530) was replaced by consume_ai_budget (20261130031155), which
-- keeps the same 'gemini-platform' and 'gemini-store:<tenant>' counters. No
-- deployed code calls the old function any more (the platform has used
-- consume_ai_budget since #1744), but it stayed executable for the service
-- role and would let a later change spend the platform's day without the
-- never-paid share. Drop it, so there is one way to spend an AI call.
--
-- Checked before this was written: no TypeScript or SQL outside the two
-- migrations and the old behaviour suite names it.

DROP FUNCTION IF EXISTS public.consume_gemini_budget(uuid, integer, integer, integer);
