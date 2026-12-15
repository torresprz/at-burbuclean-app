import { useEffect, useState } from 'react';
import type { Order, PublicSettings } from '../lib/domain';
import { fmtMoney, fmtPhone } from '../lib/format';
import { generateReceiptPng, type PngAsset } from '../lib/receiptPng';
import { sendNote } from '../lib/sendNote';
import { saveContacts, type VCardContact } from '../lib/vcard';
import { Icon } from './icons';
import { Sheet } from './Sheet';
import { SlideToConfirm } from './SlideToConfirm';
import { useToast } from './Toast';

interface Props {
  order: Order | null;
  settings: PublicSettings;
  /** Cliente nuevo: se ofrece guardarlo en Contactos para encontrarlo en WhatsApp. */
  newContact?: VCardContact | null;
  onClose: () => void;
}

/** Paso 2 de la orden: revisar la nota y deslizar para enviarla al cliente. */
export function SendOrderSheet({ order, settings, newContact, onClose }: Props) {
  const toast = useToast();
  const [asset, setAsset] = useState<PngAsset | null>(null);
  const [sent, setSent] = useState(false);
  // iOS puede rechazar el deslizamiento como gesto: entonces se pide un toque.
  const [needTap, setNeedTap] = useState(false);
  const [contactSaved, setContactSaved] = useState(false);
  const phone = order?.customer_phone ?? '';

  useEffect(() => {
    if (!order) return;
    let cancelled = false;
    generateReceiptPng(order, settings)
      .then((a) => !cancelled && setAsset(a))
      .catch(() => toast('No se pudo generar la imagen de la nota', true));
    return () => { cancelled = true; setAsset(null); setSent(false); setNeedTap(false); setContactSaved(false); };
  }, [order, settings, toast]);

  const send = () => {
    if (!asset) return;
    void sendNote({ blob: asset.blob, filename: asset.filename }).then((r) => {
      if (r === 'shared') { setSent(true); setNeedTap(false); }
      else if (r === 'blocked') setNeedTap(true);
      else if (r === 'unsupported') { download(); toast('Este navegador no puede compartir imágenes: se descargó la nota.'); }
      else if (r === 'failed') toast('No se pudo compartir la nota; usa «Descargar».', true);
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

          {newContact && (
            <button type="button" className={'btn btn-sm btn-full ' + (contactSaved ? 'btn-ghost' : 'btn-outline')}
              onClick={() => { setContactSaved(true); void saveContacts([newContact], `${newContact.name}.vcf`); }}>
              {contactSaved ? <><Icon.check /> <span>Guardar en contactos otra vez</span></> : <><Icon.userPlus /> <span>Cliente nuevo: guardar en contactos</span></>}
            </button>
          )}

          {needTap ? (
            <button type="button" className="btn btn-wa btn-full" onClick={send}><Icon.wa /> <span>Abrir WhatsApp</span></button>
          ) : (
            <SlideToConfirm
              label="Desliza para enviar la nota"
              busyLabel="Abriendo…"
              disabled={!asset}
              onConfirm={send}
            />
          )}
          <p className="field-help" style={{ textAlign: 'center' }}>
            Elige WhatsApp y al cliente: la imagen ya va adjunta.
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
