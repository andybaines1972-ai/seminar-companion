-- Seminar Companion: hourly clean-up of closed sessions (questions and answers go with them)
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule(
  'seminar-companion-cleanup',
  '17 * * * *',
  $$delete from public.sessions where expires_at < now()$$
);
