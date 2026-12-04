import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons';

const STATUS_LABELS = { recibido: 'Recibido', en_proceso: 'En proceso', listo: 'Listo', entregado: 'Entregado', cancelado: 'Cancelado' };

export default function PngNoteModal({ order, onClose }) {
  const canvasRef = useRef(null);
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    if (!order || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const w = 600;
    const h = 820;
    canvas.width = w;
    canvas.height = h;

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0B4FA8');
    grad.addColorStop(0.22, '#1C92E8');
    grad.addColorStop(0.22, '#F4F7FB');
    grad.addColorStop(1, '#ffffff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Burbuclean Lavandería & Planchaduría', 32, 54);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#EAF5FF';
    ctx.fillText('C. Belisario Domínguez 88-MZ 019, San Francisco Coacalco', 32, 80);
    ctx.fillText('WhatsApp: 55 9835 1729 · Folio #' + order.folio + ' · Código: ' + order.tracking_code, 32, 102);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(28, 198, w - 56, 585, 20);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Cliente: ' + (order.customer_name || ''), 48, 236);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText('Teléfono: ' + (order.customer_phone || '') + ' · Estado: ' + (STATUS_LABELS[order.status] || order.status), 48, 262);

    let y = 306;
    ctx.fillStyle = '#1C92E8';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('DETALLE DEL SERVICIO', 48, y);
    y += 26;

    const items = Array.isArray(order.items) ? order.items : [];
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#1e293b';
    items.forEach((it) => {
      ctx.fillText('• ' + it.concept, 48, y);
      ctx.fillText('$' + Number(it.amount || 0).toFixed(2), w - 140, y);
      y += 28;
    });

    y += 12;
    const total = Number(order.total || 0);
    const advance = Number(order.advance_paid || 0);
    const balance = Math.max(0, total - advance);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('Subtotal: $' + Number(order.subtotal || total).toFixed(2), 48, y);
    y += 26;
    if (Number(order.discount || 0) > 0) {
      ctx.fillStyle = '#059669';
      ctx.fillText('Descuento: -$' + Number(order.discount).toFixed(2), 48, y);
      y += 26;
    }
    ctx.fillStyle = '#0B4FA8';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('TOTAL: $' + total.toFixed(2) + ' MXN', 48, y);
    y += 30;
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText('Anticipo/Pagado: $' + advance.toFixed(2) + ' · Saldo: $' + balance.toFixed(2), 48, y);

    setDataUrl(canvas.toDataURL('image/png'));
  }, [order]);
  if (!order) return null;

  const cleanPhone = String(order.customer_phone || '').replace(/\D/g, '');
  const waPhone = cleanPhone.length === 10 ? '52' + cleanPhone : cleanPhone;
  const waText = encodeURIComponent('Hola ' + order.customer_name + ', te compartimos tu nota de Burbuclean (Folio #' + order.folio + ', Código de rastreo: ' + order.tracking_code + '). Total: $' + Number(order.total || 0).toFixed(2) + ' MXN.');

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-sheet stack-sm">
        <div className="sheet-handle" />
        <div className="row-between">
          <h2 className="h2">Nota Digital — Folio #{order.folio}</h2>
          <button type="button" className="btn btn-outline btn-xs" onClick={onClose}>Cerrar</button>
        </div>
        <div className="png-hint"><Icon.info /><span>Mantén presionada la imagen para guardarla en tu galería, o usa los botones de abajo.</span></div>
        <canvas ref={canvasRef} className="hidden" />
        {dataUrl && <div className="png-frame"><img src={dataUrl} alt="Nota PNG" className="png-img" /></div>}
        <div className="stack-xs">
          {dataUrl && <a href={dataUrl} download={'burbuclean-folio-' + order.folio + '.png'} className="btn btn-primary btn-full"><Icon.download /> <span>Descargar PNG</span></a>}
          {waPhone && <a href={'https://wa.me/' + waPhone + '?text=' + waText} target="_blank" rel="noreferrer" className="btn btn-wa btn-full"><Icon.wa /> <span>Enviar por WhatsApp</span></a>}
        </div>
      </div>
    </div>
  );
}
