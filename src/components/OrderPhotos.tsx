import { useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { MAX_PHOTOS, shrinkPhoto, useAddPhotos, useDeletePhoto, useOrderPhotos } from '../data/photos';
import { isAdminRole } from '../lib/domain';
import { fmtTimestamp } from '../lib/format';
import { errorMessage } from '../lib/supabase';
import { Icon } from './icons';
import { useToast } from './Toast';

/** Botón que abre la cámara o la galería y entrega las fotos ya reducidas. `room`: cuántas caben. */
export function PhotoButton({ room, busy, onPhotos }: { room: number; busy?: boolean; onPhotos: (photos: Blob[]) => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);

  const pick = async (files: File[]) => {
    if (!files.length) return;
    if (files.length > room) toast(`Solo caben ${MAX_PHOTOS} fotos por orden`, true);
    if (room <= 0) return;
    setReading(true);
    try {
      onPhotos(await Promise.all(files.slice(0, room).map(shrinkPhoto)));
    } catch (err) {
      toast(errorMessage(err), true);
    } finally {
      setReading(false);
    }
  };

  return (
    <>
      <input ref={input} type="file" accept="image/*" multiple hidden aria-label="Elegir fotos"
        onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void pick(files); }} />
      <button type="button" className="btn btn-outline btn-sm" disabled={busy || reading || room <= 0} onClick={() => input.current?.click()}>
        <Icon.camera /> <span>{busy ? 'Guardando…' : reading ? 'Preparando…' : 'Agregar foto'}</span>
      </button>
    </>
  );
}

/** Fotos de una orden guardada, en Ver detalle. Al tocar una se ve en grande. */
export function OrderPhotos({ orderId }: { orderId: string }) {
  const toast = useToast();
  const { role } = useAuth();
  const { data: photos = [], isLoading, error } = useOrderPhotos(orderId);
  const add = useAddPhotos();
  const del = useDeletePhoto();
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const open = photos.find((p) => p.id === openId);

  const remove = () => open && del.mutate({ id: open.id, path: open.path }, {
    onSuccess: () => { toast('Foto eliminada'); setOpenId(null); },
    onError: (err) => toast(errorMessage(err), true),
    onSettled: () => setConfirm(false),
  });

  return (
    <section className="stack-xs" aria-label="Fotos de la orden">
      <div className="row-between">
        <span className="label">Fotos{photos.length ? ` · ${photos.length}` : ''}</span>
        <PhotoButton room={isLoading || error ? 0 : MAX_PHOTOS - photos.length} busy={add.isPending}
          onPhotos={(list) => add.mutate({ orderId, photos: list }, {
            onSuccess: () => toast(list.length === 1 ? 'Foto guardada' : `${list.length} fotos guardadas`),
            onError: (err) => toast(errorMessage(err), true),
          })} />
      </div>
      {isLoading && <div className="skeleton" style={{ height: 72 }} />}
      {error && <p className="field-help" style={{ margin: 0 }}>{errorMessage(error, 'No se pudieron cargar las fotos.')}</p>}
      {!isLoading && !error && !photos.length && <p className="field-help" style={{ margin: 0 }}>Manchas, daños o detalles por recordar. Solo las ve el personal.</p>}
      {photos.length > 0 && (
        <div className="photo-grid">
          {photos.map((p, i) => (
            <button key={p.id} type="button" className="photo-thumb" aria-label={`Ver foto ${i + 1}`} aria-pressed={p.id === openId}
              onClick={() => { setOpenId(p.id === openId ? null : p.id); setConfirm(false); }}>
              <img src={p.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      {open && (
        <figure className="photo-large">
          <img src={open.url} alt="Foto de la orden" />
          <figcaption className="row-between">
            <span className="field-help">{fmtTimestamp(open.created_at)}{open.created_by_name ? ` · ${open.created_by_name}` : ''}</span>
            {isAdminRole(role) && (confirm
              ? <button type="button" className="btn btn-danger btn-xs" disabled={del.isPending} onClick={remove}>¿Eliminar?</button>
              : <button type="button" className="btn btn-ghost btn-xs" onClick={() => setConfirm(true)}>Eliminar</button>)}
          </figcaption>
        </figure>
      )}
    </section>
  );
}
