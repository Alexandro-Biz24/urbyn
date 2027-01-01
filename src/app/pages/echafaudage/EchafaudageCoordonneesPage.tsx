import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Loader2 } from 'lucide-react';
import { SEOMeta } from '../../components/SEOMeta';
import { ProgressSteps } from '../../components/ProgressSteps';
import { Button } from '../../components/ui/button';
import { CHANTIER_VIDE, CONTACT_VIDE, ChampsCoordonnees, Obligatoire } from '../../components/ChampsCoordonnees';
import { recevoirOffreEchafaudage, type OffreEchafaudageDemande } from '../../api/echafaudage';
import { fetchAccountProfile } from '../../api/orders';
import { ApiError } from '../../api/client';
import type { PatioChantier, PatioContact } from '../../api/ombrage';
import { useAuth } from '../../context/AuthContext';
import { POSES, TOILES } from '../../lib/echafaudage';
import { useDepotEchafaudage } from '../../lib/echafaudageDepot';
import { metresCarres } from '../../lib/echafaudageModele';
import { useDevisEchafaudage } from '../../lib/useDevisEchafaudage';
import { resumeHabillage } from '../../lib/echafaudagePieds';

const OFFRE_EN_ATTENTE = 'pendingEchafaudageDevis';

// Dernière étape du parcours échafaudage : les coordonnées du client et
// l'adresse du chantier, pour établir le devis officiel.

export function EchafaudageCoordonneesPage() {
  const navigate = useNavigate();
  const { isLoggedIn, session, openAuth } = useAuth();
  const { retour, selection, options, description, pieds, devis, erreur } = useDevisEchafaudage();
  const { descriptionProjet } = useDepotEchafaudage();

  const [contact, setContact] = useState<PatioContact>(CONTACT_VIDE);
  const [chantier, setChantier] = useState<PatioChantier>(CHANTIER_VIDE);
  const [envoi, setEnvoi] = useState<'idle' | 'en-cours' | 'envoye'>('idle');
  const [erreurEnvoi, setErreurEnvoi] = useState<string | null>(null);
  const [dossier, setDossier] = useState('');

  const envoyerOffre = async (demande: OffreEchafaudageDemande) => {
    setEnvoi('en-cours');
    setErreurEnvoi(null);
    try {
      const resultat = await recevoirOffreEchafaudage(demande);
      setDossier(resultat.dossier || resultat.number);
      setEnvoi('envoye');
      window.scrollTo({ top: 0 });
    } catch (e) {
      setEnvoi('idle');
      setErreurEnvoi(
        e instanceof ApiError && e.message
          ? e.message
          : "L'envoi du devis a échoué. Réessayez, ou écrivez-nous à info@urbanize.site.",
      );
    }
  };

  useEffect(() => {
    if (!isLoggedIn || !session) return;
    const paysParCode: Record<string, string> = {
      FR: 'France',
      BE: 'Belgique',
      LU: 'Luxembourg',
      DE: 'Allemagne',
      CH: 'Suisse',
      IT: 'Italie',
      MC: 'Monaco',
      AD: 'Andorre',
      ES: 'Espagne',
    };
    setContact((actuel) => ({
      ...actuel,
      prenom: actuel.prenom || session.first_name || '',
      nom: actuel.nom || session.last_name || '',
      email: actuel.email || session.email || '',
      telephone: actuel.telephone || session.mobile_phone || session.fixe_phone || '',
    }));
    let annule = false;
    fetchAccountProfile()
      .then((profil) => {
        if (annule) return;
        setContact((actuel) => ({
          ...actuel,
          prenom: actuel.prenom || profil.first_name || '',
          nom: actuel.nom || profil.last_name || '',
          email: actuel.email || profil.email || '',
          telephone: actuel.telephone || profil.mobile_phone || profil.fixe_phone || '',
          societe: actuel.societe || profil.company_name || '',
        }));
        const adresse = profil.addresses.find((item) => item.is_primary) || profil.addresses[0];
        if (!adresse) return;
        setChantier((actuel) => ({
          adresse: actuel.adresse || adresse.street || '',
          complement: actuel.complement,
          code_postal: actuel.code_postal || adresse.zip_code || '',
          ville: actuel.ville || adresse.city || '',
          pays: actuel.adresse ? actuel.pays : paysParCode[(adresse.country_code || '').toUpperCase()] || actuel.pays,
        }));
      })
      .catch(() => {
        /* le compte reste utilisable même si le profil ne se charge pas */
      });
    return () => {
      annule = true;
    };
  }, [isLoggedIn, session]);

  useEffect(() => {
    if (!isLoggedIn) return;
    const brut = sessionStorage.getItem(OFFRE_EN_ATTENTE);
    if (!brut) return;
    sessionStorage.removeItem(OFFRE_EN_ATTENTE);
    try {
      const stocke = JSON.parse(brut) as OffreEchafaudageDemande & { expire: number };
      if (stocke.expire < Date.now()) return;
      const { expire: _expire, ...demande } = stocke;
      void envoyerOffre(demande);
    } catch {
      /* brouillon illisible */
    }
  }, [isLoggedIn]);

  if (retour) return <Navigate to={retour} replace />;
  // La solution se retient sur l'estimation, une fois les deux solutions chiffrées lues.
  if (selection.pose === null) return <Navigate to="/habillage-urbain/echafaudages/chiffrage" replace />;

  const pose =POSES.find((p) => p.id === selection.pose)!;
  const toile = TOILES.find((t) => t.id === selection.toile)!;
  const solution = devis?.solutions[pose.id];

  const demandeOffre = (): OffreEchafaudageDemande | null => {
    if (!description || selection.pose === null) return null;
    const morceaux = [
      pose.titre,
      `${toile.titre}${selection.m1 ? ' M1' : ''}`,
      devis ? `${metresCarres(devis.geometrie.surface_m2)}, ${devis.geometrie.nb_pans} pan${devis.geometrie.nb_pans > 1 ? 's' : ''}` : '',
      pose.id === 'sans-cadre'
        ? options.depose
          ? 'Dépose de la toile comprise'
          : 'Sans dépose de la toile'
        : 'Cadre déporté et dépose compris',
      options.boisage && pose.id === 'sans-cadre' ? 'Lambourdes' : '',
      selection.demandeEnseigne ? "Demande d'enseigne temporaire" : '',
      options.graphisme ? 'Graphisme à chiffrer à part' : '',
      descriptionProjet.trim(),
    ].filter(Boolean);
    return {
      ...description,
      solution: selection.pose,
      titre: '',
      description: morceaux.join('<br />'),
      adresse: {
        street: chantier.adresse,
        street2: chantier.complement,
        postalCode: chantier.code_postal,
        city: chantier.ville,
        country: chantier.pays || 'France',
        specialInstructions: contact.message,
      },
    };
  };

  const envoyer = async (event: React.FormEvent) => {
    event.preventDefault();
    const demande = demandeOffre();
    if (!demande) return;
    if (!isLoggedIn) {
      sessionStorage.setItem(
        OFFRE_EN_ATTENTE,
        JSON.stringify({ ...demande, expire: Date.now() + 15 * 60 * 1000 }),
      );
      openAuth('buyer', { mode: 'signup' });
      return;
    }
    await envoyerOffre(demande);
  };

  return (
    <>
      <SEOMeta title="Habillage d'échafaudage — Vos coordonnées" noIndex />
      <div className="bg-white min-h-screen pt-[var(--header-height)]">
        <ProgressSteps currentStep={4} />

        <section className="pt-8 pb-20 px-6">
          <div className="max-w-3xl mx-auto">
            {envoi === 'envoye' ? (
              <div className="flex items-start gap-4 rounded-xl bg-gray-50 p-6 md:p-8" role="status">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black">
                  <Check className="h-5 w-5 text-white" />
                </span>
                <div>
                  <h1 className="text-2xl font-bold text-black">Votre devis est envoyé</h1>
                  <p className="text-gray-600 mt-2">
                    Le devis de l'offre retenue est parti à l'adresse de votre compte.
                    {dossier ? ` Dossier ${dossier}.` : ''}
                  </p>
                  <p className="text-sm text-gray-600 mt-2">
                    Chantier : {chantier.adresse}
                    {chantier.complement ? `, ${chantier.complement}` : ''}, {chantier.code_postal} {chantier.ville}
                    {chantier.pays !== 'France' ? `, ${chantier.pays}` : ''}.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="mb-8">
                  <Button variant="outline" onClick={() => navigate('/habillage-urbain/echafaudages/informations')}>
                    <ArrowLeft className="w-4 h-4 mr-2" />
                    Retour aux informations
                  </Button>
                </div>

                <h1 className="text-3xl md:text-4xl font-bold mb-3 text-black">Vos coordonnées et le chantier</h1>
                <p className="text-lg text-gray-600 mb-8 max-w-[65ch]">
                  Le devis reprend l'offre que vous avez retenue. Il est envoyé à l'email de votre compte.
                </p>

                <div className="rounded-lg bg-slate-50 p-5 mb-8 text-sm text-black">
                  <p className="font-bold">Votre projet</p>
                  <ul className="mt-2 space-y-1">
                    <li>• {pose.titre}</li>
                    <li>
                      • {toile.titre}
                      {selection.m1 ? ' M1' : ''}
                      {devis ? `, ${metresCarres(devis.geometrie.surface_m2)}` : ''}
                    </li>
                    {solution && (
                      <>
                        {pose.id === 'sans-cadre' && (
                          <li>• {solution.dispositif.depose ? 'Dépose de la toile comprise' : 'Sans dépose de la toile'}</li>
                        )}
                        {solution.dispositif.boisage && <li>• Boisage</li>}
                        {solution.total.ferme && <li>• Prise en charge globale par Urbanize</li>}
                        {selection.demandeEnseigne && <li>• Demande d'enseigne temporaire</li>}
                        {resumeHabillage(pieds) && <li>• Habillage des pieds, à définir avec vous : {resumeHabillage(pieds)}</li>}
                        {solution.accompagnement.a_chiffrer.length > 0 && (
                          <li>• À définir avec vous : {solution.accompagnement.a_chiffrer.join(', ').toLowerCase()}</li>
                        )}
                      </>
                    )}
                  </ul>
                  {erreur && <p role="alert" className="mt-2 text-red-800">{erreur}</p>}
                </div>

                <p className="text-xs text-gray-500 mb-4">
                  <Obligatoire /> Champs obligatoires
                </p>

                <form onSubmit={envoyer} className="space-y-8">
                  <ChampsCoordonnees
                    contact={contact}
                    setContact={setContact}
                    chantier={chantier}
                    setChantier={setChantier}
                    placeholderMessage="Date souhaitée, échafaudeur, contraintes d'accès…"
                  />

                  {erreurEnvoi && (
                    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                      {erreurEnvoi}
                    </p>
                  )}
                  <Button type="submit" disabled={envoi === 'en-cours' || !devis} className="bg-black text-white hover:bg-gray-800" size="lg">
                    {envoi === 'en-cours' && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Recevoir mon devis
                  </Button>
                </form>
              </>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
