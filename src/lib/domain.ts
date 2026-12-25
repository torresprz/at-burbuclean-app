// Tipos de dominio. Reflejan las tablas/RPC de supabase/migrations (snake_case tal cual).

export type StaffRole = 'employee' | 'admin' | 'owner';
export type OrderStatus = 'recibido' | 'en_proceso' | 'listo' | 'entregado';
export type PaymentStatus = 'pendiente' | 'anticipo' | 'pagado';
export type PaymentMethod = 'efectivo' | 'tarjeta' | 'transferencia';
export type ServiceUnit = 'kg' | 'pza';
export type ServiceType = 'mostrador' | 'domicilio';
export type DiscountType = 'pesos' | 'porcentaje';

export const STAGES: readonly OrderStatus[] = ['recibido', 'en_proceso', 'listo', 'entregado'];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  recibido: 'Recibido',
  en_proceso: 'En proceso',
  listo: 'Listo',
  entregado: 'Entregado',
};

/** Texto del botón que avanza a esa etapa. */
export const NEXT_ACTION: Record<OrderStatus, string> = {
  recibido: 'Marcar como recibida',
  en_proceso: 'Iniciar proceso',
  listo: 'Marcar como lista',
  entregado: 'Marcar como entregada',
};

/** Versión corta, para la tarjeta de la orden. */
export const NEXT_SHORT: Record<OrderStatus, string> = { recibido: 'Recibida', en_proceso: 'Iniciar', listo: 'Terminar', entregado: 'Entregar' };

export const STAGE_DESC: Record<OrderStatus, string> = {
  recibido: 'Tus prendas fueron registradas y etiquetadas en sucursal.',
  en_proceso: 'Estamos lavando, planchando y doblando tu ropa.',
  listo: 'Tu orden está terminada y lista para entrega.',
  entregado: 'Orden entregada. ¡Gracias por tu preferencia!',
};

export const STAGE_COLOR: Record<OrderStatus, string> = {
  recibido: '#64748B',
  en_proceso: '#D97706',
  listo: '#059669',
  entregado: '#0B4FA8',
};

/** Estados de pago: un solo nombre neutral en toda la app (lo leen personal y cliente). */
export const PAYMENT_STATUSES: readonly PaymentStatus[] = ['pendiente', 'anticipo', 'pagado'];
export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  pendiente: 'Pendiente de pago',
  anticipo: 'Anticipo',
  pagado: 'Pagado',
};
export const PAYMENT_SHORT: Record<PaymentStatus, string> = {
  pendiente: 'Pendiente',
  anticipo: 'Anticipo',
  pagado: 'Pagado',
};

export const PAYMENT_METHODS: readonly PaymentMethod[] = ['efectivo', 'tarjeta', 'transferencia'];
export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  transferencia: 'Transferencia',
};

export interface OrderPayment {
  id: string;
  amount: number;
  method: PaymentMethod | null;
  received_at: string;
  received_by_name: string;
  voided_at: string | null;
  voided_by_name: string;
}

export interface SalesSummary {
  sold: number;
  orders: number;
  avg_ticket: number;
  collected: number;
  by_method: Record<PaymentMethod | 'sin_metodo', number>;
  pending: number;
  stages: Partial<Record<OrderStatus, number>>;
}

export const SERVICE_TYPE_LABEL: Record<ServiceType, string> = {
  mostrador: 'En sucursal',
  domicilio: 'A domicilio',
};

export const CATEGORIES = [
  'Lavado por Kilo',
  'Planchado',
  'Blancos y Cama',
  'Chamarras y Chalecos',
  'Tapetes, Hogar y Peluches',
  'Calzado y Especiales',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const ROLE_LABEL: Record<StaffRole, string> = { employee: 'Empleado', admin: 'Administrador', owner: 'Propietario' };

/** Administrador y Propietario ven resumen, bitácora, cancelan órdenes y editan precios. */
export const isAdminRole = (r: StaffRole | null | undefined): boolean => r === 'admin' || r === 'owner';

export interface Service {
  id: string;
  category: Category;
  name: string;
  price: number;
  unit: ServiceUnit;
  extra_100g: number | null;
  sort_order: number;
}

export interface OrderItem {
  name: string;
  unit: ServiceUnit;
  qty: number;
  unit_price: number;
  subtotal: number;
  breakdown: string;
}

/** Campos comunes a una orden guardada, una orden rastreada y un borrador (para recibo/PNG/WhatsApp). */
export interface ReceiptOrder {
  folio: number;
  /** Fecha de recepción (cuando se creó la orden). */
  created_at?: string;
  code: string;
  customer_name: string;
  customer_phone?: string;
  service_type: ServiceType;
  delivery_fee: number;
  delivery_date: string | null;
  delivery_time: string | null;
  items: OrderItem[];
  subtotal: number;
  /** Porcentaje del descuento a mano; 0 si se dio en pesos o no hay. */
  discount_pct: number;
  discount_amount: number;
  total: number;
  payment_status: PaymentStatus;
  advance_paid: number;
  customer_notes: string;
  internal_notes?: string;
  status: OrderStatus;
}

export interface Order extends ReceiptOrder {
  /** Cliente del directorio; null si la orden se creó sin teléfono o el cliente se eliminó. */
  customer_id: string | null;
  id: string;
  customer_phone: string;
  internal_notes: string;
  created_by: StaffRole | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  events: Partial<Record<OrderStatus, string>>;
  /** Cuántas fotos tiene (solo las ve el personal). */
  photo_count?: number;
}

export interface TrackedOrder extends ReceiptOrder {
  id: string;
  created_at: string;
  updated_at: string;
  cancelled: boolean;
  events: Partial<Record<OrderStatus, string>>;
}

export interface PublicSettings {
  business_name: string;
  short_name: string;
  address: string;
  whatsapp: string;
  catalog_url: string;
  hours: string;
  loyalty_policy: string;
  bank_name: string;
  bank_holder: string;
  bank_clabe: string;
  logo_data_url: string;
  pin_login_enabled: boolean;
}

export interface Settings extends PublicSettings {
  next_folio: number;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  notes: string;
  orders_count: number;
  last_order_at: string | null;
}

export interface AuditEntry {
  id: number;
  at: string;
  actor: StaffRole | null;
  actor_name: string;
  action: string;
  folio: number | null;
  detail: string;
}

export function orderBalance(o: Pick<ReceiptOrder, 'payment_status' | 'total' | 'advance_paid'>): number {
  if (o.payment_status === 'pagado') return 0;
  if (o.payment_status === 'anticipo') return Math.max(0, round2(o.total - (o.advance_paid || 0)));
  return o.total || 0;
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const byDelivery = (a: Order, b: Order) =>
  `${a.delivery_date ?? '9999'} ${a.delivery_time ?? '99'}`.localeCompare(`${b.delivery_date ?? '9999'} ${b.delivery_time ?? '99'}`);

/**
 * Órdenes listas que toca entregar hoy: entrega hoy, ya pasada o sin fecha.
 * Las que se entregan otro día aparecen cuando llegue su día. La más vieja primero, sin fecha al final.
 */
export function readyForPickup(orders: Order[], today: string): Order[] {
  return orders
    .filter((o) => o.status === 'listo' && (!o.delivery_date || o.delivery_date <= today))
    .sort(byDelivery);
}

/** Avisos de ropa sin recoger: días desde que la orden quedó lista. */
export const PICKUP_MILESTONES = [7, 15, 30, 45, 60] as const;

const DAY_MS = 86_400_000;
const isoToMs = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const msToIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** Suma días a una fecha AAAA-MM-DD. */
export const addDaysISO = (iso: string, days: number) => msToIso(isoToMs(iso) + days * DAY_MS);

/** Día (CDMX) en que la orden quedó lista, o null si no está lista. */
function readyDay(o: Order): string | null {
  const at = o.events.listo;
  if (o.status !== 'listo' || !at) return null;
  return new Date(at).toLocaleDateString('sv', { timeZone: 'America/Mexico_City' });
}

/** Días completos que lleva la orden lista esperando al cliente (null si no está lista). */
export function daysWaiting(o: Order, today: string): number | null {
  const day = readyDay(o);
  return day ? Math.round((isoToMs(today) - isoToMs(day)) / DAY_MS) : null;
}

/** Aviso alcanzado (7, 15, 30, 45 o 60 días) o null si aún no llega a 7. */
export function pickupMilestone(days: number | null): number | null {
  if (days == null) return null;
  return [...PICKUP_MILESTONES].reverse().find((m) => days >= m) ?? null;
}

/** Órdenes listas que llevan 7 días o más sin recoger, la más vieja primero. */
export function uncollected(orders: Order[], today: string): { order: Order; days: number }[] {
  return orders
    .map((order) => ({ order, days: daysWaiting(order, today) }))
    .filter((x): x is { order: Order; days: number } => x.days != null && x.days >= PICKUP_MILESTONES[0])
    .sort((a, b) => b.days - a.days);
}

/** Órdenes con saldo por cobrar, la más vieja primero, y cuánto suman. */
export function withBalance(orders: Order[]): { orders: Order[]; total: number } {
  const list = orders.filter((o) => orderBalance(o) > 0).sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { orders: list, total: round2(list.reduce((sum, o) => sum + orderBalance(o), 0)) };
}

/** Saldo por cobrar de cada cliente; solo aparecen los que deben. */
export function balanceByCustomer(orders: Order[]): Map<string, number> {
  const due = new Map<string, number>();
  for (const o of withBalance(orders).orders) {
    if (o.customer_id) due.set(o.customer_id, round2((due.get(o.customer_id) ?? 0) + orderBalance(o)));
  }
  return due;
}

export interface AlertItem {
  /** Estable por orden y aviso: sirve para recordar cuáles ya se revisaron. */
  id: string;
  kind: 'late' | 'pickup';
  order: Order;
  /** Día en que salió el aviso (AAAA-MM-DD). */
  date: string;
  /** Días sin recoger (solo «pickup»). */
  days?: number;
}

/**
 * Avisos vigentes, el más reciente primero:
 * - atrasada: desde el día siguiente a su entrega, mientras siga sin terminar;
 * - sin recoger: el último aviso alcanzado (7, 15, 30, 45 o 60 días), fechado el día que se cumplió.
 */
export function buildAlerts(orders: Order[], today: string): AlertItem[] {
  const late: AlertItem[] = workForToday(orders, today).late.map((order) => ({
    id: `late-${order.id}`, kind: 'late', order, date: addDaysISO(order.delivery_date!, 1),
  }));
  const pickup: AlertItem[] = uncollected(orders, today).map(({ order, days }) => {
    const m = pickupMilestone(days)!;
    return { id: `pickup-${order.id}-${m}`, kind: 'pickup', order, days, date: addDaysISO(readyDay(order)!, m) };
  });
  return [...late, ...pickup].sort((a, b) => b.date.localeCompare(a.date));
}

/** Órdenes sin entregar con entrega después de hoy, en orden de entrega (para planear). */
export function upcomingOrders(orders: Order[], today: string): Order[] {
  return orders.filter((o) => o.status !== 'entregado' && !!o.delivery_date && o.delivery_date > today).sort(byDelivery);
}

/** Etapas en las que la ropa todavía está por lavar o planchar. */
const IN_WORK: readonly OrderStatus[] = ['recibido', 'en_proceso'];

/**
 * Trabajo del día: órdenes aún sin terminar cuya entrega es hoy o ya pasó.
 * Ordenadas por fecha y hora de entrega (las más atrasadas primero).
 */
export function workForToday(orders: Order[], today: string): { late: Order[]; today: Order[] } {
  const pending = orders
    .filter((o) => IN_WORK.includes(o.status) && !!o.delivery_date && o.delivery_date <= today)
    .sort((a, b) => `${a.delivery_date} ${a.delivery_time ?? '99'}`.localeCompare(`${b.delivery_date} ${b.delivery_time ?? '99'}`));
  return { late: pending.filter((o) => o.delivery_date! < today), today: pending.filter((o) => o.delivery_date === today) };
}

/** Condiciones que van al pie de la nota. El resguardo solo aplica a lo que se recoge en sucursal. */
export function receiptTerms(serviceType: ServiceType): { title: string; text: string }[] {
  return [
    ...(serviceType === 'mostrador' ? [{
      title: 'Resguardo de prendas',
      text: 'Sin costo hasta 30 días naturales después de la fecha de entrega. Del día 31 al 60, cargo de $2 por día. Después de 60 días se dispondrá de las prendas, previo aviso.',
    }] : []),
    {
      title: 'Cuidado de las prendas',
      text: 'Respondemos por daños o pérdidas atribuibles al servicio. Favor de revisar las prendas al recibirlas y reportar cualquier inconformidad a la brevedad.',
    },
  ];
}

export interface ReceiptLine { label: string; amount: number; tone?: 'ok' | 'warn' }

/** Renglones de la nota antes y después del total. Los de antes siempre suman el total. */
export function receiptLines(o: ReceiptOrder): { before: ReceiptLine[]; after: ReceiptLine[] } {
  const balance = orderBalance(o);
  return {
    before: [
      { label: 'Subtotal', amount: o.subtotal },
      ...(o.discount_amount > 0 ? [{ label: o.discount_pct > 0 ? `Descuento (${o.discount_pct}%)` : 'Descuento', amount: -o.discount_amount }] : []),
      ...(o.delivery_fee > 0 ? [{ label: 'Envío / Recolección', amount: o.delivery_fee }] : []),
    ],
    after: o.payment_status === 'pagado' ? [{ label: 'Pagado', amount: o.total, tone: 'ok' }]
      : o.payment_status === 'anticipo' ? [{ label: 'Anticipo', amount: o.advance_paid }, { label: 'Saldo pendiente', amount: balance, tone: 'warn' }]
        : [{ label: 'Pendiente de pago', amount: balance, tone: 'warn' }],
  };
}
