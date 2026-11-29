-- Computer sign-in by QR: number match, the city it asked from, and why a
-- code was closed (security audit 29 Nov 2026, A-02; Ali's pick).
--
-- A scammer could open the sign-in page on his own computer and send a
-- merchant that code's /pair link on WhatsApp: one "yes" on the phone signed
-- the scammer's computer in to the shop. Now the computer shows a 2-digit
-- number and the phone must pick that number from three. The server draws
-- the number and two other numbers when the code is made:
--
--   match_number   what the computer shows. Only the computer's own answer
--                  (POST /api/auth/computer-sign-in) carries it; the approving
--                  UPDATE compares the phone's pick against it, so the app
--                  never reads it back.
--   match_choices  the three numbers the phone picks from, smallest first.
--
-- A pick that is not match_number closes the code for good (decline_reason
-- 'wrong_number'), so whoever sent the link gets no second guess.
--
--   answered_number  the number the phone picked. A code that has a number
--                    can only be approved with that same number as the pick,
--                    so even an older deployment that does not know about
--                    number match cannot approve one (defence in depth).
--
-- city is the computer's city as Vercel's edge saw it (x-vercel-ip-city),
-- shown on the phone and in the owner's WhatsApp notice next to the country.
--
-- Additive and backward compatible: every new column is nullable with no
-- default, so the code deployed before this change keeps making and
-- answering codes without them (it never sets match_number, so the
-- answered_number rule never applies to its codes). The new code refuses to
-- approve a code that has no number. The table stays service-role only
-- (RLS on, no policies, anon/authenticated revoked); new columns get no
-- client grant.

alter table public.computer_sign_ins
    add column match_number smallint,
    add column match_choices smallint[],
    add column city text,
    add column decline_reason text,
    add column answered_number smallint;

alter table public.computer_sign_ins
    add constraint computer_sign_ins_match_number_range
        check (match_number is null or match_number between 10 and 99),
    add constraint computer_sign_ins_match_choices_shape
        check (
            (match_number is null) = (match_choices is null)
            and (
                match_choices is null
                or (
                    array_ndims(match_choices) = 1
                    and array_lower(match_choices, 1) = 1
                    and cardinality(match_choices) = 3
                    and array_position(match_choices, null) is null
                    and 10 <= all (match_choices)
                    and 99 >= all (match_choices)
                    and match_choices[1] < match_choices[2]
                    and match_choices[2] < match_choices[3]
                    and match_number = any (match_choices)
                )
            )
        ),
    add constraint computer_sign_ins_city_length
        check (city is null or char_length(city) between 1 and 80),
    add constraint computer_sign_ins_decline_reason
        check (decline_reason is null or (declined_at is not null and decline_reason in ('no', 'wrong_number'))),
    add constraint computer_sign_ins_answered_number_range
        check (answered_number is null or answered_number between 10 and 99),
    -- A code with a number is approved only with that number as the pick
    -- (a missing pick does not pass: "answered_number = match_number" alone
    -- would be NULL, which a check lets through).
    add constraint computer_sign_ins_approved_with_number
        check (approved_at is null or match_number is null or (answered_number is not null and answered_number = match_number));

comment on column public.computer_sign_ins.match_number is
    'The 2-digit number the computer shows; the phone must pick it to approve. Never returned to the phone.';
comment on column public.computer_sign_ins.match_choices is
    'The three numbers the phone picks from (match_number and two others), smallest first.';
comment on column public.computer_sign_ins.city is
    'The computer''s city from x-vercel-ip-city when the code was made, decoded.';
comment on column public.computer_sign_ins.answered_number is
    'The number the phone picked. Must equal match_number for an approval of a code that has one.';
comment on column public.computer_sign_ins.decline_reason is
    'Why the phone closed the code: no («مو آني») or wrong_number (picked a number the computer did not show).';
