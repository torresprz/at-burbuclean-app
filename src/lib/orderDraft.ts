/** Borrador de «Nueva orden»: vive en esta pestaña del navegador hasta crear o reiniciar la orden. */
export const DRAFT_KEY = 'burbuclean-draft';

interface DraftCustomer { customerName: string; customerPhone: string; customerId: string | null }
type StoredDraft = Partial<DraftCustomer> & { items?: unknown[] };

function read(): StoredDraft {
  try {
    return (JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '{}') ?? {}) as StoredDraft;
  } catch {
    return {};
  }
}

/** Nombre del otro cliente que tiene una orden a medias (con servicios); null si se puede empezar sin perder nada. */
export function pendingDraftOf(customerId: string): string | null {
  const d = read();
  return d.items?.length && d.customerName && d.customerId !== customerId ? d.customerName : null;
}

/** Deja al cliente elegido en «Nueva orden». Si había una orden a medias de otra persona, la descarta. */
export function startDraftFor(c: { id: string; name: string; phone: string }): void {
  const base = pendingDraftOf(c.id) ? {} : read();
  sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...base, customerName: c.name, customerPhone: c.phone, customerId: c.id }));
}
