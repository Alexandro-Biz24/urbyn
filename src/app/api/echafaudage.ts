import type { PiedsDemande } from '../lib/echafaudagePieds'
import { getApiBase, resolveApiBase } from './apiBase'
import { loadSession } from './auth'
import { ApiError, apiFetch } from './client'
import type { PoseId, ToileId } from '../lib/echafaudage'
import type { PatioChantier, PatioContact } from './ombrage'

// Chiffrage « habillage d'échafaudage ». Le calcul est fait côté serveur : le
// site ne reçoit que des fourchettes et des prix de vente, aucun prix d'achat.

export interface TraveeChiffrage {
  largeur: number
  /** Mesures prises depuis le sol : échafaudage, départ et haut de la toile. */
  hauteur: number
  bas: number
  sommet: number
}

export interface SegmentChiffrage {
  x1: number
  y1: number
  x2: number
  y2: number
  travees: TraveeChiffrage[]
}

export interface DescriptionChiffrage {
  /** Une liste de segments par partie continue du linéaire. */
  toiles: SegmentChiffrage[][]
  options: {
    toile: ToileId
    m1: boolean
    demande_enseigne: boolean
    graphisme: boolean
    prise_en_charge_globale: boolean
    depose: boolean
    boisage: boolean
  }
}

export interface LigneAccompagnement {
  code: string
  groupe: 'conseil' | 'terrain' | 'complement' | 'gestion'
  titre: string
  description: string
  /** Nombre de journées, pour les prestations comptées au temps. */
  jours: number | null
  montant: number
}

export interface SolutionChiffree {
  dispositif: {
    fourchette_basse: number
    fourchette_haute: number
    /** Montant engagé en prise en charge globale (haut de la fourchette), sinon null. */
    montant_ferme: number | null
    comprend: string[]
    depose: boolean
    boisage: boolean
  }
  accompagnement: {
    lignes: LigneAccompagnement[]
    total: number
    /** La demande d'enseigne temporaire serait offerte pour cette solution. */
    enseigne_offerte: boolean
    /** Prestations demandées, à définir avec le client et chiffrées à part. */
    a_chiffrer: string[]
  }
  devis_urbanize: {
    ht: number
    tva: number
    ttc: number
    acompte_ttc: number
    comprend_dispositif: boolean
  }
  /** Ferme en prise en charge globale : bas et haut se confondent. */
  total: { bas: number; haut: number; ferme: boolean }
  /** La fourchette sans prise en charge globale, quel que soit le choix. */
  estimation: { accompagnement: number; bas: number; haut: number }
}

export interface DevisEchafaudage {
  geometrie: {
    surface_m2: number
    lineaire_m: number
    fixation_ml: number
    cadre_ml: number
    nb_pans: number
    nb_toiles: number
  }
  boisage: { disponible: boolean; longueur_pan_max_m: number; pans_trop_longs: number }
  tarifs_options: {
    demande_enseigne: number
  }
  frais_gestion: number
  taux_acompte: number
  solutions: Record<PoseId, SolutionChiffree>
}

export function fetchDevisEchafaudage(description: DescriptionChiffrage): Promise<DevisEchafaudage> {
  return apiFetch('/api/v1/echafaudage/devis', { method: 'POST', body: JSON.stringify(description) })
}

export interface OffreEchafaudageDemande extends DescriptionChiffrage {
  solution: PoseId
  description: string
  titre?: string
  adresse: {
    street: string
    street2: string
    postalCode: string
    city: string
    country: string
    specialInstructions: string
  }
}

/** Crée le devis Sellsy et l'envoie à l'email du compte connecté. */
export function recevoirOffreEchafaudage(
  demande: OffreEchafaudageDemande,
): Promise<{ email: string; number: string; dossier: string }> {
  const session = loadSession()
  if (!session) throw new Error('Non connecté')
  return apiFetch('/api/v1/echafaudage/offre', {
    method: 'POST',
    body: JSON.stringify({
      session: { user_id: session.user_id, email: session.email },
      ...demande,
    }),
  })
}

export interface FichierDemande {
  categorie: 'documents' | 'photo' | 'graphisme'
  file: File
}

/** Envoie la demande de devis officiel avec les pièces déposées par le client. */
export async function submitDemandeEchafaudage(
  demande: DescriptionChiffrage & {
    pieds: PiedsDemande | null
    solution: PoseId
    contact: PatioContact
    chantier: PatioChantier
    description_graphique: string
    description_projet: string
  },
  fichiers: FichierDemande[],
): Promise<{ id: number; fichiers: number }> {
  const form = new FormData()
  form.append('payload', JSON.stringify(demande))
  for (const { categorie, file } of fichiers) {
    form.append('fichiers', file, file.name)
    form.append('categories', categorie)
  }

  // Pas de Content-Type explicite : le navigateur pose lui-même la frontière
  // multipart, ce que apiFetch (JSON) empêcherait.
  await resolveApiBase()
  const response = await fetch(`${getApiBase()}/api/v1/echafaudage/demandes`, { method: 'POST', body: form })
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
