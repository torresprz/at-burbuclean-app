import { useEffect } from 'react';
import { useNavigate } from 'react-router';

/** Acepta ligas con el formato del prototipo (#track=FOLIO-CLAVE). */
export function LegacyTrackRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    const m = window.location.hash.match(/^#track=(\d+)-([A-Z0-9]{4})$/i);
    if (m) navigate(`/seguimiento/${m[1]}/${m[2]!.toUpperCase()}`, { replace: true });
  }, [navigate]);
  return null;
}
