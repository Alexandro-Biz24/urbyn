import { apiFetch } from './client'
import { loadSession } from './auth'

export type TotemOffer = 'Acquisition' | 'Location'

export interface TotemFamily {
  family_catalog_id: number
  leaf_catalog_id: number
  name: string
  display_name: string
  description: string | null
  min_price: number
  price_appel?: number | null
  loyers?: number[] | null
  currency: string
  product_count: number
  min_dimensions_label?: string | null
  breadcrumb: string[]
}

export interface TotemFamiliesResponse {
  root_id: number
  root_name: string
  offer: string
  count: number
  families: TotemFamily[]
}

export interface TotemProductDimensions {
  longueur: number | null
  largeur: number | null
  hauteur: number | null
  profondeur: number | null
  volume: number | null
}

export interface TotemProduct {
  product_id: number
  product_name: string
  client_sku: string | null
  price: number
  price_lt5?: number | null
  price_5?: number | null
  price_10?: number | null
  price_appel?: number | null
  loyers?: number[] | null
  currency: string
  dimensions_label: string | null
  dimensions: TotemProductDimensions
  poids: number | null
  attributes: Record<string, string>
}

export interface TotemProductsResponse {
  family_catalog_id: number
  leaf_catalog_id: number
  family_name: string
  offer: string
  count: number
  products: TotemProduct[]
}

export interface TotemProductDetail {
  product_id: number
  product_name: string
  client_sku: string | null
  price: number
  price_lt5?: number | null
  price_5?: number | null
  price_10?: number | null
  price_appel?: number | null
  loyers?: number[] | null
  currency: string
  description: string | null
  dimensions_label: string | null
  dimensions: TotemProductDimensions
  poids: number | null
  footprint: string | null
  panel_format: string | null
  attributes: Record<string, string>
  detail_bullets: string[]
  fiche_document_key: string | null
  fiche_available: boolean
  company_name?: string | null
  company_tva?: string | null
  company_zip?: string | null
  company_city?: string | null
  origin_address_id?: number | null
}

export function fetchTotemFamilies(offer: TotemOffer = 'Acquisition'): Promise<TotemFamiliesResponse> {
  const params = new URLSearchParams({ offer, root_name: 'Totem' })
  return apiFetch(`/api/v1/client-portal/totem/families?${params}`)
}

export function fetchTotemFamilyProducts(
  familyCatalogId: number,
  offer: TotemOffer = 'Acquisition',
): Promise<TotemProductsResponse> {
  const params = new URLSearchParams({ offer })
  return apiFetch(
    `/api/v1/client-portal/totem/families/${familyCatalogId}/products?${params}`,
  )
}

export function fetchTotemProductDetail(productId: number): Promise<TotemProductDetail> {
  return apiFetch(`/api/v1/client-portal/totem/products/${productId}`)
}

export type TotemWindSheetProductIn = {
  cart_item_id?: string
  product_id?: number | null
  product_name?: string | null
  client_sku?: string | null
  format?: string | null
}

export type TotemWindSheetProductOut = {
  cart_item_id: string | null
  product_id: number | null
  product_name: string | null
  sheet_header: string | null
  supported: boolean
  matched: boolean
  value: number | string | null
  message: string | null
}

export type TotemWindSheetLookupResponse = {
  region_sheet: string
  terrain_sheet: string
  write_ok: boolean
  settle_ms: number
  products: TotemWindSheetProductOut[]
}

/** Écrit Région+Terrain sur Google Sheets puis lit la valeur totem (ligne 46). */
export function lookupTotemWindSheet(payload: {
  wind_zone: number
  terrain: string
  products: TotemWindSheetProductIn[]
}): Promise<TotemWindSheetLookupResponse> {
  return apiFetch('/api/v1/client-portal/totem/wind-sheet-lookup', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export type TotemBallast = {
  product_id: number
  product_name: string
  client_sku: string | null
  admin_sku: string | null
  description: string | null
  price: number
  currency: string
  poids: number | null
  company_name?: string | null
  company_tva?: string | null
}

export type TotemBallastsResponse = {
  catalog_id: number
  catalog_path: string[]
  count: number
  ballasts: TotemBallast[]
  default_ballast: TotemBallast | null
}

/** Lests 25 kg du catalogue [Totem/Accessoire]. */
export function fetchTotemBallasts(): Promise<TotemBallastsResponse> {
  return apiFetch('/api/v1/client-portal/totem/ballasts')
}

export interface TotemDevisAdresse {
  company?: string
  street: string
  street2: string
  postalCode: string
  city: string
  country: string
  specialInstructions: string
}

export interface TotemDevisDemande {
  mode: 'acquisition' | 'location'
  produit: string
  quantite: number
  mois?: number | null
  loyer_mensuel_ht?: number | null
  debut?: string | null
  fin?: string | null
  jours?: number | null
  description: string
  prix_unitaire_ht: number
  panneaux: boolean
  panneaux_quantite: number
  panneaux_unitaire_ht: number
  panneau_format: string
  installation_ht: number
  livraison_ht: number
  conformite: boolean
  lests_quantite: number
  assurance_ht: number
  valeur_marchande_ht: number
  adresse: TotemDevisAdresse
}

/** Envoie le devis à l'email du compte connecté. Le serveur refuse tout autre email. */
export function recevoirDevisTotem(demande: TotemDevisDemande): Promise<{ email: string; number: string }> {
  const session = loadSession()
  if (!session) throw new Error('Non connecté')
  return apiFetch('/api/v1/totem/devis', {
    method: 'POST',
    body: JSON.stringify({
      session: { user_id: session.user_id, email: session.email },
      ...demande,
    }),
  })
}

export function formatPriceEur(value: number): string {
  return new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 0,
  }).format(Math.round(value))
}

/** Prix de la feuille, avec les centimes quand la case n'est pas un euro rond. */
export function formatPrixFeuille(value: number): string {
  const entier = Math.abs(value - Math.round(value)) < 0.001
  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: entier ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value)
}
