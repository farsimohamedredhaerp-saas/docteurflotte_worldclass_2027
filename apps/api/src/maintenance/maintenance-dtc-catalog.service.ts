import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface MatchedPartStock {
  partNumber: string;
  designation: string;
  category: string;
  quantityInStock: number;
  unitCostDzd: number;
}

export interface DtcDiagnosisItem {
  code: string;
  titleFr: string;
  severity: 'CRITICAL_IMMOBILIZATION' | 'PROACTIVE_WARNING' | 'INFO';
  subsystem: string;
  recommendedAction: string;
  probableCauses: string[];
  matchedParts: MatchedPartStock[];
}

interface CatalogRule {
  titleFr: string;
  severity: DtcDiagnosisItem['severity'];
  subsystem: string;
  recommendedAction: string;
  probableCauses: string[];
  searchKeywords: string[];
}

const DTC_CATALOG: Record<string, CatalogRule> = {
  P0087: {
    titleFr: 'Pression rampe d?injection (Common Rail) trop basse',
    severity: 'CRITICAL_IMMOBILIZATION',
    subsystem: 'FUEL_SYSTEM',
    recommendedAction: 'Immobiliser sous 48h : contr?ler colmatage filtre gazole, r?gulateur de pression et retour injecteurs.',
    probableCauses: ['Filtre ? carburant colmat?', 'R?gulateur de pression HP d?faillant', 'Prise d?air circuit basse pression'],
    searchKeywords: ['carburant', 'gazole', 'filtre', 'inject'],
  },
  P0133: {
    titleFr: 'R?ponse lente sonde ? oxyg?ne (Lambda amont)',
    severity: 'PROACTIVE_WARNING',
    subsystem: 'ENGINE',
    recommendedAction: 'Contr?ler sonde Lambda et encrassement admission/EGR au prochain passage atelier.',
    probableCauses: ['Sonde Lambda encrass?e', 'Fuite ?chappement amont'],
    searchKeywords: ['sonde', 'filtre'],
  },
  P0299: {
    titleFr: 'Sous-alimentation pression de suralimentation turbo',
    severity: 'PROACTIVE_WARNING',
    subsystem: 'ENGINE',
    recommendedAction: 'Inspecter durites d??changeur air/air, g?om?trie variable turbo et filtre ? air.',
    probableCauses: ['Durite intercooler fissur?e', '?lectrovanne N75 / g?om?trie gripp?e', 'Filtre ? air satur?'],
    searchKeywords: ['air', 'turbo', 'filtre'],
  },
  P0401: {
    titleFr: 'D?bit de recirculation gaz d??chappement (EGR) insuffisant',
    severity: 'PROACTIVE_WARNING',
    subsystem: 'FILTRATION',
    recommendedAction: 'Nettoyer vanne EGR et collecteur ; v?rifier si trajet urbain excessif.',
    probableCauses: ['Vanne EGR calamin?e', 'Capteur diff?rentiel encrass?'],
    searchKeywords: ['egr', 'filtre'],
  },
  P0420: {
    titleFr: 'Efficacit? catalyseur / FAP sous le seuil nominal',
    severity: 'PROACTIVE_WARNING',
    subsystem: 'FILTRATION',
    recommendedAction: 'Lancer diagnostic contre-pression FAP et contr?ler qualit? carburant.',
    probableCauses: ['FAP/Catalyseur satur?', 'Combustion incompl?te'],
    searchKeywords: ['fap', 'filtre'],
  },
  'SPN-100-FMI-1': {
    titleFr: 'Chute critique de pression d?huile moteur',
    severity: 'CRITICAL_IMMOBILIZATION',
    subsystem: 'ENGINE',
    recommendedAction: 'ARR?T MOTEUR IMM?DIAT : v?rifier niveau d?huile, filtre ? huile et pompe de graissage.',
    probableCauses: ['Niveau d?huile insuffisant ou fuite', 'Filtre ? huile colmat?', 'Usure pompe ? huile'],
    searchKeywords: ['huile', 'filtre'],
  },
  'SPN-110-FMI-0': {
    titleFr: 'Surchauffe liquide de refroidissement moteur',
    severity: 'CRITICAL_IMMOBILIZATION',
    subsystem: 'COOLING',
    recommendedAction: 'ARR?T S?CURIT? : contr?ler niveau LDR, thermostat, courroie et encrassement radiateur.',
    probableCauses: ['Radiateur colmat? (poussi?re)', 'Thermostat bloqu? ferm?', 'Fuite durite / pompe ? eau'],
    searchKeywords: ['refroidissement', 'courroie', 'radiateur'],
  },
  'SPN-1087-FMI-1': {
    titleFr: 'Pression circuit pneumatique freinage (APS) basse',
    severity: 'PROACTIVE_WARNING',
    subsystem: 'BRAKES_APS',
    recommendedAction: 'Contr?ler cartouche dessiccateur APS et ?tanch?it? des flexibles remorque.',
    probableCauses: ['Cartouche dessiccateur satur?e', 'Fuite raccord pneumatique', 'Compresseur fatigu?'],
    searchKeywords: ['dessiccateur', 'aps', 'frein'],
  },
  'SPN-1638-FMI-0': {
    titleFr: 'Temp?rature huile hydraulique anormalement ?lev?e',
    severity: 'PROACTIVE_WARNING',
    subsystem: 'HYDRAULICS',
    recommendedAction: 'Contr?ler refroidisseur hydraulique, niveau et filtre retour 10?.',
    probableCauses: ['Filtre retour hydraulique colmat?', '?changeur obstru?', 'Surcharge chantier'],
    searchKeywords: ['hydraulique', 'filtre'],
  },
  'SPN-3251-FMI-16': {
    titleFr: 'Colmatage mod?r? du Filtre ? Particules (FAP)',
    severity: 'PROACTIVE_WARNING',
    subsystem: 'FILTRATION',
    recommendedAction: 'Planifier r?g?n?ration forc?e en atelier et v?rifier niveau additif/huile.',
    probableCauses: ['Cycles courts / ralenti excessif', 'Capteur ?P FAP d?fectueux'],
    searchKeywords: ['fap', 'filtre'],
  },
};

@Injectable()
export class MaintenanceDtcCatalogService {
  constructor(private readonly db: DatabaseService) {}

  async diagnoseCodes(tenantId: string, rawCodes: string[]): Promise<DtcDiagnosisItem[]> {
    const codes = Array.from(
      new Set(rawCodes.map((c) => c.trim().toUpperCase()).filter(Boolean)),
    ).slice(0, 20);
    if (codes.length === 0) return [];

    return this.db.withTenantContext(tenantId, async (client) => {
      let stockRows: Array<{
        part_number: string;
        designation: string;
        category: string;
        total_quantity_in_stock: number | string;
        average_weighted_cost_dzd: number | string;
      }> = [];

      try {
        await client.query('SAVEPOINT sp_dtc_parts');
        const res = await client.query(
          `SELECT part_number, designation, category, total_quantity_in_stock, average_weighted_cost_dzd
           FROM parts_inventory
           WHERE tenant_id = $1 AND is_active = TRUE
           ORDER BY total_quantity_in_stock DESC
           LIMIT 200`,
          [tenantId],
        );
        stockRows = res.rows || [];
        await client.query('RELEASE SAVEPOINT sp_dtc_parts');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_dtc_parts').catch(() => undefined);
      }

      return codes.map((code) => {
        const rule = DTC_CATALOG[code] || {
          titleFr: `Code d?faut calculateur ${code}`,
          severity: code.startsWith('P0') || code.includes('FMI-0') || code.includes('FMI-1')
            ? 'PROACTIVE_WARNING'
            : 'INFO',
          subsystem: 'ENGINE',
          recommendedAction: 'Effectuer une lecture valise constructeur et contr?ler les capteurs associ?s.',
          probableCauses: ['Anomalie capteur ou faisceau calculateur'],
          searchKeywords: ['filtre'],
        };

        const matchedParts = stockRows
          .filter((p) =>
            rule.searchKeywords.some((kw) =>
              `${p.designation} ${p.category}`.toLowerCase().includes(kw),
            ),
          )
          .slice(0, 3)
          .map((p) => ({
            partNumber: p.part_number,
            designation: p.designation,
            category: p.category,
            quantityInStock: Number(p.total_quantity_in_stock ?? 0),
            unitCostDzd: Number(p.average_weighted_cost_dzd ?? 0),
          }));

        return {
          code,
          titleFr: rule.titleFr,
          severity: rule.severity,
          subsystem: rule.subsystem,
          recommendedAction: rule.recommendedAction,
          probableCauses: rule.probableCauses,
          matchedParts,
        };
      });
    });
  }
}
