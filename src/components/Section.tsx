import type { ReactNode } from 'react';

interface SectionProps {
  icon?: ReactNode;
  title: string;
  /** Texto de apoyo bajo el título. */
  hint?: string;
  /** Acción o dato a la derecha del encabezado. */
  aside?: ReactNode;
  children: ReactNode;
}

/** Tarjeta con encabezado jerárquico (ícono + título + apoyo) para agrupar un tema. */
export function Section({ icon, title, hint, aside, children }: SectionProps) {
  return (
    <section className="card section">
      <header className="section-head">
        {icon && <span className="section-icon" aria-hidden="true">{icon}</span>}
        <div className="section-heading">
          <h2 className="section-name">{title}</h2>
          {hint && <p className="section-hint">{hint}</p>}
        </div>
        {aside && <div className="section-aside">{aside}</div>}
      </header>
      <div className="section-body">{children}</div>
    </section>
  );
}

/** Encabezado de pantalla consistente: título, apoyo y acción. */
export function PageHeader({ title, hint, action }: { title: string; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="page-header">
      <div style={{ minWidth: 0 }}>
        <h1 className="h1">{title}</h1>
        {hint && <p className="page-hint">{hint}</p>}
      </div>
      {action}
    </div>
  );
}
