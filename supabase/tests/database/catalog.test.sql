-- Catálogo: términos uniformes en el catálogo vivo y en el de fábrica.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(4);

select is((select count(*)::int from public.services where name ~ ' [-—] |King / Queen|king / queen|Cubre Colchón|Sleeping|\(Por'), 0,
          'el catálogo vivo no tiene términos viejos');
select is((select count(*)::int from private.default_catalog() where name ~ ' [-—] |king / queen|Cubre Colchón|Sleeping|\(Por'), 0,
          'el catálogo de fábrica no tiene términos viejos');
select is((select category from public.services where name = 'Bata de dormir'), 'Calzado y Especiales',
          'Bata de dormir está en Calzado y Especiales');
select is((select count(*)::int from private.default_catalog()), (select count(*)::int from public.services),
          'el catálogo de fábrica conserva todos los servicios');

select * from finish();
rollback;
