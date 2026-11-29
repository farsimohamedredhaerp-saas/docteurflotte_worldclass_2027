import * as fs from 'fs';
import * as path from 'path';
import {
  ACTIVE_RULES,
  LOCKED_BY_LAW_RULES,
  RULE_BY_ID,
  RULE_MANIFEST,
  getRuleMetadata,
} from './rule-manifest';

function collectProductionTsFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectProductionTsFiles(full, acc);
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
      acc.push(full);
    }
  }
  return acc;
}

describe('Rule Manifest Canonique — Invariants Gate 2', () => {
  it('contient des identifiants uniques et des versions sémantiques valides', () => {
    const ids = RULE_MANIFEST.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.keys(RULE_BY_ID).length).toBe(RULE_MANIFEST.length);

    for (const rule of RULE_MANIFEST) {
      expect(rule.version).toMatch(/^\d+\.\d+(\.\d+)?$/);
      expect(rule.description.trim().length).toBeGreaterThan(5);
    }
  });

  it('garantit que chaque règle active déclare au moins un call-site de production réel vérifié', () => {
    const apiSrcDir = path.resolve(__dirname, '..');
    const prodFiles = collectProductionTsFiles(apiSrcDir);
    const codeByFile = new Map<string, string>(
      prodFiles.map((file) => [file, fs.readFileSync(file, 'utf8')]),
    );

    expect(ACTIVE_RULES.length).toBeGreaterThan(0);

    for (const rule of ACTIVE_RULES) {
      expect(rule.callSites.length).toBeGreaterThan(0);

      for (const site of rule.callSites) {
        const [className, methodName] = site.split('.');
        expect(className).toBeTruthy();
        expect(methodName).toBeTruthy();

        const matchingFiles = prodFiles.filter((file) =>
          (codeByFile.get(file) || '').includes(`class ${className}`),
        );
        expect(matchingFiles.length).toBeGreaterThan(0);

        const methodRegex = new RegExp(`\\b${methodName}\\s*\\(`);
        const hasMethod = matchingFiles.some((file) =>
          methodRegex.test(codeByFile.get(file) || ''),
        );
        expect(hasMethod).toBe(true);
      }
    }
  });

  it('impose un comportement fail-closed sur getRuleMetadata() pour toute règle non enregistrée', () => {
    const r1 = getRuleMetadata('RULE-DEC-001');
    expect(r1.version).toBe(RULE_BY_ID['RULE-DEC-001'].version);
    expect(r1.family).toBe('OPERATIONAL');

    expect(() => getRuleMetadata('RULE_UNKNOWN_999')).toThrow(/RULE_MANIFEST_VIOLATION/);
  });

  it('expose les règles verrouillées par la loi (LOCKED_BY_LAW_RULES)', () => {
    expect(LOCKED_BY_LAW_RULES.length).toBeGreaterThan(0);
    for (const rule of LOCKED_BY_LAW_RULES) {
      expect(rule.status).toBe('active');
      expect(rule.isLockedByLaw).toBe(true);
      expect(rule.legalReference).toBeTruthy();
    }
  });
});
