import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Shell } from '../app/Shell';
import { Icon } from '../components/icons';

export function ClientLookupPage() {
  const navigate = useNavigate();
  const [folio, setFolio] = useState('');
  const [code, setCode] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const f = folio.replace(/\D/g, '');
    const c = code.trim().toUpperCase();
    if (f && c.length === 4) navigate(`/seguimiento/${f}/${c}`);
  };

  return (
    <Shell>
      <div className="portal-wrap">
        <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={() => navigate('/')}>
          <Icon.back /> <span>Volver</span>
        </button>
        <div className="card stack-md">
          <div>
            <h2 className="h2">Rastrear mi pedido</h2>
            <p className="subtext">Ingresa el folio y la clave de 4 caracteres de tu nota.</p>
          </div>
          <form onSubmit={submit} className="stack-sm">
            <div className="field">
              <label className="label" htmlFor="cl-folio">Número de Folio</label>
              <input id="cl-folio" type="text" inputMode="numeric" autoComplete="off" className="input mono" placeholder="Ej. 1048" value={folio} onChange={(e) => setFolio(e.target.value.replace(/\D/g, ''))} required />
            </div>
            <div className="field">
              <label className="label" htmlFor="cl-code">Clave de 4 caracteres</label>
              <input id="cl-code" type="text" maxLength={4} autoComplete="off" autoCapitalize="characters" className="input mono" style={{ textTransform: 'uppercase' }} placeholder="Ej. B8K4" value={code} onChange={(e) => setCode(e.target.value.replace(/[^a-z0-9]/gi, '').toUpperCase())} required minLength={4} />
            </div>
            <button type="submit" className="btn btn-primary btn-full">Ver mi pedido</button>
          </form>
        </div>
      </div>
    </Shell>
  );
}
