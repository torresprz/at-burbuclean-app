export const money = (n) => '$' + Number(n || 0).toFixed(2);

export const STATUS_LABELS = { recibido: 'Recibido', en_proceso: 'En proceso', listo: 'Listo', entregado: 'Entregado', cancelado: 'Cancelado' };
export const PAYMENT_LABELS = { pendiente: 'Pendiente', anticipo: 'Anticipo', pagado: 'Pagado' };
export const STAGES = ['recibido', 'en_proceso', 'listo', 'entregado'];

export const BUSINESS = {
  address: 'C. Belisario Domínguez 88-MZ 019, San Francisco Coacalco',
  whatsapp: '5598351729',
  whatsappLabel: '55 9835 1729',
};
