export type CsvColumn<T> = [header: string, value: (row: T) => string | number | null | undefined];

const cell = (v: string | number | null | undefined): string => {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

/** CSV con BOM para que Excel respete los acentos. */
export function toCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const lines = [columns.map(([h]) => cell(h)).join(','), ...rows.map((r) => columns.map(([, f]) => cell(f(r))).join(','))];
  return '\uFEFF' + lines.join('\r\n');
}

/**
 * En el celular abre la hoja de compartir (guardar en Archivos, mandar por correo o WhatsApp);
 * en la computadora descarga el archivo. DEBE llamarse dentro del gesto del usuario.
 */
export async function saveCsv(filename: string, csv: string, type = 'text/csv'): Promise<void> {
  const file = new File([csv], filename, { type });
  const touch = window.matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.share && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
