import { useEffect, useState } from 'react';
import type { PublicSettings, ReceiptOrder } from '../lib/domain';
import { generateReceiptPng, type PngAsset } from '../lib/receiptPng';
import { Icon } from './icons';
import { Sheet, SheetHeader } from './Sheet';
import { useToast } from './Toast';

interface Props {
  order: ReceiptOrder | null;
  settings: PublicSettings;
  onClose: () => void;
}

export function PngSheet({ order, settings, onClose }: Props) {
  const toast = useToast();
  const [asset, setAsset] = useState<PngAsset | null>(null);

  useEffect(() => {
    if (!order) return;
    let cancelled = false;
    generateReceiptPng(order, settings)
      .then((a) => !cancelled && setAsset(a))
      .catch(() => toast('No se pudo generar la nota PNG', true));
    return () => {
      cancelled = true;
      setAsset(null);
    };
  }, [order, settings, toast]);

  const download = () => {
    if (!asset) return;
    const url = URL.createObjectURL(asset.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = asset.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('Descarga iniciada');
  };

  const share = async () => {
    if (!asset || !order) return;
    const file = new File([asset.blob], asset.filename, { type: 'image/png' });
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({ files: [file], title: `Nota #${order.folio} — ${settings.short_name}` });
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
    }
    toast('Tu navegador no permite compartir archivos. Mantén presionada la imagen para guardarla.', true);
  };

  const copy = async () => {
    if (!asset) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': asset.blob })]);
      toast('Imagen copiada. Ya puedes pegarla en WhatsApp.');
    } catch {
      toast('No se pudo copiar. Mantén presionada la imagen y elige "Copiar".', true);
    }
  };

  return (
    <Sheet open={!!order} onClose={onClose} label="Nota en imagen PNG">
      {order && (
        <div className="stack-sm">
          <SheetHeader title="Nota lista en imagen PNG" subtitle={`#${order.folio} · ${order.customer_name}`} onClose={onClose} />
          <div className="png-hint">
            <span style={{ display: 'flex', marginTop: 1, flexShrink: 0 }}><Icon.info /></span>
            <span>En celular: mantén presionada la imagen para <strong>Guardar en Fotos</strong> o <strong>Copiar</strong> y pegarla en WhatsApp.</span>
          </div>
          <div className="png-frame">
            {asset ? <img className="png-img" src={asset.dataUrl} alt={`Nota #${order.folio}`} /> : <div className="skeleton" style={{ width: '100%', height: 420 }} />}
          </div>
          <div className="stack-xs">
            <button type="button" className="btn btn-primary btn-full" disabled={!asset} onClick={download}><Icon.download /> <span>Descargar PNG</span></button>
            <button type="button" className="btn btn-wa btn-full" disabled={!asset} onClick={share}><Icon.share /> <span>Compartir / WhatsApp</span></button>
            <button type="button" className="btn btn-sky btn-full" disabled={!asset} onClick={copy}><Icon.copy /> <span>Copiar imagen</span></button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
