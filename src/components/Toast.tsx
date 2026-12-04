import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icons';

type ToastFn = (message: string, isError?: boolean) => void;
const ToastContext = createContext<ToastFn>(() => {});

interface ToastItem {
  id: number;
  message: string;
  isError: boolean;
}

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback<ToastFn>((message, isError = false) => {
    const id = nextId++;
    setItems((list) => [...list, { id, message, isError }]);
    window.setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 3400);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {createPortal(
        <div className="toast-wrap" aria-live="polite">
          {items.map((t) => (
            <div key={t.id} className={'toast' + (t.isError ? ' err' : '')} role={t.isError ? 'alert' : 'status'}>
              <span style={{ display: 'flex', marginTop: 1, color: t.isError ? '#FFF' : '#38BDF8', flexShrink: 0 }}>
                {t.isError ? <Icon.info /> : <Icon.check />}
              </span>
              <span>{t.message}</span>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
