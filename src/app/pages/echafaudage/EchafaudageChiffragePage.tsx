import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import { SEOMeta } from '../../components/SEOMeta';
import { ProgressSteps } from '../../components/ProgressSteps';
import { Button } from '../../components/ui/button';
import type { DevisEchafaudage, SolutionChiffree } from '../../api/echafaudage';
import {
  POSES,
  TOILES,
  ecrireSelection,
  euros,
  fourchetteEuros,
  type PoseId,
} from '../../lib/echafaudage';
import { metres, metresCarres } from '../../lib/echafaudageModele';
import { useDevisEchafaudage } from '../../lib/useDevisEchafaudage';
import { resumeHabillage } from '../../lib/echafaudagePieds';

// Chiffrage en deux parties : la fourchette du prix coûtant du dispositif, puis
// les prestations d'Urbanize. Les deux solutions de pose sont présentées côte à
// côte ; le montant est calculé par le serveur. Les options se choisissent à la
// page suivante, sur la solution retenue.

function Rubrique({ numero, titre, children }: { numero?: number; titre: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-slate-200 pt-4 space-y-2">
      <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500">
        {numero ? `${numero}. ` : ''}
        {titre}
      </h3>
      {children}
    </div>
  );
}

function Colonne({
  pose,
  rang,
  solution,
  devis,
  retenue,
  demandeEnseigne,
  onRetenir,
}: {
  pose: PoseId;
  rang: number;
  solution: SolutionChiffree;
  devis: DevisEchafaudage;
  retenue: boolean;
  demandeEnseigne: boolean;
  onRetenir: () => void;
}) {
  const modele = POSES.find((p) => p.id === pose)!;
  const { dispositif, accompagnement, devis_urbanize, total } = solution;
  return (
    <section
      aria-labelledby={`titre-${pose}`}
      className={`flex flex-col gap-4 rounded-xl border-2 p-6 ${retenue ? 'border-black' : 'border-slate-200'}`}
    >
      <header>
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Solution {rang}</p>
        <h2 id={`titre-${pose}`} className="text-xl font-bold text-black mt-1">
          {modele.titre}
        </h2>
        <p className="text-sm text-gray-600 mt-1">{modele.description}</p>
        {modele.avertissement && <p className="text-xs text-gray-600 mt-1">{modele.avertissement}</p>}
      </header>

      <Rubrique numero={1} titre="Coût estimé du dispositif">
        <p className="text-2xl font-bold text-black" aria-live="polite">
          {fourchetteEuros(dispositif.fourchette_basse, dispositif.fourchette_haute)}
        </p>
        <p className="text-xs text-gray-600">
          Fourchette du dispositif,{' '}
          {devis_urbanize.comprend_dispositif ? 'réglé par Urbanize.' : 'réglé en direct auprès des fournisseurs.'}
        </p>

        <div className="pt-2 text-xs text-gray-600">
          <p className="font-bold text-black">La fourchette comprend :</p>
          <ul className="mt-1 space-y-0.5">
            {dispositif.comprend.map((element) => (
              <li key={element}>• {element}</li>
            ))}
          </ul>
        </div>
      </Rubrique>

      <Rubrique numero={2} titre="Accompagnement Urbanize">
        <p className="text-2xl font-bold text-black" aria-live="polite">
          {euros(accompagnement.total)} HT
        </p>
        <p className="text-xs text-gray-600">
          Établi d'après le coût estimé du dispositif : du repérage à la réception de l'installation.
        </p>
        {demandeEnseigne && accompagnement.enseigne_offerte && (
          <p className="text-sm font-bold text-emerald-800">
            Demande d'enseigne temporaire offerte ({euros(devis.tarifs_options.demande_enseigne)} HT)
          </p>
        )}
        {accompagnement.a_chiffrer.length > 0 && (
          <p className="text-xs text-gray-600">
            En sus, à définir avec vous et chiffré à part : {accompagnement.a_chiffrer.join(', ').toLowerCase()}.
          </p>
        )}
      </Rubrique>

      <div className="mt-auto space-y-3 border-t-2 border-black pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <span className="text-sm font-bold text-black">Budget estimé, les deux parties</span>
          <span className="text-lg font-bold text-black">{fourchetteEuros(total.bas, total.haut)}</span>
        </div>
        <Button
          type="button"
          variant={retenue ? 'default' : 'outline'}
          aria-pressed={retenue}
          onClick={onRetenir}
          className={`w-full ${retenue ? 'bg-black text-white hover:bg-gray-800' : ''}`}
        >
          {retenue && <Check className="w-4 h-4 mr-2" />}
          {retenue ? 'Solution retenue' : 'Retenir cette solution'}
        </Button>
      </div>
    </section>
  );
}

export function EchafaudageChiffragePage() {
  const navigate = useNavigate();
  // Cette page compare des fourchettes : la prise en charge globale, qui fige le
  // montant, ne joue qu'à partir de la page des options.
  const { retour, selection, setSelection, pieds, devis, erreur, calcul } = useDevisEchafaudage({ sansPriseEnCharge: true });
  const [tentative, setTentative] = useState(false);

  if (retour) return <Navigate to={retour} replace />;

  const choisirSelection = (modification: Partial<typeof selection>) => {
    const suivante = { ...selection, ...modification };
    setSelection(suivante);
    ecrireSelection(suivante);
  };

  const poursuivre = () => {
    if (selection.pose !== null) {
      navigate('/habillage-urbain/echafaudages/options');
      return;
    }
    setTentative(true);
    document.getElementById('solutions')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  const continuer = (taille?: 'lg') => (
    <Button
      onClick={poursuivre}
      disabled={!devis || calcul || !!erreur}
      size={taille}
      className="bg-black text-white hover:bg-gray-800"
    >
      Continuer : mes options
      <ArrowRight className="w-4 h-4 ml-2" />
    </Button>
  );

  const toile = TOILES.find((t) => t.id === selection.toile)!;
  const g = devis?.geometrie;

  return (
    <>
      <SEOMeta title="Habillage d'échafaudage — Chiffrage" noIndex />
      <div className="bg-white min-h-screen pt-[var(--header-height)]">
        <ProgressSteps currentStep={3} />

        <section className="pt-8 pb-20 px-6">
          <div className="max-w-5xl mx-auto">
            <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
              <Button variant="outline" onClick={() => navigate(`/habillage-urbain/echafaudages/${pieds ? 'pieds' : 'description'}`)}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                {pieds ? 'Les pieds' : 'Votre échafaudage'}
              </Button>
              {continuer()}
            </div>

            <h1 className="text-3xl md:text-4xl font-bold mb-3 text-black">Votre estimation</h1>
            <p className="text-lg text-gray-600 mb-3 max-w-[70ch]">
              Deux solutions, une pour chaque mode de pose. Chacune se lit en deux parties : le coût estimé du
              dispositif, puis l'accompagnement d'Urbanize. Montants hors taxes sauf mention, à titre indicatif.
            </p>
            {g && (
              <p className="text-sm text-black mb-8">
                <span className="font-bold">{toile.titre}{selection.m1 ? ' M1' : ''}</span> · {metresCarres(g.surface_m2)} de
                toile · {metres(g.lineaire_m)} de linéaire · {g.nb_pans} pan{g.nb_pans > 1 ? 's' : ''}
                {g.nb_toiles > 1 ? ` · ${g.nb_toiles} toiles séparées` : ''}
              </p>
            )}
            {resumeHabillage(pieds) && (
              <p className="-mt-6 mb-8 text-sm text-gray-700">
                Habillage des pieds ({resumeHabillage(pieds)}) : non compris dans ces montants, à définir avec vous.
              </p>
            )}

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

            {devis && (
              <div className={calcul ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={calcul}>
                {/* La marge de défilement dégage l'en-tête et la barre d'étapes. */}
                <div id="solutions" className="scroll-mt-52">
                  {tentative && selection.pose === null && (
                    <p role="alert" className="mb-4 text-sm font-bold text-red-700">
                      Retenez l'une des deux solutions pour continuer.
                    </p>
                  )}
                  <div className="grid md:grid-cols-2 gap-6">
                    {POSES.map((p, i) => (
                      <Colonne
                        key={p.id}
                        pose={p.id}
                        rang={i + 1}
                        solution={devis.solutions[p.id]}
                        devis={devis}
                        retenue={selection.pose === p.id}
                        demandeEnseigne={selection.demandeEnseigne}
                        onRetenir={() => choisirSelection({ pose: p.id })}
                      />
                    ))}
                  </div>
                </div>

                {selection.toile === 'pleine' && (
                  <p className="mt-6 rounded-lg bg-slate-50 p-4 text-sm text-black">
                    Toile pleine : il faudra vérifier avec l'échafaudeur que la note de calcul au vent intègre une
                    bâche pleine.
                  </p>
                )}

                <div className="border-t border-slate-200 pt-8 mt-10 flex flex-wrap items-center justify-between gap-6">
                  <div className="max-w-[60ch]">
                    <h2 className="text-xl font-bold text-black">Étape suivante : vos options</h2>
                    <p className="text-sm text-gray-600 mt-1">
                      {selection.pose === null
                        ? 'Retenez l’une des deux solutions, puis complétez-la avec vos options.'
                        : `Solution retenue : ${POSES.find((p) => p.id === selection.pose)?.titre}. Complétez-la avec vos options.`}
                    </p>
                  </div>
                  {continuer('lg')}
                </div>

                <aside
                  aria-label="Réserves sur le chiffrage"
                  className="mt-12 border-t border-slate-200 pt-4 space-y-1 text-xs text-gray-500 max-w-[90ch]"
                >
                  <p>
                    Estimation indicative, sous réserve de repérage sur site : elle est établie d'après le tracé et les
                    hauteurs saisis, les travées affichées n'étant pas représentatives de l'échafaudage réel.
                  </p>
                  <p>
                    Le coût du dispositif dépend des tarifs des fournisseurs et prestataires ; la livraison d'un cadre
                    dépend aussi du lieu du chantier.
                  </p>
                  <p>
                    Non compris : note de calcul par un bureau d'étude, taxes et droits de la ville, remplacement d'une
                    toile dégradée.
                  </p>
                </aside>
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
