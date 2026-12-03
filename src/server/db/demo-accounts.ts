/**
 * Données de démonstration 100 % fictives (aucune donnée client réelle).
 * Partagées entre le seed et l'endpoint GET /api/auth/demo-accounts
 * afin qu'elles ne puissent pas diverger.
 *
 * Utilisées uniquement quand DEMO_MODE=true (ou NODE_ENV=demo).
 */
import type { Capability, UserRole } from '../../shared/types.js';

export type DemoOrgKey = 'sahel' | 'dakar';

export const DEMO_ORGS: Record<DemoOrgKey, { name: string; slug: string }> = {
  sahel: { name: 'DÉMO TRANSPORTS SAHEL', slug: 'demo-transports-sahel' },
  dakar: { name: 'DÉMO LOGISTIQUE DAKAR', slug: 'demo-logistique-dakar' },
};

export const DEMO_TEAM_NAME = 'Démo';

/**
 * Capabilities accordées au compte démo : lecture + parcours métier interactifs
 * (déclaration/suivi de pannes, modification d'attelages), sans aucune action
 * destructive (pas de gestion/import de flotte, pas de gestion des membres ni
 * des paramètres, pas d'accès SUPER_ADMIN).
 */
export const DEMO_TEAM_CAPABILITIES: readonly Capability[] = [
  'fleet:read',
  'incidents:read',
  'incidents:create',
  'incidents:manage',
  'couplings:change',
  'members:read',
] as const;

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
 * Un SEUL compte démo : MEMBER rattaché à l'équipe « Démo » de DÉMO TRANSPORTS SAHEL.
 * Permet d'explorer l'application et de tester les parcours métier sans pouvoir
 * altérer la structure du parc, des utilisateurs ou des organisations.
 */
export const DEMO_USERS: DemoUser[] = [
  {
    role: 'MEMBER',
    org: 'sahel',
    teamName: DEMO_TEAM_NAME,
    firstName: 'Compte',
    lastName: 'Démo',
    rawPhone: '+221****0000',
    phone: '+221 77 000 00 00',
    email: 'demo@demo.invalid',
    badge: 'DÉMO',
  },
];
