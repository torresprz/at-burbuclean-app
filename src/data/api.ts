import { useEffect } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { supabase } from '../lib/supabase';
import { tidyName } from '../lib/names';
import { todayISO } from '../lib/format';
import { fetchAll } from '../lib/paginate';
import {
  CATEGORIES,
  type AuditEntry,
  type Customer,
  type DiscountType,
  type Order,
  type OrderItem,
  type OrderStatus,
  type OrderPayment,
  type PaymentMethod,
  type PaymentStatus,
  type SalesSummary,
  type PublicSettings,
  type Service,
  type ServiceType,
  type Settings,
  type TrackedOrder,
} from '../lib/domain';

export const qk = {
  publicSettings: ['public-settings'] as const,
  settings: ['settings'] as const,
  services: ['services'] as const,
  orders: ['orders'] as const,
  audit: ['audit'] as const,
  staff: ['staff-overview'] as const,
  customers: ['customers'] as const,
  payments: (orderId: string) => ['payments', orderId] as const,
  summary: (from: string | null, to: string | null) => ['summary', from, to] as const,
  track: (folio: number, code: string) => ['track', folio, code] as const,
  myDay: (memberId: string) => ['my-day', memberId] as const,
  cash: ['cash'] as const,
};

// ---------------------------------------------------------------------------
// Esquemas de respuestas RPC (las tablas ya vienen tipadas por la BD)
// ---------------------------------------------------------------------------
const publicSettingsSchema = z.object({
  business_name: z.string(),
  short_name: z.string(),
  address: z.string(),
  whatsapp: z.string(),
  catalog_url: z.string(),
  hours: z.string(),
  loyalty_policy: z.string(),
  bank_name: z.string(),
  bank_holder: z.string(),
  bank_clabe: z.string(),
  logo_data_url: z.string(),
  pin_login_enabled: z.boolean().default(true),
});

const stageEnum = z.enum(['recibido', 'en_proceso', 'listo', 'entregado']);
const itemSchema = z.object({
  name: z.string(),
  unit: z.enum(['kg', 'pza']),
  qty: z.number(),
  unit_price: z.number(),
  subtotal: z.number(),
  breakdown: z.string(),
});
const trackedSchema = z.object({
  id: z.string(),
  folio: z.number(),
  code: z.string(),
  customer_name: z.string(),
  service_type: z.enum(['mostrador', 'domicilio']),
  delivery_fee: z.number(),
  delivery_date: z.string().nullable(),
  delivery_time: z.string().nullable(),
  subtotal: z.number(),
  discount_pct: z.number(),
  discount_amount: z.number(),
  total: z.number(),
  payment_status: z.enum(['pendiente', 'anticipo', 'pagado']),
  advance_paid: z.number(),
  customer_notes: z.string(),
  status: stageEnum,
  created_at: z.string(),
  updated_at: z.string(),
  cancelled: z.boolean().default(false),
  items: z.array(itemSchema),
  events: z.record(z.string(), z.string()),
});

export const DEFAULT_PUBLIC_SETTINGS: PublicSettings = {
  business_name: 'BurbuClean Lavandería & Planchaduría',
  short_name: 'BurbuClean',
  address: '',
  whatsapp: '',
  catalog_url: '',
  hours: '',
  loyalty_policy: '',
  bank_name: '',
  bank_holder: '',
  bank_clabe: '',
  logo_data_url: '',
  pin_login_enabled: true,
};

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------
export function usePublicSettings() {
  return useQuery({
    queryKey: qk.publicSettings,
    queryFn: async (): Promise<PublicSettings> => {
      const { data, error } = await supabase.rpc('get_public_settings');
      if (error) throw error;
      return publicSettingsSchema.parse(data);
    },
    staleTime: 5 * 60_000,
    placeholderData: DEFAULT_PUBLIC_SETTINGS,
  });
}

export function useSettings() {
  return useQuery({
    queryKey: qk.settings,
    queryFn: async (): Promise<Settings> => {
      const { data, error } = await supabase.from('settings').select('*').eq('id', 1).single();
      if (error) throw error;
      return data as Settings;
    },
  });
}

export function useServices() {
  return useQuery({
    queryKey: qk.services,
    queryFn: async (): Promise<Service[]> => {
      const { data, error } = await supabase.from('services').select('id, category, name, price, unit, extra_100g, sort_order');
      if (error) throw error;
      const rank = (c: string) => CATEGORIES.indexOf(c as (typeof CATEGORIES)[number]);
      return (data as Service[]).sort((a, b) => rank(a.category) - rank(b.category) || a.sort_order - b.sort_order || a.name.localeCompare(b.name));
    },
    staleTime: 60_000,
  });
}

interface OrderRow extends Omit<Order, 'items' | 'events'> {
  items: (OrderItem & { position: number })[];
  events: { status: OrderStatus; at: string }[];
  photos?: { count: number }[];
}

function mapOrder({ photos, ...r }: OrderRow): Order {
  return {
    ...r,
    photo_count: photos?.[0]?.count ?? 0,
    delivery_time: r.delivery_time ? r.delivery_time.slice(0, 5) : null,
    items: [...r.items].sort((a, b) => a.position - b.position),
    events: Object.fromEntries(r.events.map((e) => [e.status, e.at])),
  };
}

/**
 * Realtime: cualquier cambio en órdenes refresca la lista en todos los dispositivos.
 * Montar UNA sola vez (StaffLayout): un canal con el mismo nombre no admite
 * registrar callbacks después de `subscribe()`.
 */
export function useOrdersRealtime() {
  const qc = useQueryClient();
  useEffect(() => {
    const channel = supabase
      .channel('orders-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        void qc.invalidateQueries({ queryKey: qk.orders });
        void qc.invalidateQueries({ queryKey: ['payments'] });
      void qc.invalidateQueries({ queryKey: qk.cash });
        void qc.invalidateQueries({ queryKey: ['summary'] });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [qc]);
}

const ORDER_COLUMNS = '*, items:order_items(name, unit, qty, unit_price, subtotal, breakdown, position), events:order_status_events(status, at), photos:order_photos(count)';

/** Todas las órdenes sin entregar o con saldo, sin importar su antigüedad, y las 500 más recientes ya cerradas. */
export function useOrders() {
  return useQuery({
    queryKey: qk.orders,
    queryFn: async (): Promise<Order[]> => {
      const [open, closed] = await Promise.all([
        fetchAll((a, b) => supabase.from('orders').select(ORDER_COLUMNS)
          .is('cancelled_at', null).or('status.neq.entregado,payment_status.neq.pagado')
          .order('created_at', { ascending: false }).order('id').range(a, b)),
        supabase.from('orders').select(ORDER_COLUMNS)
          .is('cancelled_at', null).eq('status', 'entregado').eq('payment_status', 'pagado')
          .order('created_at', { ascending: false }).limit(500),
      ]);
      if (closed.error) throw closed.error;
      // Por id: una orden que se cierra entre las dos consultas puede venir en ambas.
      const byId = new Map(([...closed.data, ...open] as unknown as OrderRow[]).map((o) => [o.id, o]));
      return [...byId.values()].sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at)).map(mapOrder);
    },
  });
}

/** Historial completo de un cliente, sin canceladas. Comparte el prefijo de `orders` para refrescarse con ellas. */
export function useCustomerOrders(customerId: string) {
  return useQuery({
    queryKey: [...qk.orders, 'customer', customerId],
    queryFn: async (): Promise<Order[]> => {
      const rows = await fetchAll((a, b) => supabase.from('orders').select(ORDER_COLUMNS)
        .eq('customer_id', customerId).is('cancelled_at', null)
        .order('created_at', { ascending: false }).order('id').range(a, b));
      return (rows as unknown as OrderRow[]).map(mapOrder);
    },
  });
}

/** Directorio completo (cientos de filas): se filtra en el cliente, sin ida y vuelta por tecla. */
export function useCustomers() {
  return useQuery({
    queryKey: qk.customers,
    staleTime: 60_000,
    queryFn: async (): Promise<Customer[]> => {
      const rows = await fetchAll((a, b) => supabase
        .from('customers')
        .select('id, name, phone, notes, orders_count, last_order_at')
        .order('last_order_at', { ascending: false, nullsFirst: false })
        .order('name').order('id').range(a, b));
      return rows as Customer[];
    },
  });
}

/** Lo rutinario: se oculta en «Importante». Es lista de exclusión para que una acción nueva se vea por defecto. */
const ROUTINE_ACTIONS = ['Etapa actualizada', 'Inicio de sesión', 'Orden creada', 'Nota creada'];

export function useAudit(all: boolean, limit: number) {
  return useQuery({
    queryKey: [...qk.audit, all, limit],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<AuditEntry[]> => {
      let q = supabase.from('audit_log').select('*');
      if (!all) q = q.not('action', 'in', `(${ROUTINE_ACTIONS.map((a) => `"${a}"`).join(',')})`);
      const { data, error } = await q.order('at', { ascending: false }).limit(limit);
      if (error) throw error;
      return data as AuditEntry[];
    },
  });
}

const staffOverviewSchema = z.object({
  pin_login_enabled: z.boolean(),
  pins_are_default: z.boolean(),
  recovery_codes_left: z.number(),
  current_member_id: z.string().nullable(),
  current_method: z.enum(['passkey', 'pin', 'recovery']).nullable(),
  members: z.array(z.object({
    id: z.string(),
    display_name: z.string(),
    role: z.enum(['employee', 'admin', 'owner']),
    active: z.boolean(),
    devices: z.array(z.object({ id: z.string(), label: z.string(), created_at: z.string(), last_used_at: z.string().nullable() })),
  })),
});
export type StaffOverview = z.infer<typeof staffOverviewSchema>;
export type StaffMember = StaffOverview['members'][number];

/** Personas, dispositivos y estado de acceso (solo Propietario). */
export function useStaffOverview(enabled: boolean) {
  return useQuery({
    queryKey: qk.staff,
    enabled,
    queryFn: async (): Promise<StaffOverview> => {
      const { data, error } = await supabase.rpc('staff_overview');
      if (error) throw error;
      return staffOverviewSchema.parse(data);
    },
  });
}

export function useTrackOrder(folio: number, code: string) {
  return useQuery({
    queryKey: qk.track(folio, code),
    enabled: Number.isInteger(folio) && folio > 0 && /^([A-Z0-9]{4}|[A-Z0-9]{6})$/.test(code),
    queryFn: async (): Promise<TrackedOrder | null> => {
      const { data, error } = await supabase.rpc('track_order', { p_folio: folio, p_code: code });
      if (error) throw error;
      if (!data) return null;
      const parsed = trackedSchema.parse(data);
      return { ...parsed, events: parsed.events as TrackedOrder['events'] };
    },
    refetchInterval: 20_000,
    retry: false,
  });
}

// ---------------------------------------------------------------------------
// Mutaciones
// ---------------------------------------------------------------------------
export type NewOrderInput = {
  customer_name: string;
  customer_phone: string;
  service_type: ServiceType;
  delivery_fee: number;
  delivery_date: string;
  delivery_time: string;
  items: { service_id: string; qty: number }[];
  discount_type: DiscountType;
  discount_value: number;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod | null;
  advance_paid: number;
  customer_notes: string;
  internal_notes: string;
};

export function useCreateOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewOrderInput) => {
      const { data, error } = await supabase.rpc('create_order', { p_input: input });
      if (error) throw error;
      return z.object({ id: z.string(), folio: z.number(), code: z.string() }).parse(data);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.orders });
      void qc.invalidateQueries({ queryKey: qk.settings });
      void qc.invalidateQueries({ queryKey: qk.customers });
      void qc.invalidateQueries({ queryKey: qk.cash });
    },
  });
}

export function useSetOrderStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: OrderStatus }) => {
      const { error } = await supabase.rpc('set_order_status', { p_order_id: id, p_status: status });
      if (error) throw error;
    },
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: qk.orders });
      const prev = qc.getQueryData<Order[]>(qk.orders);
      qc.setQueryData<Order[]>(qk.orders, (list) =>
        list?.map((o) => (o.id === id ? { ...o, status, events: { ...o.events, [status]: new Date().toISOString() } } : o)),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(qk.orders, ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.orders }),
  });
}

/** «Mi día»: notas que creó y lo que cobró este miembro desde las 00:00 locales. */
export function useMyDay(memberId: string | undefined) {
  return useQuery({
    queryKey: qk.myDay(memberId ?? ''),
    enabled: !!memberId,
    queryFn: async () => {
      const since = new Date(`${todayISO()}T00:00:00`).toISOString();
      const [orders, pays] = await Promise.all([
        supabase.from('orders').select('id', { count: 'exact', head: true })
          .eq('created_by_member', memberId!).is('cancelled_at', null).gte('created_at', since),
        supabase.from('order_payments').select('amount')
          .eq('received_by_member', memberId!).is('voided_at', null).gte('received_at', since),
      ]);
      if (orders.error) throw orders.error;
      if (pays.error) throw pays.error;
      return { notes: orders.count ?? 0, collected: pays.data.reduce((s, p) => s + Number(p.amount), 0), payments: pays.data.length };
    },
  });
}

// -----------------------------------------------------------------------------
// Caja: apertura con fondo, gastos/retiros y corte (una caja por día para el local)
// -----------------------------------------------------------------------------
const cashMovementSchema = z.object({
  id: z.string(), kind: z.enum(['gasto', 'retiro']), amount: z.coerce.number(), reason: z.string(),
  created_at: z.string(), created_by_name: z.string(), voided_at: z.string().nullable(),
});
const cashStatusSchema = z.object({
  state: z.enum(['none', 'open', 'closed']),
  today: z.string(),
  session: z.object({
    id: z.string(), business_date: z.string(), opening_amount: z.coerce.number(),
    opened_at: z.string(), opened_by_name: z.string(),
    closed_at: z.string().nullable(), closed_by_name: z.string(),
    counted_amount: z.coerce.number().nullable(), difference: z.coerce.number().nullable(), notes: z.string(),
  }).optional(),
  // null = corte a ciegas (empleado con la caja abierta); ausente = caja sin abrir.
  cash_sales: z.coerce.number().nullable().default(0),
  cash_out: z.coerce.number().default(0),
  expected: z.coerce.number().nullable().default(0),
  movements: z.array(cashMovementSchema).default([]),
});
export type CashStatus = z.infer<typeof cashStatusSchema>;
export type CashMovement = z.infer<typeof cashMovementSchema>;

export function useCashStatus() {
  return useQuery({
    queryKey: qk.cash,
    queryFn: async (): Promise<CashStatus> => {
      const { data, error } = await supabase.rpc('cash_status');
      if (error) throw error;
      return cashStatusSchema.parse(data);
    },
  });
}

function useCashMutation<T, R = void>(fn: (v: T) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.cash });
      void qc.invalidateQueries({ queryKey: qk.audit });
    },
  });
}

export const useOpenCash = () =>
  useCashMutation(async (amount: number) => {
    const { error } = await supabase.rpc('open_cash', { p_amount: amount });
    if (error) throw error;
  });

export const useAddCashMovement = () =>
  useCashMutation(async ({ kind, amount, reason }: { kind: CashMovement['kind']; amount: number; reason: string }) => {
    const { error } = await supabase.rpc('add_cash_movement', { p_kind: kind, p_amount: amount, p_reason: reason });
    if (error) throw error;
  });

export const useVoidCashMovement = () =>
  useCashMutation(async (id: string) => {
    const { error } = await supabase.rpc('void_cash_movement', { p_id: id });
    if (error) throw error;
  });

export const useCloseCash = () =>
  useCashMutation(async ({ counted, notes }: { counted: number; notes: string }) => {
    const { data, error } = await supabase.rpc('close_cash', { p_counted: counted, p_notes: notes });
    if (error) throw error;
    return z.object({ expected: z.coerce.number(), counted: z.coerce.number(), difference: z.coerce.number() }).parse(data);
  });

export interface CashCut {
  id: string; business_date: string; opening_amount: number; cash_sales: number | null; cash_out: number | null;
  expected_amount: number | null; counted_amount: number | null; difference: number | null;
  opened_by_name: string; closed_by_name: string; closed_at: string | null; notes: string;
}

const CASH_CUT_COLUMNS = 'id, business_date, opening_amount, cash_sales, cash_out, expected_amount, counted_amount, difference, opened_by_name, closed_by_name, closed_at, notes';

/** Cortes de caja hechos entre dos días (AAAA-MM-DD, inclusive; null = sin límite), el más reciente primero. */
export async function fetchCashCuts(fromDate: string | null, toDate: string | null = null): Promise<CashCut[]> {
  return fetchAll((a, b) => {
    let q = supabase.from('cash_sessions').select(CASH_CUT_COLUMNS).not('closed_at', 'is', null)
      .order('business_date', { ascending: false }).order('id').range(a, b);
    if (fromDate) q = q.gte('business_date', fromDate);
    if (toDate) q = q.lte('business_date', toDate);
    return q;
  });
}

export function useCashCuts(fromDate: string | null, toDate: string | null = null) {
  return useQuery({ queryKey: [...qk.cash, 'cuts', fromDate, toDate], queryFn: () => fetchCashCuts(fromDate, toDate) });
}

/** Cobros en [desde, hasta) (ISO; null = sin límite), con folio y cliente de la orden; incluye anulados. */
export async function fetchPaymentsForExport(fromISO: string | null, toISO: string | null = null) {
  return fetchAll((a, b) => {
    let q = supabase.from('order_payments')
      .select('received_at, amount, method, received_by_name, voided_at, voided_by_name, orders(folio, customer_name)')
      .order('received_at').order('id').range(a, b);
    if (fromISO) q = q.gte('received_at', fromISO);
    if (toISO) q = q.lt('received_at', toISO);
    return q;
  });
}

/** Órdenes creadas en [desde, hasta) (ISO; null = sin límite); incluye canceladas. */
export async function fetchOrdersForExport(fromISO: string | null, toISO: string | null = null) {
  return fetchAll((a, b) => {
    let q = supabase.from('orders')
      .select('folio, created_at, customer_name, customer_phone, service_type, total, discount_amount, delivery_fee, payment_status, advance_paid, status, delivery_date, created_by_name, cancelled_at, cancel_reason')
      .order('folio').order('id').range(a, b);
    if (fromISO) q = q.gte('created_at', fromISO);
    if (toISO) q = q.lt('created_at', toISO);
    return q;
  });
}

export type PaymentRow = Awaited<ReturnType<typeof fetchPaymentsForExport>>[number];

/** Cobros de un rango para la lista de Resumen. */
export function usePaymentsInRange(fromISO: string | null, toISO: string | null) {
  return useQuery({ queryKey: ['payments', 'range', fromISO, toISO], queryFn: () => fetchPaymentsForExport(fromISO, toISO) });
}

export function useOrderPayments(orderId: string | null) {
  return useQuery({
    queryKey: qk.payments(orderId ?? ''),
    enabled: !!orderId,
    queryFn: async (): Promise<OrderPayment[]> => {
      const { data, error } = await supabase
        .from('order_payments')
        .select('id, amount, method, received_at, received_by_name, voided_at, voided_by_name')
        .eq('order_id', orderId!)
        .order('received_at');
      if (error) throw error;
      return data;
    },
  });
}

function usePaymentMutation<T, R = void>(fn: (v: T) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.orders });
      void qc.invalidateQueries({ queryKey: ['payments'] });
      void qc.invalidateQueries({ queryKey: ['summary'] });
      void qc.invalidateQueries({ queryKey: qk.audit });
    },
  });
}

export const useAddPayment = () =>
  usePaymentMutation(async ({ orderId, amount, method }: { orderId: string; amount: number; method: PaymentMethod }) => {
    const { error } = await supabase.rpc('add_order_payment', { p_order_id: orderId, p_amount: amount, p_method: method });
    if (error) throw error;
  });

const discountedSchema = z.object({
  discount_pct: z.number(), discount_amount: z.number(), total: z.number(), advance_paid: z.number(),
  payment_status: z.enum(['pendiente', 'anticipo', 'pagado']),
});

/** Pone, cambia o quita (0) el descuento de una orden ya creada; devuelve sus importes nuevos. */
export const useSetDiscount = () =>
  usePaymentMutation(async ({ orderId, type, value }: { orderId: string; type: DiscountType; value: number }) => {
    const { data, error } = await supabase.rpc('set_order_discount', { p_order_id: orderId, p_type: type, p_value: value });
    if (error) throw error;
    return discountedSchema.parse(data);
  });

export const useVoidPayment = () =>
  usePaymentMutation(async (paymentId: string) => {
    const { error } = await supabase.rpc('void_order_payment', { p_payment_id: paymentId });
    if (error) throw error;
  });

const money = z.number();
const summarySchema = z.object({
  sold: money, orders: z.number(), avg_ticket: money, collected: money, pending: money,
  by_method: z.object({ efectivo: money, tarjeta: money, transferencia: money, sin_metodo: money }),
  stages: z.record(z.string(), z.number()),
});

/** Resumen calculado en el servidor. from/to en ISO; null = sin límite. */
export function useSalesSummary(from: string | null, to: string | null) {
  return useQuery({
    queryKey: qk.summary(from, to),
    queryFn: async (): Promise<SalesSummary> => {
      const { data, error } = await supabase.rpc('sales_summary', { p_from: from as string, p_to: to as string });
      if (error) throw error;
      return summarySchema.parse(data) as SalesSummary;
    },
  });
}

export function useCancelOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const { error } = await supabase.rpc('cancel_order', { p_order_id: id, p_reason: reason });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.orders }),
  });
}

export type ServiceInput = Omit<Service, 'id' | 'sort_order'> & { id?: string };

export function useSaveService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...row }: ServiceInput) => {
      const payload = { ...row, extra_100g: row.unit === 'kg' ? row.extra_100g : null };
      const { error } = id
        ? await supabase.from('services').update(payload).eq('id', id)
        : await supabase.from('services').insert({ ...payload, sort_order: 999 });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.services }),
  });
}

export function useDeleteService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('services').delete().eq('id', id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.services }),
  });
}

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Omit<Settings, 'id'>>) => {
      const { error } = await supabase.from('settings').update(patch).eq('id', 1);
      if (error) throw error;
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.settings });
      void qc.invalidateQueries({ queryKey: qk.publicSettings });
    },
  });
}

function useStaffMutation<TVars, TResult = void>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.staff });
      void qc.invalidateQueries({ queryKey: qk.audit });
      void qc.invalidateQueries({ queryKey: qk.publicSettings });
    },
  });
}

export const useSetPins = () =>
  useStaffMutation(async ({ employee, admin }: { employee: string; admin: string }) => {
    const { error } = await supabase.rpc('set_staff_pins', { p_employee_pin: employee, p_admin_pin: admin });
    if (error) throw error;
  });

export const useCreateMember = () =>
  useStaffMutation(async ({ name, role }: { name: string; role: 'admin' | 'employee' }) => {
    const { data, error } = await supabase.rpc('staff_member_create', { p_display_name: name, p_role: role });
    if (error) throw error;
    return z.string().parse(data);
  });

export const useUpdateMember = () =>
  useStaffMutation(async ({ id, name, active }: { id: string; name: string; active: boolean }) => {
    const { error } = await supabase.rpc('staff_member_update', { p_member_id: id, p_display_name: name, p_active: active });
    if (error) throw error;
  });

export const useCreateEnrollment = () =>
  useStaffMutation(async (memberId: string) => {
    const { data, error } = await supabase.rpc('staff_enrollment_create', { p_member_id: memberId });
    if (error) throw error;
    return z.object({ token: z.string(), expires_at: z.string() }).parse(data);
  });

export const useRevokePasskey = () =>
  useStaffMutation(async (passkeyId: string) => {
    const { error } = await supabase.rpc('staff_passkey_revoke', { p_passkey_id: passkeyId });
    if (error) throw error;
  });

export const useSetPinLogin = () =>
  useStaffMutation(async (enabled: boolean) => {
    const { error } = await supabase.rpc('set_pin_login', { p_enabled: enabled });
    if (error) throw error;
  });

export const useGenerateRecoveryCodes = () =>
  useStaffMutation(async () => {
    const { data, error } = await supabase.rpc('generate_recovery_codes');
    if (error) throw error;
    return z.array(z.string()).parse(data);
  });

function useCustomerMutation<TVars, TResult = void>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.customers });
      void qc.invalidateQueries({ queryKey: qk.audit });
    },
  });
}

export const useSaveCustomer = () =>
  useCustomerMutation(async (c: { id: string | null; name: string; phone: string; notes: string }) => {
    const { data, error } = await supabase.rpc('save_customer', { p_id: c.id as string /* null = cliente nuevo; el generador no marca args nulos */, p_name: c.name, p_phone: c.phone, p_notes: c.notes });
    if (error) throw error;
    return z.string().parse(data);
  });

export const useDeleteCustomer = () =>
  useCustomerMutation(async (id: string) => {
    const { error } = await supabase.rpc('delete_customer', { p_id: id });
    if (error) throw error;
  });

export const useImportCustomers = () =>
  useCustomerMutation(async (rows: { name: string; phone: string }[]) => {
    const { data, error } = await supabase.rpc('import_customers', { p_rows: rows.map((r) => ({ ...r, name: tidyName(r.name) })) });
    if (error) throw error;
    return z.object({ inserted: z.number(), existing: z.number(), skipped: z.number() }).parse(data);
  });
