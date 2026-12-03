-- Paid access through AbacatePay. acesso_ate: until when the account has the product (14-day trial, then each paid month).
-- Existing accounts also get 14 days from today.
alter table users
  add column acesso_ate timestamptz not null default now() + interval '14 days',
  add column abacate_cliente text,      -- cust_..., for the customer portal
  add column abacate_checkout text,     -- bill_... of the paid subscription checkout, for the customer portal
  add column abacate_assinatura text;   -- subs_... while the subscription is active; null once cancelled

-- Every webhook delivery, applied once. The id (log_...) is the same across AbacatePay's automatic retries.
create table abacate_eventos (
  id          text primary key,
  evento      text not null,
  raw         jsonb not null,
  recebido_em timestamptz not null default now()
);
