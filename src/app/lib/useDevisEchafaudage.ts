import { useEffect, useMemo, useState } from 'react'
import { fetchDevisEchafaudage, type DescriptionChiffrage, type DevisEchafaudage } from '../api/echafaudage'
import { ApiError } from '../api/client'
import { lireOptionsChiffrage, lireSelection, type OptionsChiffrage, type SelectionEchafaudage } from './echafaudage'
import { implantationChiffrable, lireImplantation, toilesPourChiffrage } from './echafaudageModele'
import { piedsPourDemande } from './echafaudagePieds'

/**
 * Saisie du client et devis calculé par le serveur pour son échafaudage.
 *
 * Partagé par les pages de chiffrage, d'options et de coordonnées.
 */
export function useDevisEchafaudage({ sansPriseEnCharge = false } = {}) {
  const implantation = useMemo(lireImplantation, [])
  const toiles = useMemo(() => toilesPourChiffrage(implantation), [implantation])
  // Hors chiffrage : les pieds accompagnent la demande sans entrer dans les montants.
  const pieds = useMemo(() => piedsPourDemande(implantation), [implantation])
  const [selection, setSelection] = useState<SelectionEchafaudage>(lireSelection)
  const [options, setOptions] = useState<OptionsChiffrage>(lireOptionsChiffrage)

  /** Étape à reprendre quand il manque quelque chose ; null si tout est là. */
  const retour =
    selection.toile === null
      ? '/habillage-urbain/echafaudages/services'
      : !implantationChiffrable(implantation) || toiles.length === 0
        ? '/habillage-urbain/echafaudages/description'
        : // Sous une toile haute, les pieds doivent être placés avant d'estimer.
          pieds && (!implantation.profondeurValidee || pieds.positions.length === 0)
          ? '/habillage-urbain/echafaudages/pieds'
          : null

  const description: DescriptionChiffrage | null = useMemo(
    () =>
      retour || selection.toile === null
        ? null
        : {
            toiles,
            options: {
              toile: selection.toile,
              m1: selection.m1,
              demande_enseigne: selection.demandeEnseigne,
              depose: options.depose,
              boisage: options.boisage,
              graphisme: options.graphisme,
              prise_en_charge_globale: !sansPriseEnCharge && options.priseEnChargeGlobale,
            },
          },
    [retour, toiles, selection.toile, selection.m1, selection.demandeEnseigne, options, sansPriseEnCharge],
  )

  const [devis, setDevis] = useState<DevisEchafaudage | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [calcul, setCalcul] = useState(true)

  useEffect(() => {
    if (!description) return
    let annule = false
    setCalcul(true)
    fetchDevisEchafaudage(description)
      .then((resultat) => {
        if (annule) return
        setDevis(resultat)
        setErreur(null)
        setCalcul(false)
      })
      .catch((erreur: unknown) => {
        if (annule) return
        setErreur(
          erreur instanceof ApiError && erreur.message
            ? erreur.message
            : "Le calcul n'a pas pu être effectué. Réessayez dans un instant.",
        )
        setCalcul(false)
      })
    return () => {
      annule = true
    }
  }, [description])

  return { retour, selection, setSelection, options, setOptions, description, pieds, devis, erreur, calcul }
}
