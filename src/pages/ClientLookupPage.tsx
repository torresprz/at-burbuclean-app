import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Shell } from '../app/Shell';

export function ClientLookupPage() {
  const navigate = useNavigate();
  const [folio, setFolio] = useState('');
  const [code, setCode] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const f = folio.replace(/\D/g, '');
    const c = code.trim().toUpperCase();
    if (f && (c.length === 4 || c.length === 6)) navigate(`/seguimiento/${f}/${c}`);
  };

  return (
    <Shell>
      <div className="portal-wrap">
        <div className="card stack-md">
          <div>
            <h2 className="h2">Rastrear mi orden</h2>
            <p className="subtext">Ingresa el folio y la clave de tu orden. Si no tienes la clave, pídela en sucursal.</p>
          </div>
          <form onSubmit={submit} className="stack-sm">
            <div className="field">
              <label className="label" htmlFor="cl-folio">Número de folio</label>
              <input id="cl-folio" type="text" inputMode="numeric" autoComplete="off" className="input mono" placeholder="Ej. 1048" value={folio} onChange={(e) => setFolio(e.target.value.replace(/\D/g, ''))} required />
            </div>
            <div className="field">
              <label className="label" htmlFor="cl-code">Clave de la orden</label>
              <input id="cl-code" type="text" maxLength={6} autoComplete="off" autoCapitalize="characters" className="input mono" style={{ textTransform: 'uppercase' }} placeholder="Ej. B8K4QX" value={code} onChange={(e) => setCode(e.target.value.replace(/[^a-z0-9]/gi, '').toUpperCase())} required minLength={4} />
            </div>
            <button type="submit" className="btn btn-primary btn-full">Ver mi orden</button>
          </form>
        </div>
        <Link to="/privacidad" className="legal-link">Aviso de privacidad</Link>
      </div>
    </Shell>
  );
}
