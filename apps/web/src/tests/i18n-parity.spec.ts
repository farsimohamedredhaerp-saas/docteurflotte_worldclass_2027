import { describe, it, expect } from 'vitest';
import { masterFrSchema } from '../locales/fr';
import { masterArSchema } from '../locales/ar';
import { masterEnSchema } from '../locales/en';
import { translate } from '../lib/i18n';
import { formatDzd, formatGregorianDate, formatPercent } from '../lib/formatters';

function collectLeafKeys(obj: Record<string, any>, prefix = ''): string[] {
  return Object.keys(obj).flatMap((key) => {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    return typeof obj[key] === 'object' && obj[key] !== null
      ? collectLeafKeys(obj[key], fullKey)
      : [fullKey];
  });
}

describe('Suite de Tests i18n Souveraine & Parité Trilingue (FR / AR / EN)', () => {
  const frKeys = collectLeafKeys(masterFrSchema).sort();
  const arKeys = collectLeafKeys(masterArSchema).sort();
  const enKeys = collectLeafKeys(masterEnSchema).sort();

  describe('1. Parité Stricte des Dictionnaires au Schéma Maître (Zero Missing Key)', () => {
    it('Le schéma FR contient plus de 100 clés réparties sur tous les modules', () => {
      expect(frKeys.length).toBeGreaterThanOrEqual(130);
    });

    it('Le dictionnaire Arabe possède exactement 100% des clés Françaises sans omission', () => {
      expect(arKeys).toEqual(frKeys);
    });

    it('Le dictionnaire Anglais possède exactement 100% des clés Françaises sans omission', () => {
      expect(enKeys).toEqual(frKeys);
    });
  });

  describe('2. Fonction de Traduction & Interpolation Dynamique', () => {
    it('Traduit correctement les clés de common.actions dans les 3 langues', () => {
      expect(translate('fr', 'common.actions.save')).toBe('Enregistrer');
      expect(translate('ar', 'common.actions.save')).toBe('حفظ');
      expect(translate('en', 'common.actions.save')).toBe('Save');

      expect(translate('fr', 'common.actions.cancel')).toBe('Annuler');
      expect(translate('ar', 'common.actions.cancel')).toBe('إلغاء');
      expect(translate('en', 'common.actions.cancel')).toBe('Cancel');
    });

    it('Traduit les modules métier (navigation, dvir, digitalTwin)', () => {
      expect(translate('fr', 'navigation.links.dvir')).toBe('Inspection DVIR');
      expect(translate('ar', 'navigation.links.dvir')).toBe('فحص المركبة اليومي (DVIR)');
      expect(translate('en', 'navigation.links.dvir')).toBe('DVIR Inspection');

      expect(translate('fr', 'dvir.badge')).toBe('Code de la Route & ENACTA');
      expect(translate('ar', 'dvir.badge')).toBe('مطابقة قانون المرور و ENACTA');
      expect(translate('en', 'dvir.badge')).toBe('Traffic Law & ENACTA Compliant');
    });

    it('Interpole correctement les paramètres dynamiques dans le texte', () => {
      const frText = translate('fr', 'digitalTwin.header.description', {
        count: 6,
        algorithms: 'Arrhenius, CVHI',
        wilayasCount: 58,
      });
      expect(frText).toContain('6');
      expect(frText).toContain('Arrhenius, CVHI');
      expect(frText).toContain('58');

      const arText = translate('ar', 'digitalTwin.header.description', {
        count: 6,
        algorithms: 'Arrhenius, CVHI',
        wilayasCount: 58,
      });
      expect(arText).toContain('6');
      expect(arText).toContain('Arrhenius, CVHI');
      expect(arText).toContain('58');
    });

    it('Gère les fallbacks gracieux sur clé inconnue', () => {
      expect(translate('fr', 'unknown.key.test')).toBe('unknown.key.test');
      expect(translate('ar', 'unknown.key.test')).toBe('unknown.key.test');
    });
  });

  describe('3. Formatage Monétaire DZD & Chiffres Latins (-u-nu-latn)', () => {
    const easternArabicDigitsRegex = /[٠١٢٣٤٥٦٧٨٩]/;

    it('Formate les montants en Dinars Algériens (DZD) en français', () => {
      const formatted = formatDzd(75000, 'fr');
      expect(formatted).toMatch(/75\s*000\s*DZD/);
    });

    it('Formate les montants en DZD en anglais avec virgule séparatrice', () => {
      const formatted = formatDzd(75000, 'en');
      expect(formatted).toBe('75,000 DZD');
    });

    it('Formate les montants en arabe avec le symbole دج et SANS chiffres orientaux', () => {
      const formatted = formatDzd(75000, 'ar');
      // Doit contenir دج
      expect(formatted).toContain('دج');
      // Doit contenir les chiffres occidentaux 75 000 (séparateur millier espace ou point selon runtime)
      expect(formatted).toMatch(/75[.\s]*000/);
      // Ne doit absolument PAS contenir de chiffres orientaux
      expect(easternArabicDigitsRegex.test(formatted)).toBe(false);
    });

    it('Formate les dates grégoriennes sans chiffres orientaux en arabe', () => {
      const testDate = new Date('2026-11-20T10:00:00Z');
      const formattedFr = formatGregorianDate(testDate, 'fr');
      const formattedAr = formatGregorianDate(testDate, 'ar');

      expect(formattedFr).toMatch(/20.*11.*2026/);
      expect(formattedAr).toMatch(/20.*11.*2026/);
      expect(easternArabicDigitsRegex.test(formattedAr)).toBe(false);
    });

    it('Formate les pourcentages de manière fiable', () => {
      expect(formatPercent(87.5, 'fr', 1)).toBe('87,5%');
      expect(formatPercent(87.5, 'en', 1)).toBe('87.5%');
      expect(formatPercent(90, 'ar', 0)).toMatch(/90/);
      expect(easternArabicDigitsRegex.test(formatPercent(90, 'ar', 0))).toBe(false);
    });
  });
});
