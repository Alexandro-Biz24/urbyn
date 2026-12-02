import { createLucideIcon } from 'lucide-react';

// Icônes des produits du configurateur, dessinées pour représenter fidèlement
// l'objet : les icônes génériques de Lucide ne s'y prêtaient pas. Même gabarit
// que les icônes Lucide (24 × 24, trait arrondi), donc interchangeables avec elles.
// Le trait est épais (2,5) sur de petites tailles : peu de détails, formes ouvertes.

/** Mât : fût sur platine, terminé par un luminaire en crosse (support d'éclairage, de caméras, de câbles). */
export const MatIcon = createLucideIcon('Mat', [
  ['path', { d: 'M9 21h6', key: 'platine' }],
  ['path', { d: 'M12 21V6', key: 'fut' }],
  ['path', { d: 'M12 6c0-2 1.6-3 3.6-3H19', key: 'crosse' }],
  ['path', { d: 'M16.5 3h5l-1 2.8h-3z', key: 'luminaire' }],
]);

/** Palissade : lames jointives à tête pointue, maintenues par une lisse. */
export const PalissadeIcon = createLucideIcon('Palissade', [
  ['path', { d: 'M3.5 20V7l2.2-3 2.3 3v13', key: 'lame-1' }],
  ['path', { d: 'M9.5 20V7l2.5-3 2.5 3v13', key: 'lame-2' }],
  ['path', { d: 'M16 20V7l2.3-3L20.5 7v13', key: 'lame-3' }],
  ['path', { d: 'M3 12h18', key: 'lisse' }],
]);

/** Échafaudage : trois montants reliés par deux planchers, en deux travées. */
export const EchafaudageIcon = createLucideIcon('Echafaudage', [
  ['path', { d: 'M4 3v18', key: 'montant-1' }],
  ['path', { d: 'M12 3v18', key: 'montant-2' }],
  ['path', { d: 'M20 3v18', key: 'montant-3' }],
  ['path', { d: 'M4 9h16', key: 'plancher-1' }],
  ['path', { d: 'M4 15h16', key: 'plancher-2' }],
]);

/** Panneau de chantier : panneau d'affichage sur deux poteaux. */
export const PanneauChantierIcon = createLucideIcon('PanneauChantier', [
  ['rect', { x: '3', y: '3', width: '18', height: '12', rx: '1', key: 'panneau' }],
  ['path', { d: 'M8 15v6', key: 'poteau-1' }],
  ['path', { d: 'M16 15v6', key: 'poteau-2' }],
  ['path', { d: 'M7 8h10', key: 'ligne-1' }],
  ['path', { d: 'M7 11.5h6', key: 'ligne-2' }],
]);
