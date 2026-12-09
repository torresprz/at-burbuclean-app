-- Mensajes de error más claros (mismo comportamiento): se reescribe solo el texto de cada función.
do $$
declare
  r record;
  def text;
begin
  for r in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname, p.proname) in (('private', 'require_owner'), ('public', 'staff_member_update'),
                                      ('public', 'set_pin_login'), ('public', 'cancel_order'))
  loop
    def := pg_get_functiondef(r.oid);
    def := replace(def, 'Solo el Propietario puede hacer esto', 'Solo el propietario puede hacer esto');
    def := replace(def, 'El Propietario no puede desactivarse', 'La cuenta del propietario no se puede desactivar');
    def := replace(def, 'Para desactivar el PIN, entra primero con tu passkey (Face ID)', 'Para desactivar el PIN, primero entra con tu llave de acceso (Face ID)');
    def := replace(def, 'La orden tiene pagos registrados. Anúlalos primero desde «Pago».', 'La orden tiene pagos registrados. Primero anúlalos desde «Pagos».');
    execute def;
  end loop;
end $$;
