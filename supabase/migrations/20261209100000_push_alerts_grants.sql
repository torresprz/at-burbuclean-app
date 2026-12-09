-- La Edge Function daily-alerts (service role) lee los celulares registrados y borra los que
-- ya no existen; en este proyecto service_role necesita el permiso explícito.
grant select, delete on public.push_subscriptions to service_role;

-- El primer resumen (2026-12-08) falló por ese permiso después de marcar el día como enviado:
-- se libera para volver a mandarlo. Solo borra registros de ese día.
delete from private.pickup_alerts where (at at time zone 'America/Mexico_City')::date = date '2026-12-08';
delete from private.alert_runs where day = date '2026-12-08';
