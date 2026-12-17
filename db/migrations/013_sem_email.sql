-- One-click unsubscribe (List-Unsubscribe, RFC 8058): pauses every Vencedital e-mail to the user except
-- login links. Cleared only when the user turns e-mails back on in /conta.
alter table users add column if not exists sem_email boolean not null default false;
