# Matrice Canonique des Fonctionnalités & Registre de Preuve DocteurFlotte

**Statut :** Document Unique de Vérité Technique (Livrable A.1bis)  
**Date d'alignement :** 22 Novembre 2026  
**Référence Maîtresse :** [`MASTER_SPEC.md`](file:///e:/docteurflotte_2027_world_class/MASTER_SPEC.md) (v3.0) & [`AGENTS.md`](file:///e:/docteurflotte_2027_world_class/AGENTS.md) (v4.0)  
**Plan Directeur :** [`docs/development-plan-master-spec.md`](file:///e:/docteurflotte_2027_world_class/docs/development-plan-master-spec.md)  
**Total des Tests Automatisés Vérifiés :** **606 tests passants (100 % verts)** sur 79 suites

---

## 1. Définition des Statuts d'Implémentation & de Preuve (Contrat AGENTS.md §3)

* `CONTRACT` : Exigence architecturale ou contractuelle définie. N'implique pas que le code existe.
* `IMPLEMENTED` : Le code source ou les tables existent dans le dépôt. N'implique pas de preuve runtime de production.
* `VERIFIED` : Démontré par preuve exécutable formelle (suite de tests Jest/Vitest 100 % passante, migration SQL appliquée, bench certifié).
* `DEFERRED` : Délibérément différé pour une phase ultérieure (ex: Couches 3 ou 4) pour éviter le cold-start ou attendre les données réelles (90 jours).

---

## 2. Matrice Complète Feature ↔ Code ↔ Test ↔ Statut MVP

| N° | Domaine & Fonctionnalité | Emplacement Code Source | Suite de Tests & Preuve Exécutable | Statut Code | Statut MVP Pilote | Justification & Destination |
| :---: | :--- | :--- | :--- | :---: | :---: | :--- |
| **01** | **Multi-Tenant RLS Fail-Closed** | `database/migrations/08_*.sql`, `09_*.sql`, `22b_*.sql` | `apps/api/src/tenants/tenants.service.spec.ts` | `VERIFIED` | **IN** | Rôle `df_tenant_role`, isolation étanche des requêtes. |
| **02** | **RBAC Serveur 9 Rôles** | `packages/contracts/src/auth.ts`, `apps/api/src/auth/` | `apps/api/src/auth/auth.service.spec.ts` | `VERIFIED` | **IN** | Aucune autorisation client. Validation serveur stricte. |
| **03** | **Registre Actifs & Compteurs** | `apps/api/src/assets/`, `apps/api/src/telematics/` | `apps/api/src/assets/assets.service.spec.ts` | `VERIFIED` | **IN** | Véhicules, remorques, odomètre km, heures moteur, PTO. |
| **04** | **Plans d'Entretien & OT** | `apps/api/src/work-orders/`, `apps/api/src/fleet-intelligence/` | `apps/api/src/work-orders/work-orders.service.spec.ts` | `VERIFIED` | **IN** | Création, planification, clôture et coûts pièces/MO. |
| **05** | **5 Règles Déterministes Socle** | `apps/api/src/decisions/decision-rules.engine.ts` | `apps/api/src/decisions/decisions.service.spec.ts` | `VERIFIED` | **IN** | Échéance dépassée, compteur seuil, document expiré, surcoût. |
| **06** | **Cadre de Preuve P1-P5 & Guard** | `apps/api/src/decisions/decisions.service.ts` | `apps/api/src/decisions/decisions.service.spec.ts` | `VERIFIED` | **IN** | Rejet systématique de sanction sur P4/P5 seul ou P2 sans P3. |
| **07** | **North Star Metric (TDOE)** | `apps/api/src/decisions/decisions.service.ts`, `metrics.service.ts` | `apps/api/src/decisions/decisions.service.spec.ts` | `VERIFIED` | **IN** | Formule anti-gaming avec pénalité sur faute opérationnelle. |
| **08** | **Métriques Prometheus Phase 2F** | `apps/api/src/monitoring/metrics.service.ts` | `apps/api/src/monitoring/metrics.service.spec.ts` | `VERIFIED` | **IN** | Export standard Prometheus `/metrics` (version 0.0.4). |
| **09** | **Worker BullMQ Distribué** | `apps/api/src/telematics/telemetry-worker.service.ts` | `apps/api/src/telematics/telemetry-worker.spec.ts` | `VERIFIED` | **IN** | File `telemetry-ingestion`, déduplication, backoff. |
| **10** | **Hypertables TimescaleDB** | `database/migrations/20261028000000_*.sql` | `apps/api/src/fleet-intelligence/telemetry-resilience.spec.ts` | `VERIFIED` | **IN** | Compression 90 %, continuous aggregates, partitionnement. |
| **11** | **Routage Valhalla Topo 3D** | `apps/api/src/routing/topographic-router.ts` | `apps/api/src/routing/topographic-router.spec.ts` | `VERIFIED` | **IN (Mode 0)** | Décodage polyline6 3D, dénivelé net $\Delta h$, gradients. |
| **12** | **Contrôle Odométrique (A03)** | `apps/api/src/fleet-intelligence/services/topographic-consistency.service.ts` | `apps/api/src/fleet-intelligence/services/topographic-consistency.spec.ts` | `VERIFIED` | **IN (Mode 0)** | Réconciliation Naftal / DVIR vs route Valhalla réelle. |
| **13** | **Anti-Siphonnage CUSUM (T01)** | `apps/api/src/fleet-intelligence/cusum-legal-clerk.service.ts` | `apps/api/src/fleet-intelligence/cusum-legal-clerk.spec.ts` | `VERIFIED` | **IN** | Algorithme Page-Hinkley compensé par pente Valhalla. |
| **14** | **Plein Fantôme Naftal (T02)** | `apps/api/src/fleet-intelligence/services/corridor-arrhenius-and-cusum.service.ts` | `apps/api/src/fleet-intelligence/services/corridor-arrhenius-and-cusum.spec.ts` | `VERIFIED` | **IN** | Vitesse moyenne impossible sur distance routière réelle. |
| **15** | **Ralenti J1939 Stateful (T04)** | `apps/api/src/fleet-intelligence/services/stateful-j1939-engine.service.ts` | `apps/api/src/fleet-intelligence/services/stateful-j1939-engine.spec.ts` | `VERIFIED` | **IN** | Script Lua atomique Redis, suppression des faux positifs. |
| **16** | **PWA Terrain DVIR Offline** | `apps/web/src/app/dvir/`, `apps/api/src/fleet-intelligence/` | `apps/api/src/fleet-intelligence/dvir-offline-sync.spec.ts` | `VERIFIED` | **IN** | Synchronisation idempotente IndexedDB, mode déconnecté. |
| **17** | **Routeur Phonétique Darja** | `apps/api/src/workshop-voice/darja-intent-router.service.ts` | `apps/api/src/workshop-voice/darja-intent-router.spec.ts` | `VERIFIED` | **IN (Atelier)** | Reconnaissance d'intentions vocales atelier (< 50 ms). |
| **18** | **Isolation Démo $\rightarrow$ Réel** | `apps/api/src/tenants/tenants.service.ts` | `apps/api/src/tenants/tenants.service.spec.ts` | `VERIFIED` | **IN** | Marqueur `data_origin = 'DEMO'` et purge atomique. |
| **19** | **5 Règles Fiscales/Réglem. DZ** | `packages/decision-engine/src/dgi/`, `scf/` | `packages/decision-engine/test/dgi-engine.spec.ts` (12 tests) | `VERIFIED` | **IN (`source_pending`)** | RAS Art 156, Timbre Art 258, Franchise F20, ENACTA. |
| **20** | **Grand Livre Scellé SHA-256** | `packages/decision-engine/src/ledger/` | `packages/decision-engine/test/data-plane-ledger.spec.ts` (12 tests) | `VERIFIED` | **IN** | Chaînage continu RFC 8785, 63k écritures/seconde. |
| **21** | **Audit Déterministe Caisse** | `packages/decision-engine/src/audit/` | `packages/decision-engine/test/audit-deterministic.spec.ts` (14 tests) | `VERIFIED` | **IN** | Fractionnement, cadrage journalier, 158k lignes/s. |
| **22** | **Analyse Benford 1er Chiffre** | `packages/decision-engine/src/audit/` | `packages/decision-engine/test/audit-statistical.spec.ts` (14 tests) | `VERIFIED` | **IN** | Test du $\chi^2$, détection anomalies factures, 421k ops/s. |
| **23** | **Modèles Arrhenius / Archard** | `apps/api/src/fleet-intelligence/predictive-rul.service.ts` | `apps/api/src/fleet-intelligence/predictive-rul.spec.ts` | `IMPLEMENTED` | **DEFERRED (Couche 3)** | Nécessite 90 jours d'historique continu réel du pilote. |
| **24** | **RAG LLM Génératif Lourd** | `apps/api/src/sovereign-rag/`, `infra/ollama/` | `apps/api/src/sovereign-rag/sovereign-rag.service.spec.ts` | `IMPLEMENTED` | **DEFERRED (Couche 4)** | Non requis pour la boucle décisionnelle du pilote. |

---

## 3. Définition et Typologie des Fautes Opérationnelles (`OperationalFaultType`)

Une faute opérationnelle est une décision du moteur qui a conduit à une erreur d'exploitation avérée :

```typescript
export enum OperationalFaultType {
  FALSE_CRITICAL_IMMOBILIZATION = 'FALSE_CRITICAL_IMMOBILIZATION', // Arrêt véhicule injustifié réfuté en atelier
  UNJUSTIFIED_FINANCIAL_RETENTION = 'UNJUSTIFIED_FINANCIAL_RETENTION', // Retenue salaire annulée après justificatif régulier
  UNFOUNDED_FRAUD_ACCUSATION = 'UNFOUNDED_FRAUD_ACCUSATION', // Alerte vol réfutée (capteur décalibré)
  PREVENTABLE_BREAKDOWN_MISSED = 'PREVENTABLE_BREAKDOWN_MISSED', // Casse sur organe ignoré par le moteur
}
```

### Impact sur le Score TDOE
Chaque faute opérationnelle réduit directement le numérateur du TDOE :
$$\text{TDOE} = \frac{\text{décisions\_actionnées}}{\text{décisions\_émises\_par\_règles\_actives}} \times \left(1 - \frac{\text{fautes\_opérationnelles}}{\text{décisions\_actionnées}}\right)$$

* **Cible Pilote 1 :** $\ge 75\,\%$.
* **Seuil d'Alerte Critique :** Si $\text{TDOE} < 50\,\%$, le système bascule la règle en observation et déclenche l'alerte `df_tdoe_critical_breach`.

---

## 4. Répertoire & Statut Canonique des Documents du Projet

Pour garantir l'intégrité de lecture de tout agent IA, ingénieur ou auditeur :

| Document | Rôle & Contenu | Statut Canonique | Document Maître Associé |
| :--- | :--- | :---: | :--- |
| **`MASTER_SPEC.md` (v3.0)** | Document directeur unique : Vision, architecture, 4 modes, 15 règles DZ, roadmap industrielle. | **`CURRENT`** (Source de vérité) | Fait autorité sur tout le corpus. |
| **`AGENTS.md` (v4.0)** | Contrat maître d'ingénierie : Invariants sécurité, RLS Fail-Closed, DoD, règles d'exécution. | **`CURRENT`** (Source de vérité) | Fait autorité pour le code et les tests. |
| **`docs/development-plan-master-spec.md`** | Plan d'exécution directeur : Gates G0.1 à G0.10, cadrage pilote, North Star TDOE. | **`CURRENT`** | Déclinaison opérationnelle. |
| **`docs/architecture/CANONICAL_FEATURE_MATRIX.md`** | Registre d'état des 24 fonctionnalités du code et preuves de tests automatisés. | **`CURRENT`** (Livrable A.1bis) | Fait foi pour l'état d'avancement. |
| **`docs/architecture/sovereign-valhalla-topographic-routing.md`** | Spécification algorithmique 3D, dénivelé $\Delta h$, configuration Docker port 8002. | **`CURRENT`** | Guide technique de référence. |
| **`docs/architecture/sovereign-offline-cartography-pmtiles.md`** | Guide cartographie déconnectée PMTiles & PostGIS. | **`CURRENT`** | Guide technique de référence. |
| **`docs/MASTER_PLAN_CORRIGE_Activation_First_Decision_Maintenance.md`** | Document d'octobre 2026 sur le cold-start et l'activation. | **`ARCHIVED / RECONCILED`** | Amendé avec bandeau d'alerte et matrice. |
| **`docs/archive/AGENTS.v1.0.md`** & **`AGENTS.v1.1.md`** | Versions antérieures du contrat d'ingénierie. | **`ARCHIVED`** | Remplacé par `AGENTS.md` v4.0. |
| **`docs/agent-reports/*`** | Rapports d'étapes des sessions précédentes. | **`HISTORICAL`** | Traçabilité des décisions passées. |


