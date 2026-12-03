import { db } from './index.js';
import { users } from './schema.js';
import { hashPin, normalizePhone, validateNewPin } from '../auth/pin.js';

/**
 * Amorçage du premier SUPER_ADMIN en production (sans données de démonstration).
 *
 * Si la table users est vide ET que BOOTSTRAP_ADMIN_PHONE / BOOTSTRAP_ADMIN_PIN
 * sont définis, crée un unique compte SUPER_ADMIN. Sinon, ne fait rien.
 * Le PIN est soumis aux mêmes règles que toute création de compte (4 chiffres, non trivial).
 * À retirer des variables d'environnement une fois le compte créé.
 */
export async function ensureBootstrapAdmin(): Promise<void> {
  const phoneRaw = process.env.BOOTSTRAP_ADMIN_PHONE?.trim();
  const pin = process.env.BOOTSTRAP_ADMIN_PIN?.trim();
  if (!phoneRaw || !pin) return;

  const existing = await db.select({ id: users.id }).from(users).limit(1);
  if (existing.length > 0) return;

  const pinError = validateNewPin(pin);
  if (pinError) {
    console.error(`⚠️ BOOTSTRAP_ADMIN_PIN refusé : ${pinError}`);
    return;
  }

  await db.insert(users).values({
    organizationId: null,
    phone: normalizePhone(phoneRaw),
    email: process.env.BOOTSTRAP_ADMIN_EMAIL?.trim() || null,
    pinHash: hashPin(pin),
    firstName: process.env.BOOTSTRAP_ADMIN_FIRST_NAME?.trim() || 'Super',
    lastName: process.env.BOOTSTRAP_ADMIN_LAST_NAME?.trim() || 'Admin',
    role: 'SUPER_ADMIN',
    status: 'active',
  });
  console.log('🔐 Compte SUPER_ADMIN initial créé (BOOTSTRAP_ADMIN_*). Retirez ces variables.');
}
