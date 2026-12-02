import { getApiBase, resolveApiBase } from './apiBase'
import { loadSession } from './auth'
import { ApiError, apiFetch } from './client'

// Chiffrage « solution d'ombrage pour patio ». Le calcul est fait côté serveur :
// le site ne reçoit que des prix de vente, jamais les coûts ni les marges.

export interface PatioDimensions {
  nom: string
  largeur_1_mm: number
  largeur_2_mm: number
  longueur_1_mm: number
  longueur_2_mm: number
}

/** Point du plan du patio, en mètres : [x, y]. */
export type PointPlan = [number, number]

export interface MensualiteDuree {
  duree_annees: number
  loyer_mensuel: number
}

export interface PatioQuoteLine {
  nom: string
  surface_m2: number
  /** Profondeur du patio, perpendiculairement à son grand côté. */
  profondeur_mm: number
  grand_cote_mm: number
  /** Forme du patio, sommets dans l'ordre A∩C, A∩D, B∩D, B∩C. */
  forme: PointPlan[]
  retractable: {
    nb_velums: number
    largeur_velum_mm: number
    espacement_mm: number
    /** Vélums tels qu'ils sont chiffrés : chacun à sa propre longueur. */
    velums: Array<{ longueur_mm: number; polygone: PointPlan[] }>
    hors_tolerance: boolean
    acquisition: {
      prix_net: number
      verification_annuelle: number
      cout_complet_duree: number
    }
    mise_a_disposition: {
      loyer_mensuel: number
      duree_mois: number
      total_loyers: number
      /** Mensualité du patio pour chaque durée proposée, en années entières. */
      mensualites: MensualiteDuree[]
    }
  }
  fixe: {
    nb_velums: number
    largeur_velum_mm: number
    velums: PointPlan[][]
    acquisition: {
      prix_net: number
      saisonnier_premiere_annee: number
      saisonnier_annees_suivantes: number
      saisonnier_duree: number
      cout_complet_duree: number
    }
  }
}

/** Choix du client, transmis tels quels au chiffrage et à la demande. */
export interface PatioOptions {
  verificationAnnuelle: boolean
  interventionSaisonniere: boolean
}

export interface PatioQuote {
  devise: string
  montants: string
  duree_mois: number
  /** Durée retenue pour les montants « principaux », en années. */
  duree_annees: number
  /** Durées de mise à disposition proposées, de la plus courte à la plus longue. */
  durees_annees: number[]
  /** Taux de financement retenu dans la mensualité, en fraction annuelle (0,05 = 5 %). */
  taux_financement: number
  mise_en_place: { incluse: boolean; forfait: number; prestations: string[] }
  options: { verification_annuelle: boolean; intervention_saisonniere: boolean }
  patios: PatioQuoteLine[]
  /** Montants lus dans « Offres par patio ». Absents si le classeur ne répond pas. */
  affichage?: {
    retractable_dispositif_pose: number
    retractable_avec_mise_en_place: number
    retractable_mensualite: number
    /** Loyers recalculés sur la plateforme pour 5 à 10 ans, sans réécrire le classeur. */
    mensualites?: Array<{ duree_annees: number; loyer_mensuel: number; patios: number[] }>
    fixe_dispositif_pose: number
    fixe_avec_mise_en_place: number
    /** Même ordre que `patios` : colonne B, puis C, jusqu'à P. */
    patios: Array<{
      retractable_dispositif_pose: number | null
      retractable_verification_annuelle: number | null
      retractable_mensualite: number | null
      fixe_dispositif_pose: number | null
    }>
  }
  totaux: {
    surface_m2: number
    retractable_acquisition: number
    retractable_loyer_mensuel: number
    /** Mensualité de l'ensemble des patios, pour chaque durée proposée. */
    retractable_loyers_mensuels: MensualiteDuree[]
    fixe_acquisition: number
    retractable_verification_annuelle: number
    fixe_saisonnier_annees_suivantes: number
    fixe_saisonnier_premiere_annee: number
  }
}

export interface PatioContact {
  prenom: string
  nom: string
  email: string
  telephone: string
  societe: string
  message: string
}

/** Écrit la durée en mois dans Hypothèses!B92 et relit le loyer Q25. */
export function appliquerDureePatio(
  dureeAnnees: number,
  nbPatios: number,
): Promise<{ mois: number; retractable_mensualite: number; patios: Array<number | null> }> {
  return apiFetch('/api/v1/ombrage/patios/duree', {
    method: 'POST',
    body: JSON.stringify({ duree_annees: dureeAnnees, nb_patios: nbPatios }),
  })
}

export function enregistrerPatiosHypotheses(
  patios: Array<{
    nom: string
    largeur_a: number
    largeur_b: number
    longueur_c: number
    longueur_d: number
  }>,
): Promise<{ ok: boolean; rows: number }> {
  return apiFetch('/api/v1/ombrage/patios/hypotheses', {
    method: 'POST',
    body: JSON.stringify({ patios }),
  })
}

/** Adresse où le dispositif sera installé. */
export interface PatioChantier {
  adresse: string
  /** Seconde ligne : bâtiment, étage, accès… */
  complement: string
  code_postal: string
  ville: string
  pays: string
}

function optionsPourApi(options: PatioOptions) {
  return {
    verification_annuelle: options.verificationAnnuelle,
    intervention_saisonniere: options.interventionSaisonniere,
  }
}

export function fetchPatioQuote(
  patios: PatioDimensions[],
  options: PatioOptions,
): Promise<PatioQuote> {
  return apiFetch('/api/v1/ombrage/patios/quote', {
    method: 'POST',
    body: JSON.stringify({ patios, ...optionsPourApi(options) }),
  })
}

/** Envoie l'étude à l'email du compte connecté. Le corps du message est défini côté serveur. */
export function recevoirEtudePatio(): Promise<{ email: string }> {
  const session = loadSession()
  if (!session) throw new Error('Non connecté')
  return apiFetch('/api/v1/ombrage/patios/etude', {
    method: 'POST',
    body: JSON.stringify({
      session: { user_id: session.user_id, email: session.email },
    }),
  })
}

/** Envoie la demande et les photos de patio (une au plus par patio). */
export async function submitPatioDemande(input: {
  patios: PatioDimensions[]
  options: PatioOptions
  contact: PatioContact
  chantier: PatioChantier
  /** Durée de mise à disposition retenue, en années (couverture repliable). */
  dureeAnnees: number
  photos: Array<{ patioIndex: number; blob: Blob }>
}): Promise<{ id: number; photos: number }> {
  const form = new FormData()
  form.append(
    'payload',
    JSON.stringify({
      patios: input.patios,
      ...optionsPourApi(input.options),
      duree_annees: input.dureeAnnees,
      contact: input.contact,
      chantier: input.chantier,
    }),
  )
  for (const photo of input.photos) {
    form.append('photos', photo.blob, `patio-${photo.patioIndex + 1}.jpg`)
    form.append('photo_patios', String(photo.patioIndex))
  }

  // Pas de Content-Type explicite : le navigateur pose lui-même la frontière
  // multipart, ce que apiFetch (JSON) empêcherait.
  await resolveApiBase()
  const response = await fetch(`${getApiBase()}/api/v1/ombrage/patios/demandes`, {
    method: 'POST',
    body: form,
  })
  if (!response.ok) {
    let message = "L'envoi de la demande a échoué."
    let code: string | undefined
    try {
      const body = await response.json()
      if (body.detail?.message) message = body.detail.message
      code = body.detail?.code
    } catch {
      /* réponse non JSON */
    }
    throw new ApiError(message, response.status, code)
  }
  return response.json()
}
