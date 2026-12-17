-- Daily snapshot of /mercado without a keyword (Brasil or one state, each period), filled by the jobs container.
create table mercado_resumo (
  uf text not null, -- '' = Brasil
  dias int not null,
  dados jsonb not null,
  gerado_em timestamptz not null default now(),
  primary key (uf, dias)
);

-- Index-only scans skip the heap only on all-visible pages, and new contracts are inserts: by default autovacuum
-- waits for inserts worth 20% of the table (~600k rows, weeks), so the most read rows were the least visible.
alter table contratos set (autovacuum_vacuum_insert_scale_factor = 0.01);
