import { describe, expect, it } from 'vitest';
import { unlockKind } from './lastUser';
import { firstName, greeting } from './format';

describe('pantalla de entrada', () => {
  it('ícono según el dispositivo', () => {
    expect(unlockKind('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', true)).toBe('faceId');
    expect(unlockKind('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', true)).toBe('faceId'); // iPad con escritorio
    expect(unlockKind('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', false)).toBe('fingerprint');
    expect(unlockKind('Mozilla/5.0 (Linux; Android 15; Pixel 9)', true)).toBe('fingerprint');
    expect(unlockKind('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', false)).toBe('key');
  });

  it('saludo por hora y primer nombre', () => {
    expect(greeting(new Date(2026, 11, 8, 9))).toBe('Buenos días');
    expect(greeting(new Date(2026, 11, 8, 15))).toBe('Buenas tardes');
    expect(greeting(new Date(2026, 11, 8, 21))).toBe('Buenas noches');
    expect(firstName('  Abraham Torres ')).toBe('Abraham');
  });
});
