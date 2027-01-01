/** Contexte de la fiche totem, pour la page de conformité vent hors panier. */

export type TotemConfigPage = {
  retour: string
  productId: number
  quantity: number
  panelsEnabled: boolean
  panelsQuantity: number
}

export type TotemConformiteContexte = {
  retour: string
  productId: number
  productName: string
  format: string
  quantity: number
  sku: string | null
}

export type TotemConformiteChoix = {
  retour: string
  productId: number
  retenu: boolean
  parUnite: number
  prixUnitaire: number | null
  nom: string | null
  poids: number | null
}

const CLE_CONFIG = 'totemConfigPage'
const CLE_CONTEXTE = 'totemConformiteContexte'
const CLE_CHOIX = 'totemConformiteChoix'

function lire<T>(cle: string): T | null {
  try {
    const brut = sessionStorage.getItem(cle)
    if (!brut) return null
    return JSON.parse(brut) as T
  } catch {
    return null
  }
}

function ecrire(cle: string, valeur: unknown) {
  try {
    sessionStorage.setItem(cle, JSON.stringify(valeur))
  } catch {
    /* stockage indisponible */
  }
}

export function lireConfigTotem(): TotemConfigPage | null {
  return lire<TotemConfigPage>(CLE_CONFIG)
}

export function enregistrerConfigTotem(config: TotemConfigPage) {
  ecrire(CLE_CONFIG, config)
}

export function lireContexteConformite(): TotemConformiteContexte | null {
  return lire<TotemConformiteContexte>(CLE_CONTEXTE)
}

export function enregistrerContexteConformite(contexte: TotemConformiteContexte) {
  ecrire(CLE_CONTEXTE, contexte)
}

export function lireChoixConformite(): TotemConformiteChoix | null {
  return lire<TotemConformiteChoix>(CLE_CHOIX)
}

export function enregistrerChoixConformite(choix: TotemConformiteChoix) {
  ecrire(CLE_CHOIX, choix)
}
