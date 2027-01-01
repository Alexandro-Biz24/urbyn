import { useMemo, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { ProgressSteps } from '../../components/ProgressSteps'
import { SEOMeta } from '../../components/SEOMeta'
import { useCart } from '../../context/CartContext'
import {
  prixUnitaireTotem,
  totemVolumeDiscountPercentLabel,
} from '../../lib/totemDiscount'
import {
  DUREE_MISE_A_DISPOSITION_MOIS,
  lignesPourMode,
  lireCommandeTotem,
  oublierCommandeTotem,
  type ModeReglementTotem,
} from '../../lib/totemReglement'
import { useLivraisonTotems } from '../../lib/useLivraisonTotems'

// Étape intermédiaire après « Estimer ma commande » : acquisition ou mise à disposition.
// Le choix est obligatoire : rien n'est ajouté au panier tant que l'utilisateur n'a pas tranché.

function lireAdresseLivraison(): { postalCode?: string; city?: string; country?: string } | null {
  try {
    const brut = localStorage.getItem('deliveryAddress') ?? localStorage.getItem('deliveryInfo')
    return brut ? JSON.parse(brut) : null
  } catch {
    return null
  }
}

const euros = (v: number) =>
  `${v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`

function Ligne({ libelle, valeur, detail }: { libelle: string; valeur: string; detail?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-sm">
      <span className="text-black">
        {libelle}
        {detail ? <span className="block text-xs text-gray-500">{detail}</span> : null}
      </span>
      <span className="font-medium text-black whitespace-nowrap">{valeur}</span>
    </div>
  )
}

export function TotemReglementPage() {
  const navigate = useNavigate()
  const { items, addItems, closeSidebar } = useCart()
  const commande = useMemo(lireCommandeTotem, [])
  const [mode, setMode] = useState<ModeReglementTotem | null>(null)
  const [tentative, setTentative] = useState(false)
  // Même adresse et même calcul de livraison que le panier.
  const adresse = useMemo(lireAdresseLivraison, [])
  const livraison = useLivraisonTotems(
    [...items, ...(commande?.lignes.filter((l) => l.id === commande.totemId) ?? [])],
    adresse,
  )

  if (!commande) return <Navigate to="/habillage-urbain/totems" replace />

  const totem = commande.lignes.find((l) => l.id === commande.totemId)
  const panneaux = commande.lignes.filter((l) => l.details?.itemType === 'panels')
  const lests = items.filter((i) => i.details?.itemType === 'balast')

  const totemsBrutHT = totem ? totem.price * totem.quantity : 0
  const quantiteTotale = commande.totemsDejaAuPanier + commande.quantite
  const totemsHT = totem ? prixUnitaireTotem(totem, quantiteTotale) * totem.quantity : 0
  const remiseHT = Math.round((totemsBrutHT - totemsHT) * 100) / 100
  const remiseLibelle = totemVolumeDiscountPercentLabel(quantiteTotale)
  const panneauxHT = panneaux.reduce((s, l) => s + l.price * l.quantity, 0)
  const nbPanneaux = panneaux.reduce((s, l) => s + l.quantity, 0)
  const lestsHT = lests.reduce((s, l) => s + l.price * l.quantity, 0)
  const nbLests = lests.reduce((s, l) => s + l.quantity, 0)

  const communAPayer = panneauxHT + livraison.shippingTotal + lestsHT + commande.installationHT
  const totalAcquisition = totemsHT + communAPayer
  const mensualite = commande.loyerMensuelUnitaire * commande.quantite

  // Seules les lignes qui ont un montant sont affichées.
  const lignesCommunes = (
    <>
      {nbPanneaux > 0 && (
        <Ligne libelle={`Panneaux imprimés (${nbPanneaux})`} valeur={euros(panneauxHT)} />
      )}
      <Ligne libelle="Livraison" valeur={livraison.enCours ? 'Calcul…' : euros(livraison.shippingTotal)} />
      {nbLests > 0 && <Ligne libelle={`Lestage (${nbLests})`} valeur={euros(lestsHT)} />}
      {commande.installationHT > 0 && <Ligne libelle="Installation" valeur={euros(commande.installationHT)} />}
    </>
  )

  const valider = () => {
    setTentative(true)
    if (!mode || livraison.enCours) return
    addItems(lignesPourMode(commande, mode))
    oublierCommandeTotem()
    closeSidebar()
    navigate('/panier')
  }

  const carte = (id: ModeReglementTotem, titre: string, contenu: React.ReactNode) => {
    const choisi = mode === id
    return (
      <button
        type="button"
        role="radio"
        aria-checked={choisi}
        onClick={() => setMode(id)}
        className={`flex h-full w-full flex-col text-left rounded-xl border-2 p-6 transition-all ${
          choisi ? 'border-black bg-slate-50' : 'border-slate-200 hover:border-slate-400'
        }`}
      >
        <span className="flex items-center gap-3 mb-5">
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
              choisi ? 'border-black bg-black text-white' : 'border-slate-300'
            }`}
            aria-hidden="true"
          >
            {choisi && <Check className="h-3 w-3" />}
          </span>
          <span className="text-xl font-bold text-black">{titre}</span>
        </span>
        {contenu}
      </button>
    )
  }

  const total = (montant: number, mensuel?: number) => (
    <div className="mt-auto pt-4">
      <div className="border-t border-slate-200 pt-4">
        <p className="text-sm text-gray-600">À payer maintenant</p>
        <p className="text-2xl font-bold text-black">{livraison.enCours ? 'Calcul…' : `${euros(montant)} HT`}</p>
        {/* Même hauteur dans les deux cartes, pour aligner les totaux. */}
        <p className="mt-1 min-h-6 text-base font-bold text-black">
          {mensuel !== undefined && (
            <>
              puis {mensuel.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} € HT/mois pendant{' '}
              {DUREE_MISE_A_DISPOSITION_MOIS} mois
            </>
          )}
        </p>
      </div>
    </div>
  )

  return (
    <>
      <SEOMeta
        title="Mode de règlement du totem"
        description="Choisissez entre l'acquisition et la mise à disposition de votre totem."
        url="/habillage-urbain/totems/mode-de-reglement"
        noIndex
      />
      <div className="bg-white min-h-screen pt-[var(--header-height)]">
        <ProgressSteps currentStep={3} />
        <section className="pt-8 pb-20 px-6">
          <div className="max-w-4xl mx-auto">
            <div className="mb-8">
              <Button variant="outline" onClick={() => navigate(commande.retour)}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Modifier ma commande
              </Button>
            </div>

            <h1 className="text-3xl md:text-4xl font-bold mb-3 text-black">Comment souhaitez-vous régler votre totem ?</h1>
            <p className="text-lg text-gray-600 mb-8">
              {commande.quantite} × {commande.produit}
            </p>

            <div role="radiogroup" aria-label="Mode de règlement" className="grid gap-4 md:grid-cols-2">
              {carte(
                'acquisition',
                'Acquisition',
                <>
                  <div className="space-y-2">
                    <Ligne
                      libelle={`Totem${commande.quantite > 1 ? `s (${commande.quantite})` : ''}`}
                      valeur={euros(totemsBrutHT)}
                    />
                    {remiseHT > 0 && (
                      <Ligne libelle={`Remise volume ${remiseLibelle}`} valeur={`− ${euros(remiseHT)}`} />
                    )}
                    {lignesCommunes}
                  </div>
                  {total(totalAcquisition)}
                </>,
              )}
              {carte(
                'mise-a-disposition',
                'Mise à disposition',
                <>
                  <div className="space-y-2">{lignesCommunes}</div>
                  {total(communAPayer, mensualite)}
                </>,
              )}
            </div>
            {nbLests === 0 && (
              <p className="text-sm text-gray-500 mt-3">
                Un lestage éventuel sera déterminé à l’étape de conformité au vent.
              </p>
            )}

            {tentative && !mode && (
              <p role="alert" className="text-sm text-red-700 mt-3">
                Choisissez un mode de règlement pour continuer.
              </p>
            )}

            <div className="mt-10 flex flex-wrap items-center justify-end gap-4 border-t border-slate-200 pt-8">
              <Button
                onClick={valider}
                size="lg"
                className="bg-black text-white hover:bg-gray-800"
              >
                Continuer vers le panier
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </div>
        </section>
      </div>
    </>
  )
}
