-- El resumen de las 9:00 se programa dentro de Supabase (pg_cron) y no en GitHub: GitHub apaga
-- las tareas programadas de un repositorio público tras 60 días sin cambios.
-- La URL del proyecto es pública (va en la app). daily-alerts solo manda un resumen por día,
-- así que una llamada de más (p. ej. desde una BD local) no repite nada.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'daily-alerts',
  '0 15 * * *', -- 9:00 a. m. en Ciudad de México (UTC-6, sin horario de verano)
  $$
  select net.http_post(
    url := 'https://dbobugixgtuqfkesnxjp.supabase.co/functions/v1/daily-alerts',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  $$
);
