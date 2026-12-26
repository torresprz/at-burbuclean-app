import { expect, test } from '@playwright/test';
import { loginAs } from './auth';

// Un día completo en el mostrador: abrir caja, crear y cobrar una orden (entrega otro día), llevarla a
// Listo, verla en Hoy y en Próximas, entregarla y hacer el corte a ciegas. Luego el administrador revisa el corte en Resumen.
test.describe.configure({ mode: 'serial' });

const CLIENTE = 'Cliente Prueba E2E';
const toast = (page: import('@playwright/test').Page, text: string | RegExp) =>
  expect(page.locator('.toast').filter({ hasText: text }).first()).toBeVisible();
/** Abre la lupa del encabezado y elige un filtro; al elegir se cierra sola. */
const filtrar = async (page: import('@playwright/test').Page, nombre: string) => {
  await page.getByRole('button', { name: 'Buscar y filtrar' }).click();
  await page.getByRole('group', { name: 'Filtrar órdenes' }).getByRole('button', { name: nombre, exact: true }).click();
};

test('el empleado abre caja, cobra, entrega y corta', async ({ page }) => {
  await loginAs(page, 'employee');
  await page.goto('/#/app/ordenes');

  // Abrir caja: la caja es un solo botón en el encabezado
  await page.getByRole('button', { name: 'Caja sin abrir' }).click();
  await page.locator('#cash-open').fill('500');
  await page.getByRole('dialog').getByRole('button', { name: 'Abrir caja' }).click();
  await toast(page, 'Caja abierta con $500.00');
  await expect(page.getByRole('button', { name: 'Caja abierta' })).toBeVisible();

  // La campana del encabezado abre los avisos
  await page.getByRole('button', { name: /^Avisos/ }).click();
  const avisos = page.getByRole('dialog', { name: 'Avisos' });
  await expect(avisos.getByText('Todo en orden')).toBeVisible();
  await avisos.getByRole('button', { name: 'Cerrar' }).click();
  await expect(avisos).toHaveCount(0);

  // Nueva orden desde el botón flotante
  await page.getByRole('link', { name: 'Nueva orden' }).click();
  await page.getByPlaceholder('Nombre o teléfono').fill(CLIENTE);
  await page.getByRole('option', { name: new RegExp(`Registrar «${CLIENTE}»`) }).click();
  await page.locator('#nc-phone').fill('5512345678');
  await page.getByRole('button', { name: 'Agregar cliente' }).click();

  await page.getByPlaceholder('Buscar en el catálogo').click();
  await page.getByRole('option').first().click();
  await page.locator('#dn-qty').fill('2');
  await page.getByRole('button', { name: /Agregar servicio/ }).click();
  await expect(page.getByRole('list', { name: 'Servicios de la orden' }).getByRole('listitem')).toHaveCount(1);

  await page.getByRole('group', { name: 'Pago' }).getByRole('button', { name: 'Pagado' }).click();
  await page.getByRole('group', { name: 'Método de pago' }).getByRole('button', { name: 'Efectivo' }).click();
  await page.getByLabel(/Desliza para crear la orden/).press('Enter');
  await toast(page, /Orden #\d+ creada/);
  await page.keyboard.press('Escape');

  // Sin terminar y para otro día: no sale en Hoy.
  await page.goto('/#/app/ordenes');
  await expect(page.getByText('¡Todo al día!')).toBeVisible();
  await expect(page.getByText(CLIENTE)).toHaveCount(0);

  // Avanzar etapas en Órdenes
  await filtrar(page, 'Todas');
  const card = page.locator('article').filter({ hasText: CLIENTE });
  for (const [boton, etapa] of [['Iniciar proceso', 'En proceso'], ['Marcar como lista', 'Listo']]) {
    await card.getByRole('button', { name: boton }).click();
    await toast(page, new RegExp(`· ${etapa}`));
  }

  // Ya lista, sale en Hoy para avisarle al cliente aunque la entrega sea otro día, y sigue en Próximas.
  await filtrar(page, 'Hoy');
  await expect(page.locator('.section-title').filter({ hasText: 'Listas para entregar' })).toBeVisible();
  await expect(page.locator('article').filter({ hasText: CLIENTE })).toBeVisible();
  await filtrar(page, 'Próximas');
  const proxima = page.locator('article').filter({ hasText: CLIENTE });
  await expect(proxima).toBeVisible();
  await expect(page.locator('.section-title').first()).toHaveText(/(Mañana|lunes|martes|miércoles|jueves|viernes|sábado)/i);
  await proxima.getByRole('button', { name: 'Marcar como entregada' }).click();
  await toast(page, /· Entregado/);

  // Corte a ciegas: el empleado no ve cuánto debe haber
  await page.getByRole('button', { name: 'Caja abierta' }).click();
  await page.getByRole('button', { name: 'Hacer corte' }).click();
  const sheet = page.getByRole('dialog', { name: 'Corte de caja' });
  await expect(sheet.getByText('Debe haber')).toHaveCount(0);
  await sheet.locator('#cash-counted').fill('500');
  await expect(sheet.locator('.cash-diff')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Confirmar corte' }).click();
  // Contó solo el fondo: falta lo cobrado en efectivo, así que pide el motivo.
  await toast(page, /La caja no cuadra/);
  await sheet.getByLabel('¿Por qué no cuadra?').fill('Prueba');
  await sheet.getByRole('button', { name: 'Confirmar corte' }).click();
  await toast(page, /Corte registrado · faltan \$/);
  await expect(page.getByRole('button', { name: 'Caja con corte' })).toBeVisible();
});

test('el administrador ve el corte en Resumen', async ({ page }) => {
  await loginAs(page, 'admin');
  await page.goto('/#/app/resumen');
  const cortes = page.locator('.card').filter({ hasText: 'Cortes de caja' });
  await expect(cortes.getByText(/Faltan \$/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Órdenes/ })).toBeVisible();

  // Cobros del día filtrados por método
  const cobros = page.locator('.card').filter({ has: page.getByRole('group', { name: 'Filtrar por método de pago' }) });
  await cobros.getByRole('button', { name: 'Efectivo' }).click();
  await expect(cobros.getByText(CLIENTE)).toBeVisible();
  await cobros.getByRole('button', { name: 'Tarjeta' }).click();
  await expect(cobros.getByText('No hay cobros con este filtro.')).toBeVisible();

  // Un solo filtro de fechas: rango de un día (hoy) da lo mismo que Hoy; Ayer no trae el cobro.
  await cobros.getByRole('button', { name: 'Todos' }).click();
  await page.getByRole('button', { name: /Filtrar por fechas/ }).click();
  await page.getByRole('dialog', { name: 'Fechas' }).getByRole('button', { name: 'Ayer' }).click();
  await expect(cobros.getByText('No hay cobros con este filtro.')).toBeVisible();
  await page.getByRole('button', { name: /Filtrar por fechas: Ayer/ }).click();
  await page.getByRole('button', { name: 'Ver estas fechas' }).click();
  await expect(cobros.getByText(CLIENTE)).toBeVisible();

  // Actividad: abre en lo importante y «Todo» suma lo rutinario.
  await page.getByRole('button', { name: 'Ver actividad' }).click();
  const actividad = page.getByRole('dialog', { name: 'Actividad' });
  await expect(actividad.getByText('Corte de caja').first()).toBeVisible();
  await expect(actividad.getByText('Inicio de sesión')).toHaveCount(0);
  await actividad.getByRole('button', { name: 'Todo' }).click();
  await expect(actividad.getByText('Inicio de sesión').first()).toBeVisible();
});

test('el empleado hace un descuento y sale en la orden', async ({ page }) => {
  await loginAs(page, 'employee');
  await page.goto('/#/app/nueva');
  await page.getByPlaceholder('Nombre o teléfono').fill(CLIENTE);
  await page.getByRole('option').first().click();
  await page.getByPlaceholder('Buscar en el catálogo').click();
  await page.getByRole('option').first().click();
  await page.locator('#dn-qty').fill('2');
  await page.getByRole('button', { name: /Agregar servicio/ }).click();
  await page.getByRole('group', { name: 'Tipo de descuento' }).getByRole('button', { name: 'Porcentaje' }).click();
  await page.getByLabel('Descuento en porcentaje').fill('10');
  await expect(page.getByText(/Incluye descuento de \$/)).toBeVisible();
  await page.getByRole('group', { name: 'Pago' }).getByRole('button', { name: 'Pendiente' }).click();
  await page.getByLabel(/Desliza para crear la orden/).press('Enter');
  await toast(page, /Orden #\d+ creada/);
  await page.keyboard.press('Escape');

  // Al cobrar se puede cambiar: con 100 % ya no debe nada.
  await page.goto('/#/app/ordenes');
  await filtrar(page, 'Con saldo');
  await page.locator('article').filter({ hasText: CLIENTE }).first().getByRole('button', { name: /Pendiente/ }).click();
  const pagos = page.getByRole('dialog', { name: 'Pagos de la orden' });
  await pagos.getByRole('button', { name: 'Cambiar descuento' }).click();
  await pagos.getByLabel('Descuento en porcentaje').fill('100');
  await pagos.getByRole('button', { name: 'Guardar descuento' }).click();
  await toast(page, /Descuento guardado/);
  await expect(pagos.getByText('Orden pagada por completo')).toBeVisible();
});

test('el empleado consulta a un cliente y le crea una orden, sin poder editarlo', async ({ page }) => {
  await loginAs(page, 'employee');
  await page.goto('/#/app/ordenes');
  await page.getByRole('link', { name: 'Clientes' }).click();
  await expect(page.getByRole('heading', { name: 'Clientes', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Agregar' })).toHaveCount(0);
  await page.getByLabel('Buscar clientes').fill('5512345678');
  await page.getByRole('button', { name: new RegExp(CLIENTE) }).click();

  const ficha = page.getByRole('dialog', { name: 'Cliente', exact: true });
  await expect(ficha.getByRole('button', { name: 'Eliminar cliente' })).toHaveCount(0);
  await ficha.getByRole('region', { name: 'Historial de órdenes' }).getByRole('button').first().click();
  await page.getByRole('dialog', { name: 'Detalle de la orden' }).getByRole('button', { name: 'Cerrar' }).click();

  // Al cerrar la orden se vuelve a la ficha; «Nueva orden» ya lleva al cliente.
  await ficha.getByRole('button', { name: 'Nueva orden' }).click();
  await expect(page.getByRole('heading', { name: 'Nueva orden', level: 1 })).toBeVisible();
  await expect(page.locator('.customer-card')).toContainText(CLIENTE);
});

test('el empleado no puede entrar a Resumen', async ({ page }) => {
  await loginAs(page, 'employee');
  await page.goto('/#/app/resumen');
  await expect(page).toHaveURL(/#\/app\/ordenes/);
});

test('por inactividad la sesión se cierra una sola vez y con un solo aviso', async ({ page }) => {
  await page.clock.install();
  await loginAs(page, 'employee');
  await page.goto('/#/app/ordenes');
  await expect(page.getByRole('navigation', { name: 'Menú principal' })).toBeVisible();
  let closings = 0;
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/rpc/staff_end_session')) closings++; });

  // Al volver a la app coinciden el temporizador y el evento de visibilidad.
  await page.clock.fastForward('16:00');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

  await expect(page.locator('.toast').filter({ hasText: 'Sesión bloqueada por inactividad' })).toHaveCount(1);
  await expect(page).toHaveURL(/#\/$/);
  expect(closings).toBe(1);
});

test('una foto se guarda con la orden y solo el administrador la elimina', async ({ page }) => {
  const foto = { name: 'mancha.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') };
  await loginAs(page, 'employee');
  await page.goto('/#/app/nueva');
  await page.getByPlaceholder('Nombre o teléfono').fill('Cliente con foto');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('option')).toHaveCount(0); // la lista de clientes tarda un instante en cerrarse
  await page.getByPlaceholder('Buscar en el catálogo').click();
  await page.getByRole('option').first().click();
  await page.locator('#dn-qty').fill('1');
  await page.getByRole('button', { name: /Agregar servicio/ }).click();
  await page.getByLabel('Elegir fotos').setInputFiles(foto);
  await expect(page.getByAltText('Foto 1')).toBeVisible();
  await page.getByRole('group', { name: 'Pago' }).getByRole('button', { name: 'Pendiente' }).click();
  await page.getByLabel(/Desliza para crear la orden/).press('Enter');
  await toast(page, /Orden #\d+ creada/);
  await page.keyboard.press('Escape');

  await page.goto('/#/app/ordenes');
  await filtrar(page, 'Todas');
  const card = page.locator('article').filter({ hasText: 'Cliente con foto' });
  await card.getByRole('button', { name: 'Ver 1 foto' }).click();
  const fotos = page.getByRole('region', { name: 'Fotos de la orden' });
  await expect(fotos.getByRole('button', { name: 'Agregar foto' })).toBeEnabled(); // espera a que carguen las que ya hay
  await fotos.getByLabel('Elegir fotos').setInputFiles(foto);
  await toast(page, /Foto guardada/);
  await fotos.getByRole('button', { name: 'Ver foto 2' }).click();
  const grande = fotos.getByAltText('Foto de la orden');
  await expect(grande).toBeVisible();
  await expect.poll(() => grande.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(fotos.getByRole('button', { name: 'Eliminar' })).toHaveCount(0);

  await loginAs(page, 'admin');
  await page.goto('/#/app/ordenes');
  await page.reload();
  await filtrar(page, 'Todas');
  await card.getByRole('button', { name: 'Ver 2 fotos' }).click();
  await fotos.getByRole('button', { name: 'Ver foto 1' }).click();
  await fotos.getByRole('button', { name: 'Eliminar' }).click();
  await fotos.getByRole('button', { name: '¿Eliminar?' }).click();
  await toast(page, /Foto eliminada/);
  await expect(fotos.getByRole('button', { name: /Ver foto/ })).toHaveCount(1);
});
