export const DEFAULT_PRICES = { washPricePerKg: 20, ironPricePerDozen: 120, hangerPrice: 4, ironHangerExtraPerDozen: 20, comforterPrice: 90, sneakersPrice: 80, expressSurcharge: 30, pickupFee: 0 };

export function calculateOrderTotals({ prices = DEFAULT_PRICES, washKg = 0, ironDozens = 0, ironWithHangers = false, hangersCount = 0, comfortersCount = 0, sneakersCount = 0, isExpress = false, isPickup = false, discount = 0 } = {}) {
  const p = { ...DEFAULT_PRICES, ...prices };
  const kg = Math.max(0, Number(washKg) || 0);
  const dozens = Math.max(0, Number(ironDozens) || 0);
  const hangers = Math.max(0, Number(hangersCount) || 0);
  const comforters = Math.max(0, Number(comfortersCount) || 0);
  const sneakers = Math.max(0, Number(sneakersCount) || 0);
  const disc = Math.max(0, Number(discount) || 0);
  const washTotal = kg * p.washPricePerKg;
  const ironBaseTotal = dozens * p.ironPricePerDozen;
  const ironHangerExtra = ironWithHangers ? dozens * p.ironHangerExtraPerDozen : 0;
  const hangersTotal = hangers * p.hangerPrice;
  const comfortersTotal = comforters * p.comforterPrice;
  const sneakersTotal = sneakers * p.sneakersPrice;
  const expressTotal = isExpress ? p.expressSurcharge : 0;
  const pickupTotal = isPickup ? p.pickupFee : 0;
  const subtotal = washTotal + ironBaseTotal + ironHangerExtra + hangersTotal + comfortersTotal + sneakersTotal + expressTotal + pickupTotal;
  const total = Math.max(0, subtotal - disc);
  return { washTotal, ironBaseTotal, ironHangerExtra, hangersTotal, comfortersTotal, sneakersTotal, expressTotal, pickupTotal, subtotal, discount: disc, total };
}
