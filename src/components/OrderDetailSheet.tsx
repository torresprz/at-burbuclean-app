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
    <Sheet open={!!order} onClose={onClose} label="Detalle de la nota">
      {order && (
        <div className="stack-sm">
          <SheetHeader title={newlySaved ? 'Nota Guardada' : `Nota #${order.folio}`} onClose={onClose} />
          <ReceiptCard order={order} settings={settings} showInternal />
          <div className="stack-xs">
            <button type="button" className="btn btn-primary btn-full" onClick={() => onOpenPng(order)}>
              <Icon.image /> <span>Guardar / Descargar Nota PNG</span>
            </button>
            <a href={waUrl(order.customer_phone, buildWaText(order, settings))} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-full">
              <Icon.wa /> <span>Enviar aviso por WhatsApp</span>
            </a>
            <div className="grid-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => copy(buildWaText(order, settings), 'Mensaje de WhatsApp copiado')}>
                <Icon.copy /> <span>Copiar texto</span>
              </button>
              {isAdminRole(role) ? (
                <button type="button" className="btn btn-sky btn-sm" onClick={() => { onClose(); navigate(`/seguimiento/${order.folio}/${order.code}?vista=admin`); }}>
                  <Icon.eye /> <span>Vista Cliente</span>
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
