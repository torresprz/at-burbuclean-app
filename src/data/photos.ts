/** Fotos de las órdenes: bucket privado `order-photos`, visibles solo para el personal. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { qk } from './api';

export const MAX_PHOTOS = 6;
const BUCKET = 'order-photos';
const MAX_SIDE = 1280;

export interface OrderPhoto { id: string; path: string; url: string; created_at: string; created_by_name: string }

/** Reduce la foto a JPEG (~200 KB). Al redibujarla también se pierde la ubicación que guarda el celular. */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.75));
    if (!blob) throw new Error();
    return blob;
  } catch {
    throw new Error('No se pudo leer la foto. Intenta con otra.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function uploadPhoto(orderId: string, photo: Blob): Promise<void> {
  const path = `${orderId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, photo, { contentType: 'image/jpeg' });
  if (error) throw error;
  const saved = await supabase.rpc('add_order_photo', { p_order_id: orderId, p_path: path });
  if (saved.error) {
    await supabase.storage.from(BUCKET).remove([path]); // que no quede un archivo suelto
    throw saved.error;
  }
}

export function useOrderPhotos(orderId: string) {
  return useQuery({
    queryKey: ['photos', orderId],
    staleTime: 30 * 60_000, // los enlaces duran una hora
    queryFn: async (): Promise<OrderPhoto[]> => {
      const { data, error } = await supabase.from('order_photos').select('id, path, created_at, created_by_name').eq('order_id', orderId).order('created_at');
      if (error) throw error;
      if (!data.length) return [];
      const signed = await supabase.storage.from(BUCKET).createSignedUrls(data.map((p) => p.path), 3600);
      if (signed.error) throw signed.error;
      const urls = new Map(signed.data.map((s) => [s.path, s.signedUrl]));
      return data.map((p) => ({ ...p, url: urls.get(p.path) ?? '' }));
    },
  });
}

function usePhotoMutation<T>(fn: (v: T) => Promise<void>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['photos'] });
      void qc.invalidateQueries({ queryKey: qk.orders });
    },
  });
}

/** Sube las fotos (ya reducidas) una por una. */
export const useAddPhotos = () =>
  usePhotoMutation(async ({ orderId, photos }: { orderId: string; photos: Blob[] }) => {
    for (const photo of photos) await uploadPhoto(orderId, photo);
  });

export const useDeletePhoto = () =>
  usePhotoMutation(async ({ id, path }: { id: string; path: string }) => {
    const { error } = await supabase.storage.from(BUCKET).remove([path]);
    if (error) throw error;
    const gone = await supabase.rpc('delete_order_photo', { p_id: id });
    if (gone.error) throw gone.error;
  });

const CLEANED_KEY = 'burbuclean-fotos-limpieza';

/** Borra las fotos vencidas (un año tras la entrega). Se intenta una vez al día cuando entra un administrador. */
export async function cleanExpiredPhotos(today: string): Promise<void> {
  if (localStorage.getItem(CLEANED_KEY) === today) return;
  const { data, error } = await supabase.rpc('expired_photo_paths');
  if (error) return;
  if (data.length) {
    const removed = await supabase.storage.from(BUCKET).remove(data);
    if (removed.error) return;
    await supabase.rpc('forget_expired_photos');
  }
  localStorage.setItem(CLEANED_KEY, today);
}
