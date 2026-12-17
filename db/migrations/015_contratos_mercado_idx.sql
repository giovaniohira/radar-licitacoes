-- no transaction
-- /mercado reads only these columns of the period, so they come from an index-only scan instead of the wide table
-- (the raw PNCP payload makes each heap row ~1.5 kB). Built concurrently: a plain build would block ingest for minutes.
-- The drop clears an invalid index left by an interrupted build.
drop index concurrently if exists contratos_mercado_idx;
create index concurrently contratos_mercado_idx on contratos (publicado_em) include (uf, esfera, valor_global, orgao_cnpj, fornecedor_ni, categoria);
