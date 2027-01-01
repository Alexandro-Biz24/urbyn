import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { ArrowRight, Check, Info, Loader2, Package, ShieldCheck, Truck } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { Checkbox } from '../../components/ui/checkbox'
import { Input } from '../../components/ui/input'
import { Label } from '../../components/ui/label'
import { ProgressSteps } from '../../components/ProgressSteps'
import { FicheTechniqueButton } from '../../components/FicheTechniqueButton'
import { ImageWithFallback } from '../../components/figma/ImageWithFallback'
import { DeliveryAddressForm, type DeliveryAddress } from '../../components/DeliveryAddressForm'
import { useAuth } from '../../context/AuthContext'
import {
  imgCaissonBois80,
  imgCaissonBois120,
  imgCaissonBois160,
  imgCaissonBois200,
  imgCaissonBoisVignette,
} from '../../assets/images'
import {
  fetchTotemBallasts,
  fetchTotemProductDetail,
  formatPrixFeuille,
  recevoirDevisTotem,
  type TotemDevisDemande,
  type TotemProductDetail,
} from '../../api/totem'
import {
  enregistrerConfigTotem,
  enregistrerContexteConformite,
  lireChoixConformite,
  lireConfigTotem,
} from '../../lib/totemConformite'
import { TOTEM_INSTALLATION_EUR, isTotemInstallationSelected } from '../../lib/massifShipping'
import {
  computeTotemPanelPrintPrice,
  formatPanelPriceEur,
} from '../../lib/totemPanelPrice'
import {
  extractNbPanneaux,
  maxPanelsForTotemQty,
} from '../../lib/totemPanels'
import {
  TOTEM_TRUCK_CAPACITY,
  computeTotemShipping,
  resolveTotemRoadDistanceKm,
} from '../../lib/totemShipping'
import {
  loyerSelonDuree,
  prixAchatSelonQuantite,
  totemVolumeDiscountBanner,
  totemVolumeDiscountPercentLabel,
  type TarifAchatTotem,
} from '../../lib/totemDiscount'
import { dureeEnJours, lirePeriodeLocation, moisDeLocation, periodeCoherente } from '../../lib/periodeLocation'
import { totemTransportSelected } from '../../lib/orderPricing'

const DEVIS_EN_ATTENTE = 'pendingTotemDevis'

const ADRESSE_VIDE: DeliveryAddress = {
  company: '',
  street: '',
  street2: '',
  postalCode: '',
  city: '',
  country: 'France',
  specialInstructions: '',
}

function adresseInitiale(): DeliveryAddress {
  try {
    const complete = localStorage.getItem('deliveryAddress')
    if (complete) {
      const addr = JSON.parse(complete)
      return {
        ...ADRESSE_VIDE,
        company: addr.company ?? '',
        street: addr.street ?? '',
        street2: addr.street2 ?? '',
        postalCode: addr.postalCode ?? '',
        city: addr.city ?? '',
        country: addr.country ?? 'France',
        specialInstructions: addr.specialInstructions ?? '',
        coordinates: addr.coordinates,
      }
    }
    const info = localStorage.getItem('deliveryInfo')
    if (info) {
      const addr = JSON.parse(info)
      return {
        ...ADRESSE_VIDE,
        postalCode: addr.postalCode ?? '',
        city: addr.city ?? '',
        country: addr.country ?? 'France',
      }
    }
  } catch {
    /* adresse précédente illisible */
  }
  return ADRESSE_VIDE
}

function euros(valeur: number): number {
  return Math.round(valeur * 100) / 100
}

type BrouillonDevis = TotemDevisDemande & { retour: string; expire: number }

let devisEnCours: Promise<{ email: string; number: string }> | null = null

const INSTALLATION_PRICE = TOTEM_INSTALLATION_EUR
const TAUX_ASSURANCE = 0.0012

function productImage(name: string): string {
  const n = name.toLowerCase()
  if (n.includes('200')) return imgCaissonBois200
  if (n.includes('160')) return imgCaissonBois160
  if (n.includes('120')) return imgCaissonBois120
  if (n.includes('80')) return imgCaissonBois80
  return imgCaissonBoisVignette
}

function installationServiceSelected(): boolean {
  try {
    const saved = sessionStorage.getItem('servicesSpecifiques')
    if (!saved) return false
    const parsed = JSON.parse(saved)
    if (Array.isArray(parsed)) return parsed.includes('installation')
    return Array.isArray(parsed.totem) && parsed.totem.includes('installation')
  } catch {
    return false
  }
}

export function TotemProductDetailPage() {
  const { offer = 'acquisition', productId } = useParams<{
    offer: string
    productId: string
  }>()
  const [searchParams] = useSearchParams()
  const familyId = searchParams.get('family')
  const navigate = useNavigate()
  const { isLoggedIn, openAuth } = useAuth()

  const [product, setProduct] = useState<TotemProductDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [quantity, setQuantity] = useState(1)
  // Saisie brute : le champ peut être vide le temps de taper une nouvelle quantité.
  const [quantityInput, setQuantityInput] = useState('1')
  useEffect(() => {
    setQuantityInput((saisie) => (parseInt(saisie, 10) === quantity ? saisie : String(quantity)))
  }, [quantity])
  const [panelsEnabled, setPanelsEnabled] = useState(false)
  const [panelsQuantity, setPanelsQuantity] = useState(1)
  const [panelsInputValue, setPanelsInputValue] = useState('1')
  const [installationEnabled, setInstallationEnabled] = useState(installationServiceSelected)
  const [conformiteRetenue, setConformiteRetenue] = useState(false)
  const [lestsParUnite, setLestsParUnite] = useState(0)
  const [prixLestHT, setPrixLestHT] = useState<number | null>(null)
  const [nomLest, setNomLest] = useState('Lest 25 kg')
  const configRestauree = useRef(false)
  const [adresse, setAdresse] = useState<DeliveryAddress>(adresseInitiale)
  const transportOn = totemTransportSelected()
  const [totemRoadKm, setTotemRoadKm] = useState<number | null>(null)
  const [envoi, setEnvoi] = useState<'idle' | 'en-cours' | 'envoye'>('idle')
  const [emailDevis, setEmailDevis] = useState<string | null>(null)
  const [numeroDevis, setNumeroDevis] = useState<string | null>(null)
  const [erreurDevis, setErreurDevis] = useState<string | null>(null)
  const envoiRef = useRef(false)

  useEffect(() => {
    const id = Number(productId)
    if (!Number.isFinite(id)) {
      setError('Produit invalide.')
      setLoading(false)
      return
    }
    const ici = `${window.location.pathname}${window.location.search}`
    const config = lireConfigTotem()
    if (config && config.productId === id && config.retour === ici) {
      setQuantity(config.quantity)
      setPanelsEnabled(config.panelsEnabled)
      setPanelsQuantity(config.panelsQuantity)
      setPanelsInputValue(String(config.panelsQuantity))
      configRestauree.current = true
    }
    const choix = lireChoixConformite()
    if (choix && choix.productId === id && choix.retour === ici) {
      setConformiteRetenue(choix.retenu)
      setLestsParUnite(choix.retenu ? choix.parUnite : 0)
      if (choix.prixUnitaire != null && choix.prixUnitaire > 0) setPrixLestHT(choix.prixUnitaire)
      if (choix.nom) setNomLest(choix.nom)
    }
    fetchTotemBallasts()
      .then((res) => {
        const lest = res.default_ballast
        if (!lest) return
        if (lest.price > 0) setPrixLestHT(lest.price)
        if (lest.product_name) setNomLest(lest.product_name)
      })
      .catch(() => {
        /* le prix reste celui déjà affiché, sinon la case attend la base */
      })
    let cancelled = false
    setLoading(true)
    fetchTotemProductDetail(id)
      .then((res) => {
        if (!cancelled) setProduct(res)
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Chargement impossible.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [productId])

  const panelsPerUnit = useMemo(
    () => extractNbPanneaux({ attributes: product?.attributes }),
    [product?.attributes],
  )

  const panelsMax = maxPanelsForTotemQty(quantity, panelsPerUnit)

  useEffect(() => {
    if (!panelsEnabled) return
    const newMax = maxPanelsForTotemQty(quantity, panelsPerUnit)
    if (configRestauree.current) {
      configRestauree.current = false
      setPanelsQuantity((actuelle) => Math.max(1, Math.min(newMax, actuelle)))
      return
    }
    setPanelsQuantity(newMax)
    setPanelsInputValue(String(newMax))
  }, [quantity, panelsEnabled, panelsPerUnit])

  const adressePrete = Boolean(adresse.postalCode.trim() && adresse.city.trim())
  const adresseComplete = adressePrete && Boolean(adresse.street.trim())
  const destLat = adresse.coordinates?.lat
  const destLng = adresse.coordinates?.lng

  useEffect(() => {
    if (!adressePrete) {
      setTotemRoadKm(null)
      return
    }
    let cancelled = false
    const destCoords =
      destLat != null && destLng != null ? { lat: destLat, lng: destLng } : null
    resolveTotemRoadDistanceKm({
      postalCode: adresse.postalCode,
      country: adresse.country || 'France',
      destCoords,
    }).then((km) => {
      if (!cancelled) setTotemRoadKm(km)
    })
    return () => {
      cancelled = true
    }
  }, [adressePrete, adresse.postalCode, adresse.country, destLat, destLng])

  const changerAdresse = (suivante: DeliveryAddress) => {
    setAdresse(suivante)
    try {
      localStorage.setItem('deliveryAddress', JSON.stringify(suivante))
      localStorage.setItem(
        'deliveryInfo',
        JSON.stringify({
          postalCode: suivante.postalCode,
          city: suivante.city,
          country: suivante.country,
        }),
      )
    } catch {
      /* stockage indisponible */
    }
  }

  const backToFamily = () => {
    if (familyId) {
      navigate(`/habillage-urbain/totems/${offer}/famille/${familyId}`)
    } else {
      navigate(`/habillage-urbain/totems/${offer}`)
    }
  }

  const panelUnitPrice = product ? computeTotemPanelPrintPrice(product) : 0
  const isLocation = offer.toLowerCase() === 'location'
  const periodeLocation = isLocation ? lirePeriodeLocation('totem') : {}
  const moisLocation = isLocation ? moisDeLocation(periodeLocation) : null
  const loyerUnitaire = isLocation ? loyerSelonDuree(product?.loyers, moisLocation) : null
  const achat =
    product != null &&
    !isLocation &&
    product.price_lt5 != null &&
    product.price_5 != null &&
    product.price_10 != null
  const tarifAchat: TarifAchatTotem | null = achat
    ? { lt5: product!.price_lt5!, mid: product!.price_5!, ge10: product!.price_10! }
    : null
  const prixUnitaire =
    loyerUnitaire != null
      ? loyerUnitaire
      : tarifAchat
        ? prixAchatSelonQuantite(tarifAchat, quantity)
        : product
          ? product.price * (1 - (quantity >= 10 ? 0.15 : quantity >= 5 ? 0.1 : 0))
          : 0
  const discountPctLabel = totemVolumeDiscountPercentLabel(quantity)
  const discountBanner = totemVolumeDiscountBanner(quantity)
  const totemsDevisHT =
    isLocation && loyerUnitaire != null && moisLocation
      ? loyerUnitaire * moisLocation * quantity
      : prixUnitaire * quantity
  const draftPanelsHT = panelsEnabled ? panelUnitPrice * panelsQuantity : 0
  const installFee = installationEnabled ? INSTALLATION_PRICE : 0

  const totemShipping = useMemo(
    () =>
      computeTotemShipping(
        quantity,
        adressePrete ? adresse.postalCode : null,
        adresse.country || 'France',
        totemRoadKm,
      ),
    [quantity, adressePrete, adresse.postalCode, adresse.country, totemRoadKm],
  )

  const shippingUnitaireHT = transportOn && adressePrete ? totemShipping.shippingTotal : 0
  const shippingHT = isLocation ? shippingUnitaireHT * 2 : shippingUnitaireHT
  const tarifAchatAssurance: TarifAchatTotem | null =
    product?.price_lt5 != null && product.price_5 != null && product.price_10 != null
      ? { lt5: product.price_lt5, mid: product.price_5, ge10: product.price_10 }
      : null
  const valeurMarchandeHT =
    isLocation && tarifAchatAssurance
      ? prixAchatSelonQuantite(tarifAchatAssurance, quantity) * quantity
      : 0
  const assuranceHT = isLocation ? euros(valeurMarchandeHT * TAUX_ASSURANCE) : 0
  const lestsQuantite = conformiteRetenue ? lestsParUnite * quantity : 0
  const lestsHT = prixLestHT != null ? lestsQuantite * prixLestHT : 0
  const totalDevisHT =
    totemsDevisHT + draftPanelsHT + installFee + shippingHT + assuranceHT + lestsHT

  const ouvrirConformite = () => {
    if (!product) return
    const retour = `${window.location.pathname}${window.location.search}`
    enregistrerConfigTotem({
      retour,
      productId: product.product_id,
      quantity,
      panelsEnabled,
      panelsQuantity,
    })
    enregistrerContexteConformite({
      retour,
      productId: product.product_id,
      productName: product.product_name,
      format: product.product_name.replace(/^totem\s+/i, ''),
      quantity,
      sku: product.client_sku,
    })
    try {
      localStorage.setItem('deliveryAddress', JSON.stringify(adresse))
      localStorage.setItem(
        'deliveryInfo',
        JSON.stringify({
          postalCode: adresse.postalCode,
          city: adresse.city,
          country: adresse.country,
        }),
      )
    } catch {
      /* stockage indisponible */
    }
    navigate('/habillage-urbain/totems/conformite')
  }

  const brouillonDevis = (): TotemDevisDemande | null => {
    if (!product || !adresseComplete) return null
    if (isLocation && (loyerUnitaire == null || !moisLocation || !periodeCoherente(periodeLocation))) return null
    if (lestsQuantite > 0 && prixLestHT == null) return null
    const label = product.product_name.replace(/^totem\s+/i, '')
    const description = [
      product.dimensions_label,
      product.panel_format ? `Format panneau ${product.panel_format}` : '',
    ]
      .filter(Boolean)
      .join(' · ')
    return {
      mode: isLocation ? 'location' : 'acquisition',
      produit: label,
      quantite: quantity,
      mois: isLocation ? moisLocation : null,
      loyer_mensuel_ht: isLocation ? euros(loyerUnitaire ?? 0) : null,
      debut:
        isLocation && periodeLocation.debut
          ? format(periodeLocation.debut, 'yyyy-MM-dd')
          : null,
      fin: isLocation && periodeLocation.fin ? format(periodeLocation.fin, 'yyyy-MM-dd') : null,
      jours: isLocation ? dureeEnJours(periodeLocation) : null,
      description: [
        description,
        isLocation
          ? `Location de ${moisLocation} mois. Loyer mensuel unitaire ${formatPrixFeuille(loyerUnitaire ?? 0)} € HT.`
          : '',
      ]
        .filter(Boolean)
        .join('<br />'),
      prix_unitaire_ht: isLocation
        ? euros((loyerUnitaire ?? 0) * (moisLocation ?? 1))
        : euros(prixUnitaire),
      panneaux: panelsEnabled,
      panneaux_quantite: panelsEnabled ? panelsQuantity : 0,
      panneaux_unitaire_ht: panelsEnabled ? euros(panelUnitPrice) : 0,
      panneau_format: product.panel_format || '',
      installation_ht: euros(installFee),
      livraison_ht: euros(shippingUnitaireHT),
      conformite: lestsQuantite > 0,
      lests_quantite: lestsQuantite,
      assurance_ht: assuranceHT,
      valeur_marchande_ht: euros(valeurMarchandeHT),
      adresse: {
        company: adresse.company ?? '',
        street: adresse.street,
        street2: adresse.street2,
        postalCode: adresse.postalCode,
        city: adresse.city,
        country: adresse.country,
        specialInstructions: adresse.specialInstructions,
      },
    }
  }

  const envoyerDevis = (demande: TotemDevisDemande) => {
    if (envoiRef.current) return
    envoiRef.current = true
    setEnvoi('en-cours')
    setErreurDevis(null)
    const tache = devisEnCours ?? recevoirDevisTotem(demande)
    devisEnCours = tache
    tache
      .then((resultat) => {
        sessionStorage.removeItem(DEVIS_EN_ATTENTE)
        setEmailDevis(resultat.email)
        setNumeroDevis(resultat.number)
        setEnvoi('envoye')
      })
      .catch((e: unknown) => {
        envoiRef.current = false
        setEnvoi('idle')
        setErreurDevis(
          e instanceof Error && e.message
            ? e.message
            : "L'envoi du devis a échoué. Réessayez dans un instant.",
        )
      })
      .finally(() => {
        if (devisEnCours === tache) devisEnCours = null
      })
  }

  useEffect(() => {
    if (!isLoggedIn) return
    const brut = sessionStorage.getItem(DEVIS_EN_ATTENTE)
    if (!brut && !devisEnCours) return
    if (brut) {
      let stocke: BrouillonDevis
      try {
        stocke = JSON.parse(brut) as BrouillonDevis
      } catch {
        sessionStorage.removeItem(DEVIS_EN_ATTENTE)
        return
      }
      if (stocke.expire < Date.now() || stocke.retour !== window.location.pathname) return
      sessionStorage.removeItem(DEVIS_EN_ATTENTE)
      const { expire: _expire, retour: _retour, ...demande } = stocke
      envoyerDevis(demande)
    }
  }, [isLoggedIn])

  const recevoirDevis = () => {
    if (envoi !== 'idle') return
    const demande = brouillonDevis()
    if (!demande) return
    if (!isLoggedIn) {
      const stocke: BrouillonDevis = {
        ...demande,
        retour: window.location.pathname,
        expire: Date.now() + 15 * 60 * 1000,
      }
      sessionStorage.setItem(DEVIS_EN_ATTENTE, JSON.stringify(stocke))
      openAuth('buyer', { mode: 'signup' })
      return
    }
    envoyerDevis(demande)
  }

  return (
    <div className="bg-white min-h-screen">
      <ProgressSteps currentStep={3} />
      <div className="max-w-6xl mx-auto pt-[var(--header-height)] px-4 pb-20">
        <div className="mb-8">
          <Button variant="outline" onClick={backToFamily} className="border border-black">
            ← Retour aux formats
          </Button>
        </div>

        {loading ? (
          <p className="text-gray-500">Chargement…</p>
        ) : error ? (
          <p className="text-red-600">{error}</p>
        ) : !product ? (
          <p className="text-gray-500">Produit introuvable.</p>
        ) : (
          <div>
            <div className="relative h-48 overflow-hidden bg-gray-100">
              <ImageWithFallback
                src={productImage(product.product_name)}
                alt={product.product_name}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="p-8">
              <div className="flex items-start justify-between gap-4 mb-2">
                <div>
                  <h1 className="text-3xl font-bold mb-2 text-black">
                    {product.product_name.replace(/^totem\s+/i, '')}
                  </h1>
                </div>
                <span className="bg-black text-white text-xs font-bold px-3 py-1 rounded-full capitalize">
                  {offer}
                </span>
              </div>

              <div className="grid md:grid-cols-2 gap-8 mt-6">
                {/* Gauche — infos dynamiques */}
                <div>
                  {product.description ? (
                    <div className="mb-6">
                      <p className="text-sm text-black leading-relaxed whitespace-pre-line">
                        {product.description}
                      </p>
                    </div>
                  ) : null}

                  <h4 className="font-bold mb-4 text-black text-xl">
                    Caractéristiques techniques
                  </h4>
                  <div className="space-y-3 mb-6">
                    {product.dimensions_label ? (
                      <div className="flex justify-between gap-4">
                        <span className="text-black font-bold">Dimensions:</span>
                        <span className="text-black text-right">{product.dimensions_label}</span>
                      </div>
                    ) : null}
                    {product.poids != null ? (
                      <div className="flex justify-between gap-4">
                        <span className="text-black font-bold">Poids:</span>
                        <span className="text-black">
                          {Number.isInteger(product.poids)
                            ? product.poids
                            : String(product.poids).replace('.', ',')}{' '}
                          kg
                        </span>
                      </div>
                    ) : null}
                    {product.footprint ? (
                      <div className="flex justify-between gap-4">
                        <span className="text-black font-bold">Encombrement au sol:</span>
                        <span className="text-black text-right">{product.footprint}</span>
                      </div>
                    ) : null}
                    {product.panel_format ? (
                      <div className="flex justify-between gap-4">
                        <span className="text-black font-bold">Format panneau:</span>
                        <span className="text-black text-right">{product.panel_format}</span>
                      </div>
                    ) : null}
                  </div>

                  {product.detail_bullets.length > 0 ? (
                    <div>
                      <h4 className="font-bold mb-3 text-black flex items-center gap-2">
                        <Check className="w-5 h-5" />
                        Détails
                      </h4>
                      <ul className="space-y-2">
                        {product.detail_bullets.map((feature) => (
                          <li
                            key={feature}
                            className="text-sm text-black flex items-start gap-2"
                          >
                            <span className="text-black mt-1">•</span>
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <FicheTechniqueButton
                    documentKey={product.fiche_document_key || product.product_name}
                    className="mt-6"
                  />

                  <Card className="mt-6 border border-gray-300 bg-gray-50">
                    <CardContent className="p-4">
                      <p className="text-black font-bold mb-3">Mise en conformité sécurité</p>
                      {conformiteRetenue ? (
                        <div className="w-full flex items-center justify-center gap-2 rounded-md border border-green-400 bg-green-50 text-green-800 text-sm py-2">
                          <ShieldCheck className="w-4 h-4" />
                          Conformité vent validée
                        </div>
                      ) : (
                        <Button
                          onClick={ouvrirConformite}
                          variant="outline"
                          className="w-full border border-orange-400 text-orange-700 hover:bg-orange-50 text-sm"
                          size="sm"
                        >
                          <ShieldCheck className="w-4 h-4 mr-2" />
                          Vérifier la conformité vent
                        </Button>
                      )}
                      {conformiteRetenue ? (
                        <button
                          type="button"
                          onClick={ouvrirConformite}
                          className="mt-2 text-xs text-gray-600 underline"
                        >
                          Refaire la vérification
                        </button>
                      ) : null}
                    </CardContent>
                  </Card>

                  <Card className="mt-4 border border-gray-300 bg-white">
                    <CardContent className="p-4 space-y-1 text-sm text-black">
                      <p className="font-bold">{nomLest}</p>
                      <div className="flex justify-between gap-4">
                        <span>Lests</span>
                        <span className="font-bold">{lestsQuantite}</span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span>Prix unitaire</span>
                        <span className="font-bold">
                          {prixLestHT != null ? `${formatPrixFeuille(prixLestHT)} € HT` : '—'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span>Prix total</span>
                        <span className="font-bold">{formatPrixFeuille(lestsHT)} € HT</span>
                      </div>
                    </CardContent>
                  </Card>

                  {isLocation ? (
                    <Card className="mt-4 border border-gray-300 bg-gray-50">
                      <CardContent className="p-4">
                        <p className="text-black font-bold">Assurance détérioration</p>
                        <p className="text-xs text-gray-600 mt-1">
                          Obligatoire. 0,12 % de la valeur d&apos;achat des totems loués
                          {valeurMarchandeHT > 0
                            ? ` (${formatPrixFeuille(valeurMarchandeHT)} € HT)`
                            : ''}
                          .
                        </p>
                        <p className="text-sm font-bold text-black mt-2">
                          {formatPrixFeuille(assuranceHT)} € HT
                        </p>
                      </CardContent>
                    </Card>
                  ) : null}
                </div>

                {/* Droite — configuration / panier */}
                <div className="space-y-6">
                  <h4 className="font-bold text-black text-xl">Configuration</h4>

                  <div>
                    <Label className="text-black font-bold mb-2 block">Quantité</Label>
                    <Input
                      type="number"
                      min="1"
                      inputMode="numeric"
                      value={quantityInput}
                      onChange={(e) => {
                        const saisie = e.target.value
                        setQuantityInput(saisie)
                        const valeur = parseInt(saisie, 10)
                        if (Number.isFinite(valeur) && valeur >= 1) setQuantity(valeur)
                      }}
                      onBlur={() => setQuantityInput(String(quantity))}
                      className="border border-gray-300 text-black"
                    />
                    {isLocation ? (
                      <div className="mt-2 text-xs p-2 rounded border-2 border-blue-200 bg-blue-50 text-black">
                        <Info className="w-3 h-3 inline mr-1" />
                        {moisLocation && periodeLocation.debut && periodeLocation.fin ? (
                          <>
                            Du {format(periodeLocation.debut, 'd MMMM yyyy', { locale: fr })} au{' '}
                            {format(periodeLocation.fin, 'd MMMM yyyy', { locale: fr })} · {moisLocation} mois
                            {moisLocation > 13 ? ' (tarif 13 mois et plus)' : ''}
                          </>
                        ) : (
                          <>Choisissez la date de livraison et la date d&apos;enlèvement à l&apos;étape services.</>
                        )}
                      </div>
                    ) : (
                      <div
                        className={`mt-2 text-xs p-2 rounded border-2 ${
                          discountBanner.applied
                            ? 'bg-green-50 border-green-500 text-green-900'
                            : 'bg-blue-50 border-blue-200 text-black'
                        }`}
                      >
                        <Info className="w-3 h-3 inline mr-1" />
                        {discountBanner.applied ? (
                          <strong>{discountBanner.message}</strong>
                        ) : (
                          <>{discountBanner.message}</>
                        )}
                      </div>
                    )}
                    {isLocation && loyerUnitaire != null && moisLocation ? (
                      <p className="mt-3 text-sm font-bold text-black">
                        {formatPrixFeuille(loyerUnitaire)} € HT / mois / totem
                        <span className="block font-medium">
                          {formatPrixFeuille(loyerUnitaire * quantity)} € HT / mois pour {quantity} totem
                          {quantity > 1 ? 's' : ''}
                        </span>
                        <span className="block mt-1 text-base">
                          {formatPrixFeuille(totemsDevisHT)} € HT pour {moisLocation} mois et{' '}
                          {quantity} {quantity > 1 ? 'totems' : 'totem'}
                        </span>
                      </p>
                    ) : null}
                    {tarifAchat ? (
                      <p className="mt-3 text-sm font-bold text-black">
                        {formatPrixFeuille(prixUnitaire)} € HT / totem
                        {discountPctLabel ? (
                          <span className="ml-2 font-medium text-green-800">{discountPctLabel}</span>
                        ) : null}
                      </p>
                    ) : null}
                  </div>

                  <Card className="border border-gray-300 bg-gray-50">
                    <CardContent className="p-4">
                      <div className="flex items-start gap-3 mb-3">
                        <Checkbox
                          id="panels"
                          checked={panelsEnabled}
                          onCheckedChange={(checked) => {
                            setPanelsEnabled(checked as boolean)
                            if (checked) {
                              setPanelsQuantity(panelsMax)
                              setPanelsInputValue(String(panelsMax))
                            }
                          }}
                          className="mt-1"
                        />
                        <div className="flex-1">
                          <Label
                            htmlFor="panels"
                            className="text-black font-bold cursor-pointer flex items-center gap-2"
                          >
                            Panneaux imprimés laminé anti-UV dibond 3mm
                            <Package className="w-4 h-4" />
                          </Label>
                          <p className="text-xs text-black mt-1">
                            Panneaux personnalisés format{' '}
                            {product.panel_format || 'selon modèle'}
                          </p>
                          <p className="text-sm font-bold text-black mt-2">
                            {formatPanelPriceEur(computeTotemPanelPrintPrice(product))}€ HT par
                            panneau
                          </p>
                        </div>
                      </div>

                      {panelsEnabled ? (
                        <div className="mt-3 pl-7">
                          <Label className="text-black text-sm mb-2 block">
                            Nombre de panneaux (max {panelsMax})
                          </Label>
                          <Input
                            type="number"
                            min="1"
                            max={panelsMax}
                            value={panelsInputValue}
                            onChange={(e) => {
                              setPanelsInputValue(e.target.value)
                              const value = parseInt(e.target.value)
                              if (!isNaN(value)) {
                                setPanelsQuantity(Math.max(1, Math.min(panelsMax, value)))
                              }
                            }}
                            onBlur={() => {
                              const clamped = Math.max(
                                1,
                                Math.min(panelsMax, panelsQuantity),
                              )
                              setPanelsQuantity(clamped)
                              setPanelsInputValue(String(clamped))
                            }}
                            className="border border-gray-300 text-black"
                          />
                          <p className="text-xs text-black mt-2">
                            <Info className="w-3 h-3 inline mr-1" />
                            Maximum {panelsPerUnit}{' '}
                            {panelsPerUnit > 1 ? 'panneaux' : 'panneau'} par totem — Impression UV
                            haute qualité
                          </p>
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>

                  <div className="p-3">
                    <p className="text-sm text-black">
                      <Info className="w-4 h-4 inline mr-1" />
                      <strong>Totems livrés déjà montés, prêts à l'emploi</strong>
                    </p>
                  </div>

                  {totemShipping.trucksCount > 0 ? (
                    <Card className="border border-blue-200 bg-blue-50/50">
                      <CardContent className="p-4">
                        <h4 className="font-bold text-black text-sm mb-2 flex items-center gap-2">
                          <Truck className="w-4 h-4 text-blue-700" />
                          Remplissage camion — totems
                        </h4>
                        <p className="text-[11px] text-gray-600 mb-3">
                          {quantity} {quantity > 1 ? 'totems' : 'totem'} · max {TOTEM_TRUCK_CAPACITY} / camion.
                        </p>
                        <div className="space-y-2">
                          {totemShipping.truckFills.map((pct, i) => {
                            const fill = Math.round(pct)
                            return (
                              <div key={i} className="space-y-1">
                                <div className="flex justify-between text-[10px] font-bold uppercase text-black">
                                  <span>
                                    Camion {i + 1}
                                    {totemShipping.trucksCount > 1
                                      ? ` / ${totemShipping.trucksCount}`
                                      : ''}
                                    {totemShipping.truckLoads[i] != null
                                      ? ` · ${totemShipping.truckLoads[i]}/${TOTEM_TRUCK_CAPACITY}`
                                      : ''}
                                  </span>
                                  <span
                                    className={
                                      fill >= 95 ? 'text-emerald-600' : 'text-gray-500'
                                    }
                                  >
                                    {fill}%
                                  </span>
                                </div>
                                <div className="h-2 bg-blue-100 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      fill >= 95 ? 'bg-emerald-500' : 'bg-blue-500'
                                    }`}
                                    style={{ width: `${Math.min(100, fill)}%` }}
                                  />
                                </div>
                              </div>
                            )
                          })}
                        </div>
                        {totemShipping.truckFills.length > 0 &&
                        totemShipping.truckFills[totemShipping.truckFills.length - 1] < 90 ? (
                          <p className="text-[11px] text-blue-800 bg-white/70 border border-blue-200 rounded-lg p-2 mt-3">
                            <Info className="w-3 h-3 inline mr-1" />
                            Dernier camion à{' '}
                            <strong>
                              {Math.round(
                                totemShipping.truckFills[totemShipping.truckFills.length - 1],
                              )}
                              %
                            </strong>
                            . Ajoutez des totems pour optimiser le transport.
                          </p>
                        ) : null}
                        {transportOn && !adressePrete ? (
                          <p className="text-[11px] text-amber-700 mt-2">
                            Renseignez le code postal et la ville pour calculer la livraison.
                          </p>
                        ) : null}
                      </CardContent>
                    </Card>
                  ) : null}

                  <DeliveryAddressForm address={adresse} onChange={changerAdresse} />
                  {transportOn && adressePrete ? (
                    <p className="text-sm text-black">
                      {isLocation ? (
                        <>
                          Livraison : <strong>{formatPrixFeuille(shippingUnitaireHT)} € HT</strong>
                          {' · '}
                          Reprise : <strong>{formatPrixFeuille(shippingUnitaireHT)} € HT</strong>
                        </>
                      ) : (
                        <>
                          Frais de livraison : <strong>{formatPrixFeuille(shippingHT)} € HT</strong>
                        </>
                      )}
                    </p>
                  ) : null}

                  <Card className="border border-gray-300 bg-gray-50">
                    <CardContent className="p-4">
                      {installationEnabled ? (
                        <>
                          <div className="flex items-start justify-between gap-3 mb-3">
                            <div>
                              <p className="text-black font-bold">Installation complète</p>
                            </div>
                            <span className="text-[11px] font-semibold bg-black text-white px-2.5 py-1 rounded-full shrink-0">
                              Sélectionnée
                            </span>
                          </div>
                          <p className="text-xs text-gray-600 mb-2">
                            Choix fait à l&apos;étape services — non modifiable ici.
                          </p>
                          <div>
                            <p className="text-xs text-black mb-2">
                              <strong>L&apos;installation complète comprend :</strong>
                            </p>
                            <ul className="text-xs text-black space-y-1 ml-4">
                              <li>
                                • <strong>Pilotage / Scénographie :</strong> établissement des plans
                                d&apos;intervention, coordination des intervenants, suivi de chantier
                              </li>
                              <li>
                                • <strong>Installation :</strong> mise en place, nivellement,
                                fixation sécurisée et tests de stabilité
                              </li>
                            </ul>
                          </div>
                        </>
                      ) : (
                        <p className="text-sm text-gray-600">
                          Installation non sélectionnée à l&apos;étape services. Pour l&apos;ajouter,
                          revenez aux services totem.
                        </p>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="border border-black">
                    <CardContent className="p-4 space-y-1 text-sm text-black">
                      <div className="flex justify-between gap-4">
                        <span>{isLocation ? 'Location' : 'Totems'}</span>
                        <span className="font-bold">{formatPrixFeuille(totemsDevisHT)} € HT</span>
                      </div>
                      {panelsEnabled ? (
                        <div className="flex justify-between gap-4">
                          <span>Panneaux</span>
                          <span className="font-bold">{formatPrixFeuille(draftPanelsHT)} € HT</span>
                        </div>
                      ) : null}
                      {installFee > 0 ? (
                        <div className="flex justify-between gap-4">
                          <span>Installation</span>
                          <span className="font-bold">{formatPrixFeuille(installFee)} € HT</span>
                        </div>
                      ) : null}
                      {transportOn ? (
                        <div className="flex justify-between gap-4">
                          <span>{isLocation ? 'Livraison et reprise' : 'Livraison'}</span>
                          <span className="font-bold">
                            {adressePrete ? `${formatPrixFeuille(shippingHT)} € HT` : '—'}
                          </span>
                        </div>
                      ) : null}
                      {lestsHT > 0 ? (
                        <div className="flex justify-between gap-4">
                          <span>Mise en conformité</span>
                          <span className="font-bold">{formatPrixFeuille(lestsHT)} € HT</span>
                        </div>
                      ) : null}
                      {isLocation ? (
                        <div className="flex justify-between gap-4">
                          <span>Assurance détérioration</span>
                          <span className="font-bold">{formatPrixFeuille(assuranceHT)} € HT</span>
                        </div>
                      ) : null}
                      <div className="flex justify-between gap-4 border-t border-gray-200 pt-2 text-base">
                        <span className="font-bold">Total</span>
                        <span className="font-bold">{formatPrixFeuille(totalDevisHT)} € HT</span>
                      </div>
                    </CardContent>
                  </Card>

                  {!adresseComplete ? (
                    <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-center">
                      Renseignez l&apos;adresse de livraison complète pour recevoir le devis.
                    </p>
                  ) : null}
                  {isLocation && loyerUnitaire == null ? (
                    <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-center">
                      Choisissez une période de location à partir d&apos;aujourd&apos;hui, avec un enlèvement le même jour ou après la livraison.
                    </p>
                  ) : null}
                  {erreurDevis ? (
                    <p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                      {erreurDevis}
                    </p>
                  ) : null}
                  {envoi === 'envoye' && emailDevis ? (
                    <p className="text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
                      Devis {numeroDevis ? `${numeroDevis} ` : ''}envoyé à {emailDevis}. Le lien de paiement
                      est dans l&apos;email.
                    </p>
                  ) : null}

                  <Button
                    onClick={recevoirDevis}
                    disabled={
                      !adresseComplete ||
                      envoi !== 'idle' ||
                      (isLocation && (loyerUnitaire == null || !periodeCoherente(periodeLocation))) ||
                      (lestsQuantite > 0 && prixLestHT == null)
                    }
                    className="w-full bg-black hover:bg-gray-800 text-white py-6 text-lg disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {envoi === 'en-cours' ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : null}
                    {envoi === 'envoye' ? 'Devis envoyé' : 'Recevoir mon devis'}
                    {envoi === 'idle' ? <ArrowRight className="w-5 h-5 ml-2" /> : null}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
