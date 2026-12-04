// Genera la nota de servicio como imagen PNG (2x) con Canvas nativo.
// Nunca incluye notas internas: solo datos visibles para el cliente.
import { DISCOUNTS, PAYMENT_LABEL, SERVICE_TYPE_LABEL, STATUS_LABEL, orderBalance, type PublicSettings, type ReceiptOrder } from './domain';
import { fmtDateLabel, fmtMoney, fmtPhone } from './format';

export interface PngAsset {
  dataUrl: string;
  blob: Blob;
  filename: string;
}

const F_SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const F_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let cur = words[0]!;
  for (const w of words.slice(1)) {
    const test = `${cur} ${w}`;
    if (ctx.measureText(test).width <= maxW) cur = test;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  lines.push(cur);
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src.startsWith('data:image/')) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawIsotype(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const s = size / 64;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  roundRect(ctx, 8, 6, 48, 52, 11);
  ctx.fillStyle = '#1C92E8';
  ctx.fill();
  ctx.strokeStyle = '#0B4FA8';
  ctx.lineWidth = 3.2;
  ctx.stroke();
  roundRect(ctx, 14, 12, 12, 3.6, 1.8);
  ctx.fillStyle = '#0B4FA8';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(47, 13.8, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(32, 36, 14.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(32, 36, 12, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#1C92E8';
  ctx.beginPath();
  ctx.moveTo(18, 38);
  ctx.bezierCurveTo(25, 42, 30, 34, 37, 36);
  ctx.bezierCurveTo(41, 37, 45, 35, 48, 37);
  ctx.lineTo(48, 52);
  ctx.lineTo(18, 52);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7DD3FC';
  ctx.beginPath();
  ctx.arc(37, 30, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo generar la imagen'))), 'image/png', 1);
  });
}

export async function generateReceiptPng(order: ReceiptOrder, s: PublicSettings): Promise<PngAsset> {
  const W = 420;
  const scale = 2;
  const pad = 16;
  const cx = pad;
  const cw = W - pad * 2;
  const ix = cx + 18;
  const iw = cw - 36;

  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = `600 12px ${F_SANS}`;
  const rows = order.items.map((it) => {
    const nameLines = wrap(measure, it.name, iw - 122);
    const breakLines = it.breakdown ? wrap(measure, it.breakdown, iw - 122) : [];
    return { ...it, nameLines, breakLines, h: Math.max(38, nameLines.length * 15 + breakLines.length * 13 + 14) };
  });
  measure.font = `400 10.5px ${F_SANS}`;
  const noteLines = order.customer_notes ? wrap(measure, `Indicaciones: ${order.customer_notes}`, iw - 20) : [];
  const addrLines = wrap(measure, s.address, iw);
  const policyLines = wrap(measure, s.loyalty_policy, iw);

  const bal = orderBalance(order);
  const showBank = bal > 0 && s.bank_clabe.trim().length > 0;
  const discountLabel = DISCOUNTS[order.discount_key].label || 'Descuento';

  let H = pad + 6 + 62 + 86 + 28;
  H += rows.reduce((a, r) => a + r.h, 0);
  if (noteLines.length) H += 12 + noteLines.length * 14 + 16;
  const sumLines = 1 + (order.discount_amount > 0 ? 1 : 0) + (order.delivery_fee > 0 ? 1 : 0);
  const totalsH = 18 + sumLines * 18 + 42 + (order.payment_status === 'anticipo' ? 20 : 0) + 24;
  H += 14 + totalsH;
  if (showBank) H += 12 + 64;
  H += 18 + addrLines.length * 13.5 + 16 + policyLines.length * 13 + 22 + pad;
  H = Math.ceil(H);

  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  ctx.fillStyle = '#E9EFF6';
  ctx.fillRect(0, 0, W, H);
  roundRect(ctx, cx, pad, cw, H - pad * 2, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.save();
  roundRect(ctx, cx, pad, cw, H - pad * 2, 16);
  ctx.clip();
  const grad = ctx.createLinearGradient(cx, pad, cx + cw, pad);
  grad.addColorStop(0, '#0B4FA8');
  grad.addColorStop(1, '#1C92E8');
  ctx.fillStyle = grad;
  ctx.fillRect(cx, pad, cw, 6);
  ctx.restore();

  // Encabezado
  let y = pad + 20;
  const logo = s.logo_data_url ? await loadImage(s.logo_data_url) : null;
  if (logo) {
    const r = Math.min(44 / logo.width, 40 / logo.height);
    ctx.drawImage(logo, ix, y + (40 - logo.height * r) / 2, logo.width * r, logo.height * r);
  } else {
    drawIsotype(ctx, ix, y, 40);
  }
  const text = (t: string, x: number, yy: number, font: string, color: string, align: CanvasTextAlign = 'left') => {
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.fillText(t, x, yy);
  };
  const line = (yy: number, color = '#E2E8F0', x1 = ix, x2 = ix + iw) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, yy);
    ctx.lineTo(x2, yy);
    ctx.stroke();
  };

  text(s.short_name || 'Burbuclean', ix + 48, y + 17, `800 16px ${F_SANS}`, '#0B4FA8');
  text('LAVANDERÍA & PLANCHADURÍA', ix + 48, y + 30, `700 8.5px ${F_SANS}`, '#475569');
  text('NOTA DE SERVICIO', ix + iw, y + 9, `700 8.5px ${F_SANS}`, '#64748B', 'right');
  text(`#${order.folio}`, ix + iw, y + 26, `800 16px ${F_MONO}`, '#0B4FA8', 'right');
  text(`Clave: ${order.code}`, ix + iw, y + 39, `700 10px ${F_MONO}`, '#475569', 'right');

  y += 50;
  line(y);

  y += 16;
  text('CLIENTE', ix, y, `700 8.5px ${F_SANS}`, '#64748B');
  text(order.customer_name, ix, y + 15, `700 13px ${F_SANS}`, '#0F172A');
  text('ESTATUS ACTUAL', ix + iw, y, `700 8.5px ${F_SANS}`, '#64748B', 'right');
  text(STATUS_LABEL[order.status].toUpperCase(), ix + iw, y + 15, `800 12px ${F_SANS}`, '#0B4FA8', 'right');

  y += 38;
  text('MODALIDAD', ix, y, `700 8.5px ${F_SANS}`, '#64748B');
  text(SERVICE_TYPE_LABEL[order.service_type], ix, y + 15, `600 11.5px ${F_SANS}`, '#0F172A');
  text('ENTREGA ESTIMADA', ix + iw, y, `700 8.5px ${F_SANS}`, '#64748B', 'right');
  text(fmtDateLabel(order.delivery_date, order.delivery_time), ix + iw, y + 15, `700 11.5px ${F_SANS}`, '#0B4FA8', 'right');

  y += 26;
  line(y);

  y += 16;
  text('CONCEPTO', ix, y, `700 9px ${F_SANS}`, '#64748B');
  text('CANT.', ix + iw - 86, y, `700 9px ${F_SANS}`, '#64748B', 'center');
  text('IMPORTE', ix + iw, y, `700 9px ${F_SANS}`, '#64748B', 'right');
  y += 8;
  line(y);

  rows.forEach((r, idx) => {
    const top = y + 14;
    r.nameLines.forEach((ln, i) => text(ln, ix, top + i * 15, `600 12px ${F_SANS}`, '#0F172A'));
    r.breakLines.forEach((ln, i) => text(ln, ix, top + r.nameLines.length * 15 + i * 13, `400 9.5px ${F_SANS}`, '#64748B'));
    text(`${r.qty} ${r.unit}`, ix + iw - 86, top, `600 11px ${F_MONO}`, '#475569', 'center');
    text(fmtMoney(r.subtotal), ix + iw, top, `700 12px ${F_MONO}`, '#0F172A', 'right');
    y += r.h;
    if (idx < rows.length - 1) line(y, '#F1F5F9');
  });

  if (noteLines.length) {
    y += 10;
    const nh = noteLines.length * 14 + 14;
    roundRect(ctx, ix, y, iw, nh, 9);
    ctx.fillStyle = '#F4F7FB';
    ctx.fill();
    noteLines.forEach((ln, i) => text(ln, ix + 10, y + 16 + i * 14, `500 10.5px ${F_SANS}`, '#475569'));
    y += nh;
  }

  y += 14;
  roundRect(ctx, ix, y, iw, totalsH, 12);
  ctx.fillStyle = '#F4F7FB';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  let ty = y + 19;
  text('Subtotal', ix + 12, ty, `500 11px ${F_SANS}`, '#475569');
  text(fmtMoney(order.subtotal), ix + iw - 12, ty, `600 11px ${F_MONO}`, '#475569', 'right');
  if (order.discount_amount > 0) {
    ty += 18;
    text(discountLabel, ix + 12, ty, `600 11px ${F_SANS}`, '#0B4FA8');
    text('-' + fmtMoney(order.discount_amount), ix + iw - 12, ty, `700 11px ${F_MONO}`, '#0B4FA8', 'right');
  }
  if (order.delivery_fee > 0) {
    ty += 18;
    text('Envío / Recolección', ix + 12, ty, `500 11px ${F_SANS}`, '#475569');
    text(fmtMoney(order.delivery_fee), ix + iw - 12, ty, `600 11px ${F_MONO}`, '#475569', 'right');
  }
  ty += 10;
  line(ty, '#CBD5E1', ix + 12, ix + iw - 12);
  ty += 22;
  text('TOTAL', ix + 12, ty, `800 13px ${F_SANS}`, '#0F172A');
  text(fmtMoney(order.total), ix + iw - 12, ty, `800 19px ${F_MONO}`, '#0B4FA8', 'right');
  if (order.payment_status === 'anticipo') {
    ty += 18;
    text(`Anticipo: ${fmtMoney(order.advance_paid)}`, ix + 12, ty, `600 10.5px ${F_SANS}`, '#475569');
    text(`Saldo: ${fmtMoney(bal)}`, ix + iw - 12, ty, `700 11px ${F_MONO}`, '#D97706', 'right');
  }
  ty += 18;
  text(`PAGO: ${PAYMENT_LABEL[order.payment_status].toUpperCase()}`, ix + 12, ty, `700 10px ${F_SANS}`,
    order.payment_status === 'pagado' ? '#059669' : '#B45309');
  if (s.whatsapp) text(`WA ${fmtPhone(s.whatsapp)}`, ix + iw - 12, ty, `700 10px ${F_MONO}`, '#0B4FA8', 'right');
  y += totalsH;

  if (showBank) {
    y += 12;
    roundRect(ctx, ix, y, iw, 64, 10);
    ctx.fillStyle = '#EAF5FF';
    ctx.fill();
    ctx.strokeStyle = '#C4E2FC';
    ctx.stroke();
    text('TRANSFERENCIA BANCARIA', ix + 12, y + 16, `700 9px ${F_SANS}`, '#0B4FA8');
    text([s.bank_name, s.bank_holder].filter(Boolean).join(' · ') || s.short_name, ix + 12, y + 32, `600 10.5px ${F_SANS}`, '#0F172A');
    text(`CLABE: ${s.bank_clabe}`, ix + 12, y + 50, `700 12px ${F_MONO}`, '#0B4FA8');
    y += 64;
  }

  y += 16;
  line(y);
  y += 14;
  addrLines.forEach((ln, i) => text(ln, ix + iw / 2, y + i * 13.5, `600 9.5px ${F_SANS}`, '#475569', 'center'));
  y += addrLines.length * 13.5 + 3;
  text(s.hours, ix + iw / 2, y, `500 9.5px ${F_SANS}`, '#64748B', 'center');
  y += 15;
  policyLines.forEach((ln, i) => text(ln, ix + iw / 2, y + i * 12.5, `600 9px ${F_SANS}`, '#0B4FA8', 'center'));

  const blob = await toBlob(canvas);
  return { dataUrl: canvas.toDataURL('image/png'), blob, filename: `Burbuclean-Folio-${order.folio}.png` };
}
