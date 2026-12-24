import { useNavigate } from 'react-router';
import { Shell } from '../app/Shell';
import { DEFAULT_PUBLIC_SETTINGS, usePublicSettings } from '../data/api';

/** Aviso de privacidad integral (LFPDPPP, artículos 15, 28 y 31). Al cambiarlo, actualiza la fecha y el cartel del mostrador. */
const RESPONSABLE = 'Abraham Torres Pérez';
const ACTUALIZADO = '24 de diciembre de 2026';

export function PrivacyPage() {
  const navigate = useNavigate();
  const { data: s = DEFAULT_PUBLIC_SETTINGS } = usePublicSettings();
  const contacto = `${s.whatsapp ? `por WhatsApp al ${s.whatsapp.replace(/^(\d{2})(\d{4})(\d{4})$/, '$1 $2 $3')} o ` : ''}en nuestro local`;
  return (
    <Shell>
      <div className="portal-wrap">
        <article className="card legal">
          <h1 className="h2">Aviso de privacidad</h1>
          <p className="subtext">Última actualización: {ACTUALIZADO}</p>

          <h2>Quién es responsable de tus datos</h2>
          <p>{RESPONSABLE}, propietario de {s.business_name}{s.address && <>, con domicilio en {s.address}</>}.</p>

          <h2>Qué datos usamos</h2>
          <ul>
            <li>Tu nombre y teléfono.</li>
            <li>Tu domicilio, si pides recolección o entrega.</li>
            <li>Tus órdenes: prendas, indicaciones, fechas, montos y forma de pago. No guardamos números de tarjeta.</li>
            <li>Fotos de tus prendas, cuando hace falta registrar su estado o alguna indicación.</li>
          </ul>
          <p>No pedimos datos personales sensibles.</p>

          <h2>Para qué los usamos</h2>
          <p>Solo para darte el servicio:</p>
          <ul>
            <li>Registrar, identificar, lavar y entregar tus prendas.</li>
            <li>Cobrar y enviarte tu nota.</li>
            <li>Avisarte por WhatsApp sobre tu orden.</li>
            <li>Atender aclaraciones sobre tus prendas o pagos.</li>
          </ul>
          <p>No los usamos para publicidad ni para otros fines que requieran tu consentimiento. Si eso cambia, te lo pediremos antes.</p>

          <h2>Con quién se comparten</h2>
          <p>No vendemos tus datos ni los transferimos a terceros, salvo que una autoridad competente lo exija. Los guardamos con proveedores de almacenamiento en la nube, cuyos servidores pueden estar fuera de México, y nos comunicamos contigo por WhatsApp.</p>

          <h2>Cuánto tiempo los conservamos</h2>
          <p>Las fotos se eliminan a partir de un año después de la entrega o cancelación de la orden. Las copias de respaldo están cifradas y se eliminan a los 90 días. Los demás datos se conservan mientras sean necesarios para el servicio, las aclaraciones y las obligaciones legales.</p>

          <h2>Tus derechos</h2>
          <p>Puedes pedir acceso a tus datos, corregirlos, cancelarlos u oponerte a su uso (derechos ARCO). También puedes retirar tu consentimiento o pedir que limitemos su uso, por ejemplo, que no te escribamos por WhatsApp.</p>
          <p>Solicítalo {contacto}, sin costo. Incluye:</p>
          <ul>
            <li>Tu nombre y un medio para responderte.</li>
            <li>Una identificación, o la de tu representante y el documento que lo acredite.</li>
            <li>Qué solicitas y sobre qué datos. Si puedes, agrega el folio de tu orden.</li>
          </ul>
          <p>Te responderemos en un máximo de 20 días hábiles y, si procede, lo haremos efectivo dentro de los 15 días hábiles siguientes. Si no quedas conforme, puedes acudir a la Secretaría Anticorrupción y Buen Gobierno.</p>

          <h2>Cambios a este aviso</h2>
          <p>Publicaremos cualquier cambio en esta página y en nuestro local, con la fecha de actualización.</p>

          <button type="button" className="btn btn-outline btn-full" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/cliente'))}>Volver</button>
        </article>
      </div>
    </Shell>
  );
}
