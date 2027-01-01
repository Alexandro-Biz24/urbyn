import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { SEOMeta } from '../../components/SEOMeta';
import { ProgressSteps } from '../../components/ProgressSteps';
import { Button } from '../../components/ui/button';
import { OptionCase } from '../../components/echafaudage/OptionCase';
import {
  POSES,
  TOILES,
  ecrireOptionsChiffrage,
  ecrireSelection,
  euros,
  fourchetteEuros,
  type OptionsChiffrage,
} from '../../lib/echafaudage';
import { metresCarres } from '../../lib/echafaudageModele';
import { useDevisEchafaudage } from '../../lib/useDevisEchafaudage';

// Options de la solution retenue sur l'estimation : les services d'abord, puis la
// synthèse chiffrée et, juste en dessous, la prise en charge globale qui fige le
// montant. Les montants sont recalculés par le serveur à chaque choix.

function Montant({ titre, valeur }: { titre: string; valeur: string }) {
  return (
    <div>
      <dt className="text-xs font-bold uppercase tracking-wide text-gray-500">{titre}</dt>
      <dd className="text-lg font-bold text-black mt-1">{valeur}</dd>
    </div>
  );
}

function Groupe({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t border-slate-200 pt-6">
      <legend className="sr-only">{titre}</legend>
      <p className="text-xl font-bold text-black mb-4" aria-hidden="true">
        {titre}
      </p>
      <div className="space-y-4">{children}</div>
    </fieldset>
  );
}

export function EchafaudageOptionsPage() {
  const navigate = useNavigate();
  const { retour, selection, setSelection, options, setOptions, devis, erreur, calcul } = useDevisEchafaudage();

  if (retour) return <Navigate to={retour} replace />;
  // La solution se retient sur l'estimation.
  if (selection.pose === null) return <Navigate to="/habillage-urbain/echafaudages/chiffrage" replace />;

  const rang = POSES.findIndex((p) => p.id === selection.pose) + 1;
  const pose = POSES[rang - 1];
  const toile = TOILES.find((t) => t.id === selection.toile)!;
  const solution = devis?.solutions[pose.id];

  const choisirOptions = (suivantes: OptionsChiffrage) => {
    setOptions(suivantes);
    ecrireOptionsChiffrage(suivantes);
  };
  const demanderEnseigne = (demandeEnseigne: boolean) => {
    const suivante = { ...selection, demandeEnseigne };
    setSelection(suivante);
    ecrireSelection(suivante);
  };

  const continuer = (taille?: 'lg') => (
    <Button
      onClick={() => navigate('/habillage-urbain/echafaudages/informations')}
      disabled={!devis || calcul || !!erreur}
      size={taille}
      className="bg-black text-white hover:bg-gray-800"
    >
      Continuer : informations complémentaires
      <ArrowRight className="w-4 h-4 ml-2" />
    </Button>
  );

  return (
    <>
      <SEOMeta title="Habillage d'échafaudage — Vos options" noIndex />
      <div className="bg-white min-h-screen pt-[var(--header-height)]">
        <ProgressSteps currentStep={3} />

        <section className="pt-8 pb-20 px-6">
          <div className="max-w-3xl mx-auto">
            <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
              <Button variant="outline" onClick={() => navigate('/habillage-urbain/echafaudages/chiffrage')}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Retour à l'estimation
              </Button>
              {continuer()}
            </div>

            <h1 className="text-3xl md:text-4xl font-bold mb-3 text-black">Vos options</h1>
            <p className="text-lg text-gray-600 mb-8 max-w-[65ch]">
              Complétez la solution retenue : les montants se mettent à jour. Hors taxes sauf mention.
            </p>

            {erreur && (
              <p role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                {erreur}
              </p>
            )}
            {!devis && !erreur && (
              <p className="flex items-center gap-3 text-gray-600">
                <Loader2 className="w-5 h-5 animate-spin" />
                Calcul de votre estimation…
              </p>
            )}

            {devis && solution && (
              <div className={calcul ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={calcul}>
                <div className="space-y-8">
                  <Groupe titre="Sur le dispositif">
                    {pose.id === 'sans-cadre' ? (
                      <>
                        <OptionCase
                          id="boisage"
                          titre="Option boisage"
                          detail={
                            devis.boisage.disponible
                              ? 'Lambourdes 30 × 70 : fourniture et livraison, pose comprise avec la toile.'
                              : `Indisponible : chaque pan doit mesurer ${devis.boisage.longueur_pan_max_m} m de longueur au plus (${devis.boisage.pans_trop_longs} ${devis.boisage.pans_trop_longs > 1 ? 'pans dépassent' : 'pan dépasse'} cette longueur).`
                          }
                          coche={solution.dispositif.boisage}
                          inactive={!devis.boisage.disponible}
                          onChange={(boisage) => choisirOptions({ ...options, boisage })}
                        />
                        <OptionCase
                          id="depose"
                          titre="Dépose de la toile"
                          detail="En fin d'utilisation. Décochez si vous la prenez en charge."
                          coche={solution.dispositif.depose}
                          onChange={(depose) => choisirOptions({ ...options, depose })}
                        />
                      </>
                    ) : (
                      <p className="text-sm text-gray-600">
                        La dépose du cadre et de la toile est comprise : un cadre posé doit être déposé.
                      </p>
                    )}
                  </Groupe>

                  <Groupe titre="Services Urbanize">
                    <OptionCase
                      id="enseigne"
                      titre={`Demande d'enseigne temporaire : ${
                        solution.accompagnement.enseigne_offerte
                          ? 'offerte'
                          : `${euros(devis.tarifs_options.demande_enseigne)} HT`
                      }`}
                      detail="Urbanize prépare et dépose le dossier auprès de la ville. Taxes et droits de la ville en sus."
                      coche={selection.demandeEnseigne}
                      onChange={demanderEnseigne}
                    />
                    {selection.demandeEnseigne && (
                      <p role="note" className="ml-7 rounded-lg bg-slate-50 p-3 text-sm text-black">
                        Nous reviendrons vers vous pour vous demander des informations complémentaires.
                      </p>
                    )}
                    <OptionCase
                      id="graphisme"
                      titre="Graphisme : conception, puis exécution"
                      detail="Prestation possible sur demande, définie avec vous et chiffrée à part."
                      coche={options.graphisme}
                      onChange={(graphisme) => choisirOptions({ ...options, graphisme })}
                    />
                    {options.graphisme && (
                      <p role="note" className="ml-7 rounded-lg bg-slate-50 p-3 text-sm text-black">
                        À l'étape suivante, vous pourrez décrire votre projet graphique et déposer les éléments
                        graphiques dont vous disposez.
                      </p>
                    )}
                  </Groupe>
                </div>

                <section aria-labelledby="titre-solution" className="rounded-xl border-2 border-black p-6 mt-10">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
                        Solution retenue : solution {rang}
                      </p>
                      <h2 id="titre-solution" className="text-xl font-bold text-black mt-1">
                        {pose.titre}
                      </h2>
                      <p className="text-sm text-gray-600 mt-1">
                        {toile.titre}
                        {selection.m1 ? ' M1' : ''} · {metresCarres(devis.geometrie.surface_m2)} de toile
                      </p>
                    </div>
                    <Button
                      variant="link"
                      onClick={() => navigate('/habillage-urbain/echafaudages/chiffrage')}
                      className="h-auto p-0 text-black underline"
                    >
                      Changer de solution
                    </Button>
                  </div>

                  {!options.priseEnChargeGlobale && !solution.total.ferme && (
                    <dl className="mt-5 grid gap-4 sm:grid-cols-3 border-t border-slate-200 pt-4" aria-live="polite">
                      <Montant
                        titre="Dispositif"
                        valeur={fourchetteEuros(
                          solution.dispositif.fourchette_basse,
                          solution.dispositif.fourchette_haute,
                        )}
                      />
                      <Montant titre="Accompagnement" valeur={`${euros(solution.estimation.accompagnement)} HT`} />
                      <Montant titre="Budget estimé" valeur={fourchetteEuros(solution.estimation.bas, solution.estimation.haut)} />
                    </dl>
                  )}

                  {solution.accompagnement.a_chiffrer.length > 0 && (
                    <p className="mt-4 text-xs text-gray-600">
                      En sus, à définir avec vous et chiffré à part :{' '}
                      {solution.accompagnement.a_chiffrer.join(', ').toLowerCase()}.
                    </p>
                  )}
                </section>

                {/* Juste sous le cadre : la prise en charge, qui transforme l'estimation en engagement. */}
                <div className="mt-6 space-y-4">
                  <OptionCase
                    id="prise-en-charge"
                    titre="Prise en charge globale par Urbanize"
                    detail={`Urbanize règle les fournisseurs et prestataires. Le montant n'est plus une fourchette : il devient ferme, au haut de celle-ci, avec des frais de gestion de ${Math.round(devis.frais_gestion * 100)} %.`}
                    coche={options.priseEnChargeGlobale}
                    onChange={(priseEnChargeGlobale) => choisirOptions({ ...options, priseEnChargeGlobale })}
                  />
                  <div aria-live="polite">
                    {options.priseEnChargeGlobale && solution.total.ferme && (
                      <div className="rounded-xl bg-black p-5 text-white">
                        <p className="text-sm font-bold">Engagement ferme</p>
                        <p className="text-2xl font-bold mt-1">{euros(solution.total.haut)} HT</p>
                        <p className="text-xs text-gray-300 mt-2">
                          Dispositif au haut de la fourchette, accompagnement et frais de gestion compris. Établi d'après
                          le tracé et les hauteurs saisis, sous réserve de repérage sur site.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-10 flex justify-end">{continuer('lg')}</div>

                <p className="mt-10 border-t border-slate-200 pt-4 text-xs text-gray-500">
                  Estimation indicative, sous réserve de repérage sur site. Non compris : note de calcul par un bureau
                  d'étude, taxes et droits de la ville, remplacement d'une toile dégradée.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
