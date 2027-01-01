/**
 * Remise volume totems (uniquement sur le HT totems, pas panneaux / lests / livraison).
 * - ≥ 5 totems : −10 %
 * - ≥ 10 totems : −15 %
 *
 * Prix d’entrée catalogue (badges « À partir de ») : toujours liste × 0,85 (−15 %).
 */

export const TOTEM_DISCOUNT_QTY_10 = 5
export const TOTEM_DISCOUNT_QTY_15 = 10
export const TOTEM_DISCOUNT_RATE_10 = 0.1
export const TOTEM_DISCOUNT_RATE_15 = 0.15

export function totemVolumeDiscountRate(totemQty: number): number {
  const q = Math.max(0, Math.floor(totemQty))
  if (q >= TOTEM_DISCOUNT_QTY_15) return TOTEM_DISCOUNT_RATE_15
  if (q >= TOTEM_DISCOUNT_QTY_10) return TOTEM_DISCOUNT_RATE_10
  return 0
}

export function totemVolumeDiscountAmount(totemSubtotalHT: number, totemQty: number): number {
  const rate = totemVolumeDiscountRate(totemQty)
  if (rate <= 0 || totemSubtotalHT <= 0) return 0
  return Math.round(totemSubtotalHT * rate * 100) / 100
}

export function totemUnitPriceAfterDiscount(listPrice: number, totemQty: number): number {
  const rate = totemVolumeDiscountRate(totemQty)
  return Math.round(listPrice * (1 - rate))
}

/** Prix d’entrée affiché dans les catalogues (liste × 0,85). */
export function totemCatalogEntryPrice(listPrice: number): number {
  return Math.round(listPrice * (1 - TOTEM_DISCOUNT_RATE_15))
}

export type TarifAchatTotem = { lt5: number; mid: number; ge10: number }

/** Colonne de la feuille : B si moins de 5, C de 5 à 9, D à partir de 10. */
export function prixAchatSelonQuantite(tarif: TarifAchatTotem, quantite: number): number {
  const q = Math.max(0, Math.floor(quantite))
  if (q >= 10) return tarif.ge10
  if (q >= 5) return tarif.mid
  return tarif.lt5
}

function tarifLigne(item: { details?: { tarifAchat?: TarifAchatTotem; mode?: string } }): TarifAchatTotem | null {
  const tarif = item.details?.tarifAchat
  if (!tarif) return null
  if (String(item.details?.mode || '').toLowerCase() === 'location') return null
  const lt5 = Number(tarif.lt5)
  const mid = Number(tarif.mid)
  const ge10 = Number(tarif.ge10)
  if (![lt5, mid, ge10].every(Number.isFinite)) return null
  return { lt5, mid, ge10 }
}

/** Loyer mensuel de la feuille. L'index 0 est le mois 1, le dernier est « 13 mois et plus ». */
export function loyerSelonDuree(loyers: number[] | null | undefined, mois: number | null): number | null {
  if (!loyers || loyers.length === 0 || mois == null) return null
  const index = Math.min(loyers.length, Math.max(1, Math.floor(mois))) - 1
  const valeur = Number(loyers[index])
  return Number.isFinite(valeur) ? valeur : null
}

export function prixUnitaireTotem(
  item: { price: number; details?: { tarifAchat?: TarifAchatTotem; mode?: string; loyers?: number[]; dureeMois?: number } },
  quantiteTotale: number,
): number {
  const mode = String(item.details?.mode || '').toLowerCase()
  if (mode === 'location') {
    return loyerSelonDuree(item.details?.loyers, Number(item.details?.dureeMois) || null) ?? item.price
  }
  const tarif = tarifLigne(item)
  if (tarif) return prixAchatSelonQuantite(tarif, quantiteTotale)
  return totemUnitPriceAfterDiscount(item.price, quantiteTotale)
}

/** Écart entre le prix < 5 unités et la colonne réellement due. */
export function remiseTotemsCommande(
  items: { price: number; quantity: number; details?: { itemType?: string; tarifAchat?: TarifAchatTotem; mode?: string } }[],
  quantite?: number,
): number {
  const totems = items.filter((item) => item.details?.itemType === 'totem')
  const achats = totems.filter((item) => String(item.details?.mode || '').toLowerCase() !== 'location')
  const qty = quantite ?? achats.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
  let remise = 0
  for (const item of totems) {
    const brut = item.price * item.quantity
    const unite = String(item.details?.mode || '').toLowerCase() === 'location'
      ? prixUnitaireTotem(item, item.quantity)
      : prixUnitaireTotem(item, qty)
    remise += brut - unite * item.quantity
  }
  return Math.round(remise * 100) / 100
}

export function totemVolumeDiscountPercentLabel(totemQty: number): string {
  const rate = totemVolumeDiscountRate(totemQty)
  if (rate <= 0) return ''
  return `−${Math.round(rate * 100)}%`
}

export function totemVolumeDiscountBanner(totemQty: number): {
  applied: boolean
  classNameApplied: boolean
  message: string
} {
  const rate = totemVolumeDiscountRate(totemQty)
  if (rate >= TOTEM_DISCOUNT_RATE_15) {
    return {
      applied: true,
      classNameApplied: true,
      message: 'Remise de 15% appliquée sur les totems !',
    }
  }
  if (rate >= TOTEM_DISCOUNT_RATE_10) {
    return {
      applied: true,
      classNameApplied: true,
      message: 'Remise de 10% appliquée sur les totems !',
    }
  }
  return {
    applied: false,
    classNameApplied: false,
    message:
      'Commandez 5 totems ou plus (−10%), ou 10 totems ou plus (−15%) sur les totems',
  }
}
