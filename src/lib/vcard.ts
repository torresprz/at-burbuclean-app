import { saveCsv } from './csv';
import { isValidPhone, normalizePhone } from './phone';

export interface VCardContact {
  name: string;
  phone: string; // normalizado
}

export interface VCardParseResult {
  contacts: VCardContact[];
  /** Tarjetas sin nombre o sin teléfono válido. */
  skipped: number;
  /** Teléfonos repetidos dentro del archivo (se conserva el primero). */
  duplicates: number;
}

interface Prop { name: string; params: Record<string, string[]>; value: string }

/** Desdobla líneas (RFC 6350 §3.2) y une continuaciones quoted-printable terminadas en "=". */
function unfold(text: string): string[] {
  const raw = text.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  for (const line of raw) {
    const prev = out.length - 1;
    if ((line.startsWith(' ') || line.startsWith('\t')) && prev >= 0) out[prev] += line.slice(1);
    else if (prev >= 0 && out[prev]!.endsWith('=') && /QUOTED-PRINTABLE/i.test(out[prev]!)) out[prev] = out[prev]!.slice(0, -1) + line;
    else out.push(line);
  }
  return out;
}

function parseProp(line: string): Prop | null {
  const colon = line.indexOf(':');
  if (colon < 0) return null;
  const [head = '', ...paramParts] = line.slice(0, colon).split(';');
  const params: Record<string, string[]> = {};
  for (const p of paramParts) {
    const eq = p.indexOf('=');
    const key = (eq < 0 ? 'TYPE' : p.slice(0, eq)).toUpperCase();
    const vals = (eq < 0 ? p : p.slice(eq + 1)).split(',').map((v) => v.trim().toUpperCase());
    (params[key] ??= []).push(...vals);
  }
  // Agrupaciones tipo "item1.TEL" → TEL
  const name = head.includes('.') ? head.slice(head.lastIndexOf('.') + 1) : head;
  return { name: name.toUpperCase(), params, value: line.slice(colon + 1) };
}

function decodeQuotedPrintable(value: string, charset = 'UTF-8'): string {
  const bytes: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const c = value[i]!;
    if (c === '=' && /^[0-9A-F]{2}$/i.test(value.slice(i + 1, i + 3))) {
      bytes.push(parseInt(value.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(c.charCodeAt(0) & 0xff);
    }
  }
  try {
    return new TextDecoder(charset).decode(new Uint8Array(bytes));
  } catch {
    return new TextDecoder().decode(new Uint8Array(bytes));
  }
}

const unescape = (v: string) => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();

function decodeRaw(p: Prop): string {
  return p.params.ENCODING?.includes('QUOTED-PRINTABLE') ? decodeQuotedPrintable(p.value, p.params.CHARSET?.[0]) : p.value;
}

const decodeValue = (p: Prop): string => unescape(decodeRaw(p));

/** N:Apellido;Nombre;Adicional;Prefijo;Sufijo → "Prefijo Nombre Adicional Apellido Sufijo". */
function nameFromN(raw: string): string {
  const [family = '', given = '', additional = '', prefix = '', suffix = ''] = raw.split(/(?<!\\);/);
  return [prefix, given, additional, family, suffix].map(unescape).filter(Boolean).join(' ');
}

/** Prioridad de teléfono: el que dice ser de WhatsApp o celular, luego preferido, luego el primero. */
function phoneScore(p: Prop): number {
  const types = p.params.TYPE ?? [];
  if (p.params.WAID) return 3;
  if (types.includes('CELL')) return 2;
  if (types.includes('PREF') || p.params.PREF) return 1;
  return 0;
}

export function parseVCards(text: string): VCardParseResult {
  const contacts: VCardContact[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  let duplicates = 0;
  let card: Prop[] | null = null;

  for (const line of unfold((text.charCodeAt(0) === 0xfeff ? text.slice(1) : text))) {
    const upper = line.trim().toUpperCase();
    if (upper === 'BEGIN:VCARD') { card = []; continue; }
    if (upper === 'END:VCARD') {
      if (card) {
        const fn = card.find((p) => p.name === 'FN');
        const n = card.find((p) => p.name === 'N');
        const name = ((fn && decodeValue(fn)) || (n && nameFromN(decodeRaw(n))) || '').replace(/\s+/g, ' ').slice(0, 120);
        const tels = card.filter((p) => p.name === 'TEL').sort((a, b) => phoneScore(b) - phoneScore(a));
        const phone = tels.map((t) => normalizePhone(t.params.WAID?.[0] ?? decodeValue(t))).find(isValidPhone) ?? '';
        if (!name || !phone) skipped++;
        else if (seen.has(phone)) duplicates++;
        else { seen.add(phone); contacts.push({ name, phone }); }
      }
      card = null;
      continue;
    }
    if (card) {
      const prop = parseProp(line);
      if (prop) card.push(prop);
    }
  }
  contacts.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return { contacts, skipped, duplicates };
}

const escapeValue = (v: string) => v.replace(/\\/g, '\\\\').replace(/[,;]/g, '\\$&').replace(/\r?\n/g, ' ');

/** Teléfono en formato internacional: México a +52, los demás ya traen lada. */
const intlPhone = (phone: string) => `+${phone.length === 10 ? `52${phone}` : phone}`;

/** Genera un .vcf (vCard 3.0) que Contactos de Android y iPhone importan de una vez. */
export function toVCards(contacts: VCardContact[]): string {
  return contacts
    .map(({ name, phone }) => ['BEGIN:VCARD', 'VERSION:3.0', `FN:${escapeValue(name)}`, `N:;${escapeValue(name)};;;`, `TEL;TYPE=CELL:${intlPhone(phone)}`, 'END:VCARD'].join('\r\n'))
    .join('\r\n') + '\r\n';
}

/** Abre la hoja de compartir con el .vcf (en la computadora lo descarga). Llamar dentro del toque del usuario. */
export function saveContacts(contacts: VCardContact[], filename = 'contacto.vcf'): Promise<void> {
  return saveCsv(filename, toVCards(contacts), 'text/vcard');
}
