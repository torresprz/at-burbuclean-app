const PARTICLE = /^(de|del|la|las|los)$/i;

/**
 * Nombre de persona con mayúsculas correctas: «maría DE LA luz» → «María de la Luz».
 * Respeta lo que ya trae mayúsculas dentro de la palabra (McAllen, Jr.) y no adivina acentos.
 */
export function tidyName(raw: string): string {
  const text = raw.trim().replace(/\s+/g, ' ');
  // Todo en mayúsculas (más allá de unas iniciales): se pasa a minúsculas antes de acomodarlo.
  const base = text.length > 3 && text === text.toLocaleUpperCase('es-MX') ? text.toLocaleLowerCase('es-MX') : text;
  return base.split(' ').map((w, i) => (
    i > 0 && PARTICLE.test(w) ? w.toLocaleLowerCase('es-MX') : w === 'y' ? w : w.charAt(0).toLocaleUpperCase('es-MX') + w.slice(1)
  )).join(' ');
}
