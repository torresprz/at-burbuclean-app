import { beforeEach, expect, it, vi } from 'vitest';
import { DRAFT_KEY, pendingDraftOf, startDraftFor } from './orderDraft';

const store = new Map<string, string>();
vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
const ana = { id: 'ana', name: 'Ana', phone: '5511112222' };
const saved = () => JSON.parse(store.get(DRAFT_KEY)!) as Record<string, unknown>;
const put = (d: object) => store.set(DRAFT_KEY, JSON.stringify(d));

beforeEach(() => store.clear());

it('sin borrador empieza con el cliente elegido', () => {
  expect(pendingDraftOf('ana')).toBeNull();
  startDraftFor(ana);
  expect(saved()).toEqual({ customerName: 'Ana', customerPhone: '5511112222', customerId: 'ana' });
});

it('conserva los servicios si el borrador es del mismo cliente o aún no tiene cliente', () => {
  put({ customerName: '', customerId: null, items: [1] });
  expect(pendingDraftOf('ana')).toBeNull();
  startDraftFor(ana);
  expect(saved()).toMatchObject({ customerId: 'ana', items: [1] });
  startDraftFor(ana);
  expect(saved()).toMatchObject({ items: [1] });
});

it('avisa si hay una orden a medias de otra persona y no mezcla sus servicios', () => {
  put({ customerName: 'Luis', customerId: 'luis', items: [1], internalNotes: 'x' });
  expect(pendingDraftOf('ana')).toBe('Luis');
  startDraftFor(ana);
  expect(saved()).toEqual({ customerName: 'Ana', customerPhone: '5511112222', customerId: 'ana' });
});
