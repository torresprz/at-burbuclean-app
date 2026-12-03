import { useEffect, useRef, useState } from 'react';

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
    grad.addColorStop(0, '#0c4a6e');
    grad.addColorStop(0.22, '#0284c7');
    grad.addColorStop(0.22, '#f8fafc');
    grad.addColorStop(1, '#ffffff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Burbuclean Lavandería & Planchaduría', 32, 54);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#e0f2fe';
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
    ctx.fillStyle = '#0284c7';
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
    ctx.fillStyle = '#0369a1';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">Nota Digital — Folio #{order.folio}</h3>
          <button type="button" onClick={onClose} className="rounded-lg px-2.5 py-1 text-sm text-slate-500 hover:bg-slate-100">Cerrar</button>
        </div>
        <canvas ref={canvasRef} className="hidden" />
        {dataUrl && <img src={dataUrl} alt="Nota PNG" className="w-full rounded-xl border border-slate-200 shadow-xs" />}
        <div className="flex flex-wrap gap-2 justify-end">
          {dataUrl && <a href={dataUrl} download={'burbuclean-folio-' + order.folio + '.png'} className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700">Descargar PNG</a>}
          {waPhone && <a href={'https://wa.me/' + waPhone + '?text=' + waText} target="_blank" rel="noreferrer" className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">Enviar WhatsApp</a>}
        </div>
      </div>
    </div>
  );
}
