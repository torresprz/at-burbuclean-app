import { useSyncExternalStore } from 'react';
import { buildAlerts } from '../lib/domain';
import { todayISO } from '../lib/format';
import { useOrders } from './api';

// Avisos revisados, por celular. Se comparte entre la campana del encabezado (contador) y la hoja de avisos.
const READ_KEY = 'burbuclean-alerts-read';
const listeners = new Set<() => void>();
let readRaw = localStorage.getItem(READ_KEY) ?? '[]';
const subscribe = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); };
function saveRead(ids: string[]) {
  readRaw = JSON.stringify(ids);
  localStorage.setItem(READ_KEY, readRaw);
  listeners.forEach((fn) => fn());
}
const parseRead = (raw: string): Set<string> => {
  try { return new Set(JSON.parse(raw) as string[]); } catch { return new Set(); }
};

/** Avisos vigentes y cuáles faltan por revisar en este celular. */
export function useAlerts() {
  const raw = useSyncExternalStore(subscribe, () => readRaw);
  const { data: orders = [] } = useOrders();
  const today = todayISO(0);
  const alerts = buildAlerts(orders, today);
  const read = parseRead(raw);
  const unread = alerts.filter((a) => !read.has(a.id)).length;
  const markRead = (ids: string[]) =>
    // Solo se guardan los avisos vigentes para que la lista no crezca sin fin.
    saveRead([...new Set([...read, ...ids])].filter((id) => alerts.some((a) => a.id === id)));
  return { alerts, read, unread, markRead, today };
}
