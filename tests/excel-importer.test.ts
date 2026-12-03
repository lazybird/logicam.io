import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { parseTrucksExcelFile } from '../src/server/services/excelImporter.js';

/**
 * Génère un classeur 100 % fictif (aucun fichier client versionné ni requis).
 * Colonnes : N° | TRANSPORTEURS | TRACTEUR | REMORQUE | TYPE DE CAMION
 */
async function buildFictitiousWorkbook(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Flotte');
  sheet.addRow(['N°', 'TRANSPORTEURS', 'TRACTEUR', 'REMORQUE', 'TYPE DE CAMION']);
  for (let i = 1; i <= 10; i++) {
    sheet.addRow([i, 'DÉMO TRANSPORTS A', `DEMO-T-${100 + i}`, `DEMO-R-${200 + i}`, 'BENNE']);
  }
  for (let i = 11; i <= 14; i++) {
    sheet.addRow([i, 'DÉMO LOGISTIQUE B', `DEMO-T-${100 + i}`, `DEMO-R-${200 + i}`, 'CITERNE']);
  }
  // Ligne vide : doit être ignorée
  sheet.addRow([]);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

describe('Excel Importer (fictitious fleet workbook)', () => {
  it('extracts all truck combinations from a Buffer (HTTP upload path)', async () => {
    const rows = await parseTrucksExcelFile(await buildFictitiousWorkbook());

    expect(rows.length).toBe(14);
    expect(rows[0]).toEqual({
      orderNumber: '#ORD-0001',
      organizationName: 'DÉMO TRANSPORTS A',
      tractorPlate: 'DEMO-T-101',
      trailerPlate: 'DEMO-R-201',
      trailerType: 'BENNE',
    });

    const orgs = new Set(rows.map((r) => r.organizationName));
    expect(orgs.has('DÉMO TRANSPORTS A')).toBe(true);
    expect(orgs.has('DÉMO LOGISTIQUE B')).toBe(true);
    expect(rows.filter((r) => r.organizationName === 'DÉMO TRANSPORTS A').length).toBe(10);
    expect(rows.filter((r) => r.organizationName === 'DÉMO LOGISTIQUE B').length).toBe(4);
  });

  it('supports parsing from a file path', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const tmp = path.join(os.tmpdir(), `demo-fleet-${Date.now()}.xlsx`);
    fs.writeFileSync(tmp, await buildFictitiousWorkbook());
    try {
      const rows = await parseTrucksExcelFile(tmp);
      expect(rows.length).toBe(14);
      expect(rows[0].orderNumber).toBe('#ORD-0001');
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  });
});
