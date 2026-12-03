import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { eq, and } from 'drizzle-orm';
import { db, pool } from './index.js';
import { ensureSchema } from './migrate.js';
import {
  organizations,
  teams,
  teamCapabilities,
  teamPreferences,
  users,
  tractors,
  trailers,
  couplings,
  breakdownCategories,
  garages,
  drivers,
} from './schema.js';
import { hashPin, normalizePhone } from '../auth/pin.js';
import type { VehicleStatus, TrailerType } from '../../shared/types.js';
import { DEFAULT_INCIDENT_CATALOG } from '../../shared/incident-catalog.js';
import { isDemoMode, getDemoPin } from '../config.js';
import {
  DEMO_ORGS,
  DEMO_TEAM_CAPABILITIES,
  DEMO_TEAM_NAME,
  DEMO_USERS,
  type DemoOrgKey,
} from './demo-accounts.js';

/**
 * Synchronise l'équipe et les comptes de démonstration sur une base déjà initialisée
 * (ex: rétrogradation du compte démo sans avoir à purger toute la base).
 */
async function syncDemoAccounts(existingOrgs: Array<{ id: string; slug: string }>): Promise<void> {
  const orgByKey: Partial<Record<DemoOrgKey, string>> = {};
  for (const [key, orgDef] of Object.entries(DEMO_ORGS) as Array<[DemoOrgKey, { slug: string }]>) {
    const found = existingOrgs.find((o) => o.slug === orgDef.slug);
    if (found) orgByKey[key] = found.id;
  }

  const sahelOrgId = orgByKey.sahel;
  if (!sahelOrgId) return;

  // S'assurer que l'équipe Démo existe avec exactement DEMO_TEAM_CAPABILITIES
  let [demoTeam] = await db
    .select()
    .from(teams)
    .where(and(eq(teams.organizationId, sahelOrgId), eq(teams.name, DEMO_TEAM_NAME)))
    .limit(1);

  if (!demoTeam) {
    [demoTeam] = await db
      .insert(teams)
      .values({
        organizationId: sahelOrgId,
        name: DEMO_TEAM_NAME,
        description: 'Accès démonstration interactif sans droits destructeurs',
      })
      .returning();

    await db.insert(teamPreferences).values([
      { teamId: demoTeam.id, preferenceKey: 'default_view', preferenceValue: 'dashboard' },
      { teamId: demoTeam.id, preferenceKey: 'menu:excluded_items', preferenceValue: '["settings"]' },
    ]);
  }

  await db.delete(teamCapabilities).where(eq(teamCapabilities.teamId, demoTeam.id));
  for (const cap of DEMO_TEAM_CAPABILITIES) {
    await db.insert(teamCapabilities).values({ teamId: demoTeam.id, capability: cap });
  }

  // Mettre à jour chaque utilisateur démo existant (rôle, org, équipe, profil)
  for (const demoUser of DEMO_USERS) {
    const normalizedPhone = normalizePhone(demoUser.rawPhone);
    const targetOrgId = demoUser.org ? orgByKey[demoUser.org] ?? null : null;
    const targetTeamId = demoUser.teamName === DEMO_TEAM_NAME ? demoTeam.id : null;

    await db
      .update(users)
      .set({
        role: demoUser.role,
        organizationId: targetOrgId,
        teamId: targetTeamId,
        firstName: demoUser.firstName,
        lastName: demoUser.lastName,
        email: demoUser.email,
      })
      .where(eq(users.phone, normalizedPhone));
  }
}

/**
 * Seed de démonstration (données 100 % fictives).
 * Ne s'exécute QUE si DEMO_MODE=true ou NODE_ENV=demo : en production,
 * la base ne reçoit jamais de comptes ni de flotte factices.
 */
export async function ensureSeedData(): Promise<void> {
  if (!isDemoMode()) {
    console.log('ℹ️ Seed de démonstration désactivé (DEMO_MODE != true). Aucune donnée fictive insérée.');
    return;
  }

  // S'assurer que le schéma de tables existe
  await ensureSchema();

  // 1. Vérification d'idempotence : s'il existe déjà des organisations, vérifier
  // qu'elles correspondent bien aux orgs de démo fictives (et pas à d'anciennes données réelles).
  const existingOrgs = await db.select().from(organizations);
  const demoSlugs = new Set(Object.values(DEMO_ORGS).map((o) => o.slug));
  const hasNonDemoOrg = existingOrgs.some((o) => !demoSlugs.has(o.slug));

  if (process.env.RESET_DEMO_DB === 'true' || hasNonDemoOrg) {
    console.log(
      hasNonDemoOrg
        ? '🧹 Données non-démo détectées en mode DEMO_MODE : purge complète et re-seed fictif...'
        : '🧹 RESET_DEMO_DB=true détecté (DEMO_MODE actif) : purge complète des tables avant re-seed...'
    );
    await pool.query(`
      TRUNCATE TABLE
        sessions,
        incidents,
        couplings,
        drivers,
        tractors,
        trailers,
        garages,
        breakdown_categories,
        team_preferences,
        team_capabilities,
        users,
        teams,
        organizations
      RESTART IDENTITY CASCADE
    `);
  } else if (existingOrgs.length > 0) {
    await syncDemoAccounts(existingOrgs);
    console.log(`ℹ️ Base de données déjà initialisée (${existingOrgs.length} organisations de démo trouvées). Comptes démo synchronisés.`);
    return;
  }

  console.log('🌱 Démarrage de l’initialisation des données de démonstration fictives (Demo Seed)...');

  // 2. Création des Organisations fictives
  const [sahelTrans] = await db
    .insert(organizations)
    .values({ ...DEMO_ORGS.sahel, subscriptionStatus: 'active' })
    .returning();

  const [dakarLogistics] = await db
    .insert(organizations)
    .values({ ...DEMO_ORGS.dakar, subscriptionStatus: 'active' })
    .returning();

  // 3. Configuration des Équipes pour chaque organisation
  const teamConfigs = [
    {
      name: DEMO_TEAM_NAME,
      description: 'Accès démonstration interactif sans droits destructeurs',
      capabilities: [...DEMO_TEAM_CAPABILITIES],
      preferences: {
        default_view: 'dashboard',
        'menu:excluded_items': '["settings"]',
      },
    },
    {
      name: 'Exploitation',
      description: 'Gestion quotidienne des plannings, attelages et mouvements',
      capabilities: [
        'fleet:read',
        'fleet:manage',
        'fleet:import',
        'couplings:change',
        'incidents:create',
        'incidents:read',
      ],
      preferences: {
        default_view: 'dashboard',
        'menu:excluded_items': '[]',
      },
    },
    {
      name: 'Maintenance',
      description: 'Suivi des révisions mécaniques, pannes et ateliers',
      capabilities: [
        'fleet:read',
        'incidents:create',
        'incidents:read',
        'incidents:manage',
        'settings:manage',
      ],
      preferences: {
        default_view: 'incidents',
        'menu:excluded_items': '["couplings"]',
      },
    },
    {
      name: 'Terrain',
      description: 'Opérateurs de parc, conducteurs et contrôle physique',
      capabilities: [
        'fleet:read',
        'couplings:change',
        'incidents:create',
        'incidents:read',
      ],
      preferences: {
        default_view: 'fleet',
        'menu:excluded_items': '["members", "settings"]',
      },
    },
  ];

  const sahelTeams: Record<string, string> = {};

  for (const org of [sahelTrans, dakarLogistics]) {
    for (const conf of teamConfigs) {
      const [insertedTeam] = await db
        .insert(teams)
        .values({
          organizationId: org.id,
          name: conf.name,
          description: conf.description,
        })
        .returning();

      if (org.id === sahelTrans.id) {
        sahelTeams[conf.name] = insertedTeam.id;
      }

      // Insertion des capabilities
      for (const cap of conf.capabilities) {
        await db.insert(teamCapabilities).values({
          teamId: insertedTeam.id,
          capability: cap,
        });
      }

      // Insertion des préférences
      for (const [key, val] of Object.entries(conf.preferences)) {
        await db.insert(teamPreferences).values({
          teamId: insertedTeam.id,
          preferenceKey: key,
          preferenceValue: val,
        });
      }
    }
  }

  // 4. Utilisateurs de démonstration (PIN = DEMO_PIN, 1234 par défaut — mode démo uniquement)
  const demoPinHash = hashPin(getDemoPin());
  const orgIds: Record<DemoOrgKey, string> = { sahel: sahelTrans.id, dakar: dakarLogistics.id };

  for (const demoUser of DEMO_USERS) {
    await db.insert(users).values({
      organizationId: demoUser.org ? orgIds[demoUser.org] : null,
      teamId: demoUser.teamName && demoUser.org === 'sahel' ? sahelTeams[demoUser.teamName] : undefined,
      phone: normalizePhone(demoUser.rawPhone),
      email: demoUser.email,
      pinHash: demoPinHash,
      firstName: demoUser.firstName,
      lastName: demoUser.lastName,
      role: demoUser.role,
      status: 'active',
    });
  }

  // 5. Catégories de pannes & Sujets de maintenance par défaut (Référentiel complet)
  const defaultGarages = [
    { name: 'Atelier Démo Bel-Air', location: 'Zone Industrielle Bel-Air, Dakar', contactPhone: '+221770001111' },
    { name: 'Garage Démo Diamniadio', location: 'Pôle Urbain Diamniadio', contactPhone: '+221770002222' },
  ];

  for (const org of [sahelTrans, dakarLogistics]) {
    for (const cat of DEFAULT_INCIDENT_CATALOG) {
      await db.insert(breakdownCategories).values({
        organizationId: org.id,
        name: cat.name,
        code: cat.code,
        severity: cat.severity,
        categoryType: cat.categoryType,
        description: cat.description,
      });
    }

    for (const gar of defaultGarages) {
      await db.insert(garages).values({
        organizationId: org.id,
        name: gar.name,
        location: gar.location,
        contactPhone: gar.contactPhone,
      });
    }
  }

  // 6. Flotte fictive de démonstration (12 ensembles pour Démo Transports Sahel + 8 pour Démo Logistique Dakar)
  const mockVehicles = [
    // Flotte Démo Transports Sahel (12 ensembles)
    { org: sahelTrans, prefix: 'ST', count: 12, brands: ['MERCEDES ACTROS', 'MAN TGX', 'VOLVO FH16'] },
    // Flotte Démo Logistique Dakar (8 ensembles)
    { org: dakarLogistics, prefix: 'DL', count: 8, brands: ['SCANIA R500', 'RENAULT T-HIGH'] },
  ];

  let orderIndex = 1;

  for (const fleetConfig of mockVehicles) {
    console.log(`🚛 Création de ${fleetConfig.count} ensembles fictifs pour ${fleetConfig.org.name}...`);

    for (let i = 1; i <= fleetConfig.count; i++) {
      const tractorPlate = `DEMO-${fleetConfig.prefix}-${String(100 + i)}`;
      const trailerPlate = `DEMO-REM-${fleetConfig.prefix}-${String(200 + i)}`;
      const brand = fleetConfig.brands[(i - 1) % fleetConfig.brands.length];
      const trailerType: TrailerType = i % 3 === 0 ? 'PLATEAU' : i % 3 === 1 ? 'BENNE' : 'CITERNE';

      // Statuts variés : quelques pannes et maintenances pour avoir des KPIs réalistes
      let vehicleStatus: VehicleStatus = 'in_service';
      if (i === 3) vehicleStatus = 'breakdown';
      else if (i === 7) vehicleStatus = 'maintenance';

      const mileageKm = 45000 + (i * 12500);
      const nextOilChangeKm = mileageKm + 10000;

      // 1. Tracteur
      const [insertedTractor] = await db
        .insert(tractors)
        .values({
          organizationId: fleetConfig.org.id,
          plateNumber: tractorPlate,
          brandModel: brand,
          status: vehicleStatus,
          mileageKm,
          nextOilChangeKm,
        })
        .returning();

      // 2. Remorque
      const [insertedTrailer] = await db
        .insert(trailers)
        .values({
          organizationId: fleetConfig.org.id,
          plateNumber: trailerPlate,
          trailerType,
          status: vehicleStatus,
        })
        .returning();

      // 3. Chauffeur
      const driverFullName = `Conducteur Test ${fleetConfig.prefix}-${String(i).padStart(2, '0')}`;
      const [insertedDriver] = await db
        .insert(drivers)
        .values({
          organizationId: fleetConfig.org.id,
          fullName: driverFullName,
          status: 'active',
        })
        .returning();

      // 4. Attelage actif
      await db.insert(couplings).values({
        organizationId: fleetConfig.org.id,
        orderNumber: `#ORD-DEMO-${String(orderIndex).padStart(4, '0')}`,
        tractorId: insertedTractor.id,
        trailerId: insertedTrailer.id,
        isActive: true,
        driverId: insertedDriver.id,
        driverName: driverFullName,
      });

      orderIndex++;
    }
  }

  console.log('✅ Demo Seed LogiCam terminé avec succès.');
}

// Exécution directe en CLI
if (process.argv[1]?.includes('seed')) {
  ensureSeedData()
    .then(() => {
      console.log('Seed terminé avec succès.');
      return pool.end();
    })
    .catch((err) => {
      console.error('Erreur lors du seed :', err);
      process.exit(1);
    });
}
