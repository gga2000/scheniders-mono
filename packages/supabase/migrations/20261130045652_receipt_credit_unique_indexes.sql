-- A receipt's credit and a card payment's credit can only be written once
-- (security audit, week of 29 Nov, round 4: MD-05).
--
-- A receipt's credit (topup_request:<id>) and a card payment's credit
-- (qi_payment:<id>) were kept single by the code that writes them, with no
-- index behind it, unlike admin top-ups, fees and gifts. The two indexes
-- below make a second credit for the same receipt or payment fail even if
-- that code is ever changed. Live checked 30 Nov: 7 card credits, each with
-- its own reference, no receipt credit yet, so both indexes build.

CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_tx_topup_request
    ON public.wallet_transactions (reference_id)
    WHERE type = 'topup' AND reference_id LIKE 'topup_request:%';

CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_tx_qi_payment
    ON public.wallet_transactions (reference_id)
    WHERE type = 'topup' AND reference_id LIKE 'qi_payment:%';
