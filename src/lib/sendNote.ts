/** 'blocked': el navegador no aceptó el gesto (iOS a veces no cuenta un arrastre como toque). */
export type SendResult = 'shared' | 'cancelled' | 'unsupported' | 'blocked' | 'failed';

/**
 * Abre la hoja de compartir del sistema con solo la imagen de la nota (sin texto):
 * se elige WhatsApp y al cliente, y la imagen ya va adjunta.
 * DEBE llamarse dentro del gesto del usuario (iOS lo exige para compartir).
 */
export function sendNote(opts: { blob: Blob; filename: string }): Promise<SendResult> {
  const file = new File([opts.blob], opts.filename, { type: 'image/png' });
  if (!navigator.share || (navigator.canShare && !navigator.canShare({ files: [file] }))) {
    return Promise.resolve('unsupported');
  }
  return navigator.share({ files: [file] }).then(
    () => 'shared' as const,
    (err: unknown) => {
      const name = err instanceof DOMException ? err.name : '';
      return name === 'AbortError' ? 'cancelled' as const : name === 'NotAllowedError' ? 'blocked' as const : 'failed' as const;
    },
  );
}
