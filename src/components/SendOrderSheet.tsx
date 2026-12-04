import { useEffect, useState } from 'react';
import type { Order, PublicSettings } from '../lib/domain';
import { fmtMoney, fmtPhone } from '../lib/format';
import { generateReceiptPng, type PngAsset } from '../lib/receiptPng';
import { sendNote } from '../lib/sendNote';
import { buildWaText } from '../lib/whatsapp';
import { Icon } from './icons';
import { Sheet } from './Sheet';
import { SlideToConfirm } from './SlideToConfirm';
import { useToast } from './Toast';

interface Props {
  order: Order | null;
  settings: PublicSettings;
  onClose: () => void;
}

/** Paso 2 del pedido: revisar la nota y deslizar para enviarla al cliente. */
export function SendOrderSheet({ order, settings, onClose }: Props) {
  const toast = useToast();
  const [asset, setAsset] = useState<PngAsset | null>(null);
  const [sent, setSent] = useState(false);
  const phone = order?.customer_phone ?? '';

  useEffect(() => {
    if (!order) return;
    let cancelled = false;
    generateReceiptPng(order, settings)
      .then((a) => !cancelled && setAsset(a))
      .catch(() => toast('No se pudo generar la imagen de la nota', true));
    return () => { cancelled = true; setAsset(null); setSent(false); };
  }, [order, settings, toast]);

  const send = () => {
    if (!asset || !order) return;
    void sendNote({ blob: asset.blob, filename: asset.filename, phone, text: buildWaText(order, settings) }).then((r) => {
      setSent(true);
      if (r === 'chat') toast('Imagen copiada: en el chat mantén presionado y elige «Pegar»');
      else if (r === 'failed') toast(phone ? 'Se abrió el chat. Si la imagen no se pegó, descárgala abajo.' : 'No se pudo compartir; descarga la imagen.', true);
    });
  };

  const download = () => {
    if (!asset) return;
    const url = URL.createObjectURL(asset.blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: asset.filename });
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <Sheet open={!!order} onClose={onClose} label="Enviar nota">
      {order && (
        <div className="stack-sm">
          <div className="send-head">
            <span className="send-badge" aria-hidden="true"><Icon.check /></span>
            <div style={{ minWidth: 0 }}>
              <h2 className="h2">Orden #{order.folio} creada</h2>
              <p className="page-hint">{order.customer_name}{phone ? ` · ${fmtPhone(phone)}` : ''} · {fmtMoney(order.total)}</p>
            </div>
          </div>

          <div className="png-frame send-preview">
            {asset ? <img className="png-img" src={asset.dataUrl} alt={`Nota de la orden #${order.folio}`} /> : <div className="skeleton" style={{ width: '100%', height: 360 }} />}
          </div>

          <SlideToConfirm
            label={phone ? 'Desliza para enviar por WhatsApp' : 'Desliza para compartir la nota'}
            busyLabel="Abriendo WhatsApp…"
            disabled={!asset}
            onConfirm={send}
          />
          <p className="field-help" style={{ textAlign: 'center' }}>
            {phone ? 'Se abrirá el chat del cliente con la imagen lista para pegar.' : 'El cliente no tiene teléfono: elige cómo compartirla.'}
          </p>

          <div className="grid-2">
            <button type="button" className="btn btn-ghost btn-sm" disabled={!asset} onClick={download}><Icon.download /> <span>Descargar</span></button>
            <button type="button" className={'btn btn-sm ' + (sent ? 'btn-primary' : 'btn-outline')} onClick={onClose}>{sent ? 'Terminar' : 'Enviar después'}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
