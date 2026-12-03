/**
 * Données de démonstration 100 % fictives (aucune donnée client réelle).
 * Partagées entre le seed et l'endpoint GET /api/auth/demo-accounts
 * afin qu'elles ne puissent pas diverger.
 *
 * Utilisées uniquement quand DEMO_MODE=true (ou NODE_ENV=demo).
 */
import type { UserRole } from '../../shared/types.js';

export type DemoOrgKey = 'sahel' | 'dakar';

export const DEMO_ORGS: Record<DemoOrgKey, { name: string; slug: string }> = {
  sahel: { name: 'DÉMO TRANSPORTS SAHEL', slug: 'demo-transports-sahel' },
  dakar: { name: 'DÉMO LOGISTIQUE DAKAR', slug: 'demo-logistique-dakar' },
};

export interface DemoUser {
  role: UserRole;
  /** null = SUPER_ADMIN sans organisation */
  org: DemoOrgKey | null;
  /** Nom de l'équipe (MEMBER uniquement) */
  teamName?: string;
  firstName: string;
  lastName: string;
  /** Numéro fictif au format brut (utilisé pour la connexion) */
  rawPhone: string;
  /** Numéro fictif formaté pour l'affichage */
  phone: string;
  email: string;
  badge: string;
}

/**
 * Un SEUL compte démo : SUPER_ADMIN.
 * C'est le rôle le plus complet pour une démo : accès à toutes les pages
 * (flotte, attelages, maintenance, équipes, membres, administration) et
 * sélecteur d'organisations pour basculer entre les deux flottes de démo.
 */
export const DEMO_USERS: DemoUser[] = [
  {
    role: 'SUPER_ADMIN',
    org: null,
    firstName: 'Super',
    lastName: 'Admin Démo',
    rawPhone: '+221****0000',
    phone: '+221 77 000 00 00',
    email: 'super.admin@demo.invalid',
    badge: 'SUPER ADMIN [DÉMO]',
  },
];
