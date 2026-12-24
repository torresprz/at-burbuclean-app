import { useEffect, useState } from 'react';
import { isAdminRole } from '../lib/domain';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import type { Order, PublicSettings } from '../lib/domain';
import { copyText } from '../lib/clipboard';
import { generateReceiptPng, type PngAsset } from '../lib/receiptPng';
import { sendNote } from '../lib/sendNote';
import { trackUrl } from '../lib/whatsapp';
import { Icon } from './icons';
import { OrderPhotos } from './OrderPhotos';
import { ReceiptCard } from './ReceiptCard';
import { Sheet, SheetHeader } from './Sheet';
import { useToast } from './Toast';

interface Props {
  order: Order | null;
  settings: PublicSettings;
  newlySaved?: boolean;
  onClose: () => void;
  onOpenPng: (o: Order) => void;
  /** Solo para administradores. */
  onCancel?: (o: Order) => void;
}

export function OrderDetailSheet({ order, settings, newlySaved, onClose, onOpenPng, onCancel }: Props) {
  const toast = useToast();
  const { role } = useAuth();
  const navigate = useNavigate();

  // La imagen se genera al abrir: iOS solo permite compartir dentro del toque, sin esperas.
  const [asset, setAsset] = useState<PngAsset | null>(null);
  useEffect(() => {
    if (!order) return;
    let cancelled = false;
    generateReceiptPng(order, settings).then((a) => !cancelled && setAsset(a), () => undefined);
    return () => { cancelled = true; setAsset(null); };
  }, [order, settings]);

  const share = () => {
    if (!asset) return;
    void sendNote({ blob: asset.blob, filename: asset.filename }).then((r) => {
      if (r === 'unsupported') {
        const url = URL.createObjectURL(asset.blob);
        Object.assign(document.createElement('a'), { href: url, download: asset.filename }).click();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        toast('Este navegador no puede compartir imágenes: se descargó la nota.');
      } else if (r === 'failed' || r === 'blocked') toast('No se pudo compartir la nota', true);
    });
  };

  const copy = async (text: string, ok: string) => {
    const done = await copyText(text);
    toast(done ? ok : 'No se pudo copiar', !done);
  };

  return (
    <Sheet open={!!order} onClose={onClose} label="Detalle de la orden">
      {order && (
        <div className="stack-sm">
          <SheetHeader title={newlySaved ? 'Orden creada' : `Orden #${order.folio}`} onClose={onClose} />
          {/* Con fotos van arriba, para verlas al abrir; sin ellas, abajo solo queda el botón. */}
          {!!order.photo_count && <OrderPhotos orderId={order.id} />}
          <ReceiptCard order={order} settings={settings} showInternal />
          {!order.photo_count && <OrderPhotos orderId={order.id} />}
          {order.created_by_name && (
            <div className="subtext" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
              <Icon.user /> Atendió: <strong style={{ color: 'var(--text-2)' }}>{order.created_by_name}</strong>
            </div>
          )}
          <div className="stack-xs">
            <button type="button" className="btn btn-primary btn-full" onClick={() => onOpenPng(order)}>
              <Icon.image /> <span>Ver nota en imagen</span>
            </button>
            <button type="button" className="btn btn-wa btn-full" disabled={!asset} onClick={share}>
              <Icon.wa /> <span>{asset ? 'Enviar nota por WhatsApp' : 'Preparando nota…'}</span>
            </button>
            {isAdminRole(role) ? (
                <button type="button" className="btn btn-sky btn-sm btn-full" onClick={() => { onClose(); navigate(`/seguimiento/${order.folio}/${order.code}?vista=admin`); }}>
                  <Icon.eye /> <span>Vista del cliente</span>
                </button>
              ) : (
                <button type="button" className="btn btn-sky btn-sm btn-full" onClick={() => copy(`Folio: ${order.folio} | Clave: ${order.code} | ${trackUrl(order)}`, 'Folio y clave copiados')}>
                  <Icon.copy /> <span>Copiar folio y clave</span>
                </button>
              )}
            {onCancel && (
              <button type="button" className="btn btn-ghost btn-sm btn-full" style={{ color: 'var(--danger)' }} onClick={() => onCancel(order)}>
                <Icon.trash /> <span>Cancelar orden</span>
              </button>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}
