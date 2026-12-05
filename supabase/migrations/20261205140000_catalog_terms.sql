-- Catálogo: términos y formato uniformes.
--   * Un solo separador (–), orden "queen / king", mayúsculas y ortografía (Cubrecolchón).
--   * Planchado con patrón "Planchado <tipo> – <cantidad>".
--   * "Bata de dormir" pasa a Calzado y Especiales.
-- Solo renombra servicios que conservan el nombre de fábrica; los editados a mano no se tocan.
-- Las notas existentes guardan su propia copia del nombre y no cambian.

select set_config('app.skip_audit', 'on', true);
update public.services set name = 'Lavado por kilo – exprés' where name = 'Lavado por kilo – Exprés';
update public.services set name = 'Planchado estándar – pieza' where name = 'Pieza de planchado - Estándar';
update public.services set name = 'Planchado tallas grandes – pieza' where name = 'Pieza de planchado - Tallas grandes';
update public.services set name = 'Planchado estándar – media docena' where name = 'Media docena de planchado - Estándar';
update public.services set name = 'Planchado estándar – docena' where name = 'Docena de planchado - Estándar';
update public.services set name = 'Planchado tallas grandes – media docena' where name = 'Media docena de planchado — Tallas grandes';
update public.services set name = 'Planchado tallas grandes – docena' where name = 'Docena de planchado — Tallas grandes';
update public.services set name = 'Almidonado (por pieza)' where name = 'Almidonado de prendas (Por pieza)';
update public.services set name = 'Cobertor / edredón individual' where name = 'Cobertor / Edredón individual';
update public.services set name = 'Cobertor / edredón matrimonial' where name = 'Cobertor / Edredón matrimonial';
update public.services set name = 'Cobertor / edredón queen / king' where name = 'Cobertor / Edredón king / queen';
update public.services set name = 'Colcha queen / king' where name = 'Colcha king / queen';
update public.services set name = 'Cubrecolchón' where name = 'Cubre Colchón';
update public.services set name = 'Bolsa de dormir' where name = 'Bolsa de dormir (Sleeping bag)';
update public.services set name = 'Limpieza de tenis' where name = 'Limpieza de Tenis';
update public.services set category = 'Calzado y Especiales'
 where name = 'Bata de dormir' and category = 'Tapetes, Hogar y Peluches';
select set_config('app.skip_audit', 'off', true);
select private.audit('Catálogo actualizado', null, 'Nombres y formato uniformes');

create or replace function private.default_catalog()
returns table (category text, name text, price numeric, unit public.service_unit, extra_100g numeric, sort_order integer)
language sql immutable set search_path = '' as $$
  select c.category, c.name, c.price, c.unit::public.service_unit, c.extra_100g, (row_number() over ())::integer
  from (values
    ('Lavado por Kilo','Lavado por kilo',26,'kg',null::numeric),
    ('Lavado por Kilo','Lavado por kilo – exprés',35,'kg',3.80),
    ('Lavado por Kilo','Lavado de ropa de trabajo',34,'kg',null),
    ('Planchado','Planchado estándar – pieza',15,'pza',null),
    ('Planchado','Planchado tallas grandes – pieza',20,'pza',null),
    ('Planchado','Planchado estándar – media docena',75,'pza',null),
    ('Planchado','Planchado estándar – docena',145,'pza',null),
    ('Planchado','Planchado tallas grandes – media docena',90,'pza',null),
    ('Planchado','Planchado tallas grandes – docena',170,'pza',null),
    ('Planchado','Planchado de vestido',30,'pza',null),
    ('Planchado','Planchado de vestido largo',40,'pza',null),
    ('Planchado','Almidonado (por pieza)',5,'pza',null),
    ('Blancos y Cama','Cobertor / edredón individual',80,'pza',null),
    ('Blancos y Cama','Cobertor / edredón matrimonial',90,'pza',null),
    ('Blancos y Cama','Cobertor / edredón queen / king',110,'pza',null),
    ('Blancos y Cama','Cobertor extra grande / grueso',140,'pza',null),
    ('Blancos y Cama','Colcha individual',70,'pza',null),
    ('Blancos y Cama','Colcha matrimonial',80,'pza',null),
    ('Blancos y Cama','Colcha queen / king',90,'pza',null),
    ('Blancos y Cama','Juego de sábanas individual',50,'pza',null),
    ('Blancos y Cama','Juego de sábanas matrimonial',60,'pza',null),
    ('Blancos y Cama','Juego de sábanas queen / king',70,'pza',null),
    ('Blancos y Cama','Juego de sábanas polares individual',70,'pza',null),
    ('Blancos y Cama','Juego de sábanas polares matrimonial',80,'pza',null),
    ('Blancos y Cama','Juego de sábanas polares queen / king',90,'pza',null),
    ('Blancos y Cama','Cubrecolchón',150,'pza',null),
    ('Blancos y Cama','Almohada chica',50,'pza',null),
    ('Blancos y Cama','Almohada mediana',60,'pza',null),
    ('Blancos y Cama','Almohada grande',70,'pza',null),
    ('Blancos y Cama','Almohada extra grande / gruesa',80,'pza',null),
    ('Blancos y Cama','Bolsa de dormir',90,'pza',null),
    ('Chamarras y Chalecos','Chamarra chica',40,'pza',null),
    ('Chamarras y Chalecos','Chamarra mediana',50,'pza',null),
    ('Chamarras y Chalecos','Chamarra grande',60,'pza',null),
    ('Chamarras y Chalecos','Chamarra extra grande',70,'pza',null),
    ('Chamarras y Chalecos','Chaleco chico',30,'pza',null),
    ('Chamarras y Chalecos','Chaleco mediano',40,'pza',null),
    ('Chamarras y Chalecos','Chaleco grande',50,'pza',null),
    ('Chamarras y Chalecos','Chaleco extra grande',60,'pza',null),
    ('Tapetes, Hogar y Peluches','Tapete chico',40,'pza',null),
    ('Tapetes, Hogar y Peluches','Tapete mediano',50,'pza',null),
    ('Tapetes, Hogar y Peluches','Tapete grande',80,'pza',null),
    ('Tapetes, Hogar y Peluches','Tapete extra grande',100,'pza',null),
    ('Tapetes, Hogar y Peluches','Cojín chico',30,'pza',null),
    ('Tapetes, Hogar y Peluches','Cojín mediano',40,'pza',null),
    ('Tapetes, Hogar y Peluches','Cojín grande',50,'pza',null),
    ('Tapetes, Hogar y Peluches','Fundas de sala',90,'pza',null),
    ('Tapetes, Hogar y Peluches','Peluche chico',35,'pza',null),
    ('Tapetes, Hogar y Peluches','Peluche mediano',45,'pza',null),
    ('Tapetes, Hogar y Peluches','Peluche grande',60,'pza',null),
    ('Tapetes, Hogar y Peluches','Peluche extra grande',80,'pza',null),
    ('Calzado y Especiales','Limpieza de tenis',50,'pza',null),
    ('Calzado y Especiales','Pantuflas',30,'pza',null),
    ('Calzado y Especiales','Gorra',20,'pza',null),
    ('Calzado y Especiales','Mochila',40,'pza',null),
    ('Calzado y Especiales','Desmanchado básico',15,'pza',null),
    ('Calzado y Especiales','Desmanchado intensivo',30,'pza',null),
    ('Calzado y Especiales','Teñido de prendas',80,'pza',null),
    ('Calzado y Especiales','Bata de dormir',50,'pza',null)
  ) as c(category, name, price, unit, extra_100g)
$$;
