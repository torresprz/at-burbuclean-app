import { waUrl } from './whatsapp';

const isMobile = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

export type SendResult = 'chat' | 'shared' | 'failed';

/**
 * Envía la nota al cliente por WhatsApp. DEBE llamarse dentro del gesto del usuario:
 * iOS solo permite portapapeles y apertura de apps durante la interacción.
 *
 * Con teléfono: copia la imagen y abre el chat del cliente con el mensaje escrito
 * (WhatsApp no acepta adjuntos por enlace; el usuario solo pega la imagen).
 * Sin teléfono: abre la hoja de compartir del sistema con la imagen.
 */
export function sendNote(opts: { blob: Blob; filename: string; phone: string; text: string }): Promise<SendResult> {
  const { blob, filename, phone, text } = opts;
  const digits = phone.replace(/\D/g, '');

  if (!digits) {
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
      return navigator.share({ files: [file], text }).then(() => 'shared' as const, () => 'failed' as const);
    }
    return Promise.resolve('failed');
  }

  // Inicia la copia (sin esperar) y abre el chat en el mismo gesto.
  const copied = typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write
    ? navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(() => true, () => false)
    : Promise.resolve(false);

  if (isMobile()) {
    const full = digits.length === 10 ? '52' + digits : digits;
    // El esquema nativo abre la app directo sin sacar a la PWA de su pantalla.
    window.location.href = `whatsapp://send?phone=${full}&text=${encodeURIComponent(text)}`;
  } else {
    window.open(waUrl(digits, text), '_blank', 'noopener');
  }
  return copied.then((ok) => (ok ? 'chat' : 'failed'));
}
