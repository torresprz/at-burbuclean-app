-- Rol Propietario: control técnico total (accesos, dispositivos, negocio y banco).
-- Va en su propia migración: un valor nuevo de enum no puede usarse en la misma
-- transacción en que se agrega.
alter type public.staff_role add value if not exists 'owner';
