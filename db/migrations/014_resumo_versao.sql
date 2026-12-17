-- Shape version of each AI summary (src/lib/summary-tipos.ts RESUMO_VERSAO). Rows made before the v2 schema (verdict,
-- habilitação by group, pegadinhas with severity) stay as version 1 and are regenerated the next time they are opened.
alter table resumos add column versao int not null default 1;
