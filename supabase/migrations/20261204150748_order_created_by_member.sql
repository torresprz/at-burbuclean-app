-- Quién creó cada pedido: la persona (no solo el rol).
-- Lo llena el servidor desde la sesión (trigger); el cliente no puede enviarlo ni falsearlo.
-- created_by_name es una copia del nombre al momento de crear: renombrar a alguien no cambia pedidos viejos.

alter table public.orders
  add column created_by_member uuid references private.staff_members (id) on delete set null,
  add column created_by_name   text not null default '';

create function private.orders_stamp_creator() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.created_by_member := private.current_member_id();
  new.created_by_name := coalesce((select display_name from private.staff_members where id = new.created_by_member), '');
  return new;
end $$;
revoke all on function private.orders_stamp_creator() from public;

create trigger orders_stamp_creator
  before insert on public.orders
  for each row execute function private.orders_stamp_creator();
