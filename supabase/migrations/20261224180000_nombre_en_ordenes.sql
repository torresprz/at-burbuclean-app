-- Al corregir el nombre de un cliente, sus órdenes toman el nombre corregido (cada orden guarda una copia).
create function private.sync_customer_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set customer_name = new.name where customer_id = new.id and customer_name is distinct from new.name;
  return null;
end $$;
revoke execute on function private.sync_customer_name() from public;

create trigger customers_sync_name after update of name on public.customers
  for each row when (old.name is distinct from new.name) execute function private.sync_customer_name();
