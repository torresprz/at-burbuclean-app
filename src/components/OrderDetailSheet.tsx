import { isAdminRole } from '../lib/domain';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import type { Order, PublicSettings } from '../lib/domain';
import { copyText } from '../lib/clipboard';
import { buildWaText, trackUrl, waUrl } from '../lib/whatsapp';
import { Icon } from './icons';
import { ReceiptCard } from './ReceiptCard';
import { Sheet, SheetHeader } from './Sheet';
import { useToast } from './Toast';

interface Props {
  order: Order | null;
  settings: PublicSettings;
  newlySaved?: boolean;
  onClose: () => void;
  onOpenPng: (o: Order) => void;
}

export function OrderDetailSheet({ order, settings, newlySaved, onClose, onOpenPng }: Props) {
  const toast = useToast();
  const { role } = useAuth();
  const navigate = useNavigate();

  const copy = async (text: string, ok: string) => {
    const done = await copyText(text);
    toast(done ? ok : 'No se pudo copiar', !done);
  };

  return (
    <Sheet open={!!order} onClose={onClose} label="Detalle del pedido">
      {order && (
        <div className="stack-sm">
          <SheetHeader title={newlySaved ? 'Pedido creado' : `Pedido #${order.folio}`} onClose={onClose} />
          <ReceiptCard order={order} settings={settings} showInternal />
          {order.created_by_name && (
            <div className="subtext" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
              <Icon.user /> Atendió: <strong style={{ color: 'var(--text-2)' }}>{order.created_by_name}</strong>
            </div>
          )}
          <div className="stack-xs">
            <button type="button" className="btn btn-primary btn-full" onClick={() => onOpenPng(order)}>
              <Icon.image /> <span>Ver nota en imagen</span>
            </button>
            <a href={waUrl(order.customer_phone, buildWaText(order, settings))} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-full">
              <Icon.wa /> <span>Enviar por WhatsApp</span>
            </a>
            <div className="grid-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => copy(buildWaText(order, settings), 'Mensaje de WhatsApp copiado')}>
                <Icon.copy /> <span>Copiar mensaje</span>
              </button>
              {isAdminRole(role) ? (
                <button type="button" className="btn btn-sky btn-sm" onClick={() => { onClose(); navigate(`/seguimiento/${order.folio}/${order.code}?vista=admin`); }}>
                  <Icon.eye /> <span>Vista del cliente</span>
                </button>
              ) : (
                <button type="button" className="btn btn-sky btn-sm" onClick={() => copy(`Folio: ${order.folio} | Clave: ${order.code} | ${trackUrl(order)}`, 'Folio y clave copiados')}>
                  <Icon.copy /> <span>Copiar folio</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </Sheet>
  );
}
