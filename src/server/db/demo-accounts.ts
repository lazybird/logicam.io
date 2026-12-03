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

export const DEMO_USERS: DemoUser[] = [
  {
    role: 'SUPER_ADMIN',
    org: null,
    firstName: 'Super',
    lastName: 'Admin Démo',
    rawPhone: '+221770000000',
    phone: '+221 77 000 00 00',
    email: 'super.admin@demo.invalid',
    badge: 'SUPER ADMIN [DÉMO]',
  },
  {
    role: 'ORG_ADMIN',
    org: 'sahel',
    firstName: 'Admin',
    lastName: 'Démo Sahel',
    rawPhone: '+221770000001',
    phone: '+221 77 000 00 01',
    email: 'admin.sahel@demo.invalid',
    badge: 'ADMIN SAHEL [DÉMO]',
  },
  {
    role: 'ORG_ADMIN',
    org: 'dakar',
    firstName: 'Admin',
    lastName: 'Démo Dakar',
    rawPhone: '+221770000002',
    phone: '+221 77 000 00 02',
    email: 'admin.dakar@demo.invalid',
    badge: 'ADMIN DAKAR [DÉMO]',
  },
  {
    role: 'MEMBER',
    org: 'sahel',
    teamName: 'Terrain',
    firstName: 'Agent',
    lastName: 'Terrain Démo',
    rawPhone: '+221770000003',
    phone: '+221 77 000 00 03',
    email: 'terrain.sahel@demo.invalid',
    badge: 'TERRAIN SAHEL [DÉMO]',
  },
];
