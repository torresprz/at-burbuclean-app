// Genera la nota de servicio como imagen PNG (2x) con Canvas nativo.
// Nunca incluye notas internas: solo datos visibles para el cliente.
import { SERVICE_TYPE_LABEL, orderBalance, receiptLines, receiptTerms, type PublicSettings, type ReceiptOrder } from './domain';
import { fmtDelivery, fmtItemDetail, fmtLongDay, fmtMoney, fmtPhone } from './format';
import { HEADER_H, HEADER_W, receiptHeader } from './receiptHeader';
import { isChristmas } from './season';

export interface PngAsset {
  dataUrl: string;
  blob: Blob;
  filename: string;
}

const F_SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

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

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo generar la imagen'))), 'image/png', 1);
  });
}

const INK = '#0F172A';
const GRAY = '#475569';
const MUTED = '#64748B';
const BLUE = '#0B4FA8';
const TONE = { ok: '#047857', warn: '#B45309' };

export async function generateReceiptPng(order: ReceiptOrder, s: PublicSettings): Promise<PngAsset> {
  const W = 420;
  const scale = 2;
  const pad = 16;
  const ix = pad + 20;
  const iw = HEADER_W - 40;
  const right = ix + iw;
  const xmas = isChristmas();
  const logo = await loadImage(s.logo_data_url);
  const header = await loadImage(receiptHeader(xmas, !logo));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;

  const text = (t: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left', maxW = iw) => {
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.font = `${font} ${F_SANS}`;
    ctx.fillText(t, x, y, maxW);
  };
  /** Párrafo con saltos de línea; regresa la altura usada. */
  const para = (t: string, x: number, y: number, font: string, color: string, lh: number, maxW: number, align: CanvasTextAlign = 'left') => {
    ctx.font = `${font} ${F_SANS}`;
    const lines = wrap(ctx, t, maxW);
    lines.forEach((ln, i) => text(ln, x, y + i * lh, font, color, align, maxW));
    return lines.length * lh;
  };
  const line = (y: number) => {
    ctx.fillStyle = '#E8EEF5';
    ctx.fillRect(ix, y, iw, 1);
  };
  const box = (y: number, h: number, fill: string, stroke?: string) => {
    roundRect(ctx, ix, y, iw, h, 12);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  };

  /** Dibuja el contenido y regresa dónde termina. Se llama dos veces: para medir y para pintar. */
  const paint = (): number => {
    let y = pad;
    if (header) ctx.drawImage(header, pad, y, HEADER_W, HEADER_H);
    if (logo) {
      roundRect(ctx, ix - 6, y + 32, 60, 56, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      const r = Math.min(50 / logo.width, 46 / logo.height);
      ctx.drawImage(logo, ix + 24 - (logo.width * r) / 2, y + 60 - (logo.height * r) / 2, logo.width * r, logo.height * r);
    }
    text(s.short_name || 'BurbuClean', pad + 92, y + 61, '800 21px', '#FFFFFF', 'left', 170);
    text('Lavandería & Planchaduría', pad + 92, y + 78, '600 11px', '#D6E8FB');
    text('Orden', right, y + 46, '600 11px', '#D6E8FB', 'right');
    text(`#${order.folio}`, right, y + 69, '800 22px', '#FFFFFF', 'right', 100);
    y += HEADER_H + 18;

    text('Cliente', ix, y, '600 11px', MUTED);
    const received = order.created_at ? fmtLongDay(new Date(order.created_at)) : '';
    if (received) {
      text('Recibida', right, y, '600 11px', MUTED, 'right');
      text(received, right, y + 18, '600 13.5px', INK, 'right');
    }
    y += 18 + para(order.customer_name, ix, y + 18, '700 15px', INK, 19, received ? iw - 200 : iw);

    const delivery = fmtDelivery(order.delivery_date, order.delivery_time);
    box(y, 78, '#EAF5FF');
    text('Entrega estimada', ix + 14, y + 21, '600 11px', MUTED);
    text(delivery.day, ix + 14, y + 43, '700 18px', BLUE, 'left', iw - 28);
    text([delivery.time, SERVICE_TYPE_LABEL[order.service_type]].filter(Boolean).join(' · '), ix + 14, y + 63, '400 13px', GRAY);
    y += 78 + 10;

    for (const it of order.items) {
      text(fmtMoney(it.subtotal), right, y + 17, '700 14px', INK, 'right');
      y += 17 + para(it.name, ix, y + 17, '600 14px', INK, 18, iw - 95);
      y += para(fmtItemDetail(it), ix, y, '400 12px', MUTED, 16, iw - 95) - 5;
      line(y);
      y += 1 + 5;
    }

    if (order.customer_notes) {
      ctx.font = `400 12.5px ${F_SANS}`;
      const h = wrap(ctx, `Instrucciones: ${order.customer_notes}`, iw - 28).length * 17 + 17;
      box(y + 5, h, '#F4F7FB');
      para(`Instrucciones: ${order.customer_notes}`, ix + 14, y + 26, '400 12.5px', GRAY, 17, iw - 28);
      y += h + 8;
    }

    const { before, after } = receiptLines(order);
    y += 18;
    for (const l of before) {
      const color = l.tone ? TONE[l.tone] : GRAY;
      text(l.label, ix, y, '400 13px', color);
      text(fmtMoney(l.amount), right, y, '400 13px', color, 'right');
      y += 21;
    }
    y += 14;
    text('Total', ix, y, '800 17px', INK);
    text(fmtMoney(order.total), right, y, '800 25px', BLUE, 'right');
    y += 26;
    for (const l of after) {
      const color = l.tone ? TONE[l.tone] : GRAY;
      const font = l.tone ? '700 14px' : '400 13px';
      text(l.label, ix, y, font, color);
      text(fmtMoney(l.amount), right, y, font, color, 'right');
      y += 21;
    }

    if (orderBalance(order) > 0 && s.bank_clabe.trim()) {
      box(y, 70, '#FFFFFF', '#C4E2FC');
      text('Para transferir', ix + 14, y + 20, '600 11px', MUTED);
      text([s.bank_name, s.bank_holder].filter(Boolean).join(' · ') || s.short_name, ix + 14, y + 38, '600 13px', INK, 'left', iw - 28);
      text(`CLABE ${s.bank_clabe}`, ix + 14, y + 57, '700 14px', BLUE, 'left', iw - 28);
      y += 70 + 8;
    }

    y -= 4;
    line(y);
    for (const t of receiptTerms(order.service_type)) {
      text(t.title, ix, y + 21, '700 11.5px', INK);
      y += 37;
      y += para(t.text, ix, y, '400 11.5px', GRAY, 16, iw) - 12;
    }
    y += 7;
    line(y);

    const mid = W / 2;
    y += 26;
    text(xmas ? '¡Felices fiestas! Gracias por tu preferencia.' : 'Gracias por tu preferencia.', mid, y, '700 14px', xmas ? '#C81E1E' : BLUE, 'center');
    y += 20;
    y += para(s.address, mid, y, '400 11.5px', MUTED, 16, iw, 'center');
    y += para([s.hours, s.whatsapp && `WhatsApp ${fmtPhone(s.whatsapp)}`].filter(Boolean).join(' · '), mid, y, '400 11.5px', MUTED, 16, iw, 'center');
    text('Este documento no es un comprobante fiscal.', mid, y + 4, '400 10.5px', MUTED, 'center');
    return y + 4 + 18;
  };

  const bottom = Math.ceil(paint());
  const H = bottom + pad;
  canvas.width = W * scale; // cambiar el tamaño borra lo pintado al medir
  canvas.height = H * scale;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#E9EFF6';
  ctx.fillRect(0, 0, W, H);
  roundRect(ctx, pad, pad, HEADER_W, bottom - pad, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();
  paint();

  const blob = await toBlob(canvas);
  return { dataUrl: canvas.toDataURL('image/png'), blob, filename: `BurbuClean-Orden-${order.folio}.png` };
}
