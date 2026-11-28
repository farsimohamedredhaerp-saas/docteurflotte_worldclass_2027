# AGENTS.md — Contrat Maître d'Ingénierie & d'Exploitation DocteurFlotte

**Version :** 4.0 — Fusion & Enrichissement des Contrats v3.2 (DocteurFlotte) et v5.2 (NextTransit)  
**Date :** 2026-11-21  
**Produit :** Plateforme Souveraine de Télémétrie, IoT Multi-Métiers, Maintenance 5.0 (OEM-First) & Décision Réglementaire — Leader Marché Algérien  
**Document Directeur :** [`MASTER_SPEC.md`](file:///e:/docteurflotte_2027_world_class/MASTER_SPEC.md) (Master Spec v2.0+)  
**Plan d'Exécution :** [`docs/development-plan-master-spec.md`](file:///e:/docteurflotte_2027_world_class/docs/development-plan-master-spec.md)  
**Cible d'exécution :** Google Antigravity IDE / Agents de développement autonomes  
**Dépôt de référence :** Monorepo TypeScript & Python (Next.js 15, NestJS, PostgreSQL 16 / TimescaleDB, Redis, Traccar 6.x / Flespi, Ollama Qwen 2.5)  
**Archives :** [`docs/archive/AGENTS.v1.1.md`](file:///e:/docteurflotte_2027_world_class/docs/archive/AGENTS.v1.1.md)

> [!NOTE]
> **Note de fusion v4.0 :** Ce document fusionne le contrat historique DocteurFlotte v3.2 (vision produit, Maintenance 5.0, souveraineté DZ, 15 règles métier déterministes) avec la rigueur sécurité/architecture/production du contrat NextTransit v5.2 (Zero Trust, status model, source de vérité, provider-agnostic, tridimensional vehicle state, agent governance). En cas de conflit de stack, la stack souveraine DocteurFlotte (PostgreSQL 16 / TimescaleDB self-hosted, NestJS) prime sur l'hypothèse Supabase Cloud de NextTransit, conformément à l'ordre de priorité §5.

---

## 0. Mission du Document

Ce fichier est le contrat architectural, sécuritaire et de développement de DocteurFlotte.

Tout agent IA, développeur ou automatisation intervenant sur le projet **DOIT** lire ce fichier avant toute modification.

Ce document définit :
- les invariants de sécurité ;
- les frontières de confiance ;
- les règles multi-tenant ;
- les contrats télématiques provider-agnostic ;
- les règles du Decision Engine (15 Règles Métier Déterministes + R1-R18) ;
- les exigences de qualité, de test et de preuve ;
- les règles de migration ;
- les règles de souveraineté (Loi 18-07 ANPDP) ;
- les critères permettant de déclarer une fonctionnalité terminée.

Ce document **NE remplace PAS** les migrations SQL, les types TypeScript, les tests ou le code réel.  
Le code réel et la base de données sont la source de vérité pour l'état d'implémentation.

---

## 1. Identité du Produit

DocteurFlotte est une plateforme SaaS multi-tenant souveraine, mission-critical, pour :
- **Fleet Operations** (Logistique, BTP/Mines, Hydrocarbures, Agriculture) ;
- **Fleet Maintenance** (Ateliers, OEM-First) ;
- **Maintenance Decision Support** (Maintenance 5.0) ;
- **Telemetry Reconciliation** (Mode 0 à 3) ;
- **Predictive Maintenance** (Physique déterministe 6 organes) ;
- **Cost Control & Budget Arbitration** (SAD $\rightarrow$ ADS en DZD) ;
- **Asset Monitoring** (multi-métiers, multi-secteurs) ;
- **IoT Data Integration** (provider-agnostic) ;
- **Regulatory & Fiscal Compliance DZ** (DGI, ENACTA, 58 Wilayas).

DocteurFlotte n'est **PAS** fondamentalement un produit de GPS tracking.  
Le produit défendable est la couche de décision :

```text
Télémétrie / Données Manuelles
    ↓
Données Canoniques
    ↓
Règles / Réconciliation / Physique Déterministe
    ↓
Anomalie
    ↓
Analyse IA (souveraine, Ollama local)
    ↓
Décision Validée (SAD → ADS en DZD)
    ↓
Action Maintenance / Opérations / Coût
```

La télémétrie est une entrée. Le Decision Engine est le produit.

---

## 2. Principes Non Négociables

Tout développement **DOIT** respecter :

- **SECURITY FIRST**
- **MULTI-TENANT FIRST**
- **RLS FIRST** (PostgreSQL RLS Fail-Closed, `df_tenant_role`)
- **SERVER AUTHORITY**
- **ZERO TRUST**
- **FAIL CLOSED**
- **NO MOCK DATABASE**
- **NO SECURITY BYPASS**
- **NO FALSE COMPLETION**
- **PROVIDER AGNOSTIC TELEMETRY**
- **PROVIDER LOCK-IN PROHIBITION**
- **BACKEND-OWNED DECISION ENGINE**
- **AUDITABILITY** (SHA-256 hash-chain, immutable ledger)
- **DEFENSE IN DEPTH**
- **DATA MINIMIZATION** (Loi 18-07 ANPDP)
- **SOVEREIGN DEPLOYMENT COMPATIBILITY** (Algérie on-premise, air-gapped)
- **ZÉRO HARDCODE** (tarifs, seuils, taux, forfaits $\rightarrow$ `SystemConfig` / `engine_rules_config` / `country_pack_dz`)
- **ZÉRO PII SORTANTE** (coupe-feu `Law1807SanitizerMiddleware`)

Une fonctionnalité n'est **PAS** terminée simplement parce que :
- l'UI fonctionne ;
- TypeScript compile ;
- un fichier de migration existe ;
- un fichier de test existe ;
- une requête Supabase/PostgreSQL s'exécute ;
- un webhook reçoit un payload.

La sécurité, l'isolation tenant, l'intégrité base de données et le comportement runtime doivent également être vérifiés.

---

## 3. Modèle de Statut d'Implémentation

Ce document **DOIT** distinguer les exigences architecturales de l'implémentation vérifiée.

Statuts autorisés :
- `CONTRACT` — L'architecture exige ce comportement. N'implique pas que l'implémentation existe.
- `IMPLEMENTED` — Le code ou les structures DB existent. N'implique pas que le comportement production ait été vérifié.
- `VERIFIED` — L'implémentation a été démontrée par preuve exécutable (tests passants, migration appliquée, inspection du schéma, test RLS, test d'intégration HTTP, test de sécurité, test webhook réel, test d'intégration production-like).
- `PARTIAL` — Seule une partie de l'exigence est implémentée.
- `REQUIRED` — L'exigence est définie mais l'implémentation manque.
- `BLOCKED` — L'implémentation ne peut pas continuer en sécurité (dépendance, structure DB, credential, environnement ou prérequis manquant).

> [!WARNING]
> **RÈGLE :** Ne jamais convertir `IMPLEMENTED` $\rightarrow$ `VERIFIED` sans preuve. Ne jamais affirmer *secure* / *production-ready* / *isolated* / *migrated* / *compliant* / *sovereign* / *provider-agnostic* sans preuve exécutable.

---

## 4. Hiérarchie des Sources de Vérité

En cas de contradiction, utiliser cet ordre :
1. Schéma de la base de données de production
2. Migrations appliquées (PostgreSQL / TimescaleDB)
3. Logique de sécurité backend (RLS, auth, guards)
4. Logique métier backend (Decision Engine, services de domaine)
5. Types de base de données générés
6. Tests automatisés
7. `AGENTS.md`
8. Hypothèses frontend / état UI

`AGENTS.md` définit l'architecture intentionnelle. Il ne **DOIT PAS** servir à inventer des tables, colonnes, relations ou permissions qui n'existent pas.

Avant de modifier le code :
1. Lire `AGENTS.md`.
2. Inspecter le code réel.
3. Inspecter les migrations pertinentes.
4. Inspecter les types DB générés.
5. Inspecter les tests existants.
6. Déterminer le statut d'implémentation réel.
7. Seulement ensuite modifier le système.

---

## 5. Ordre de Priorité en Cas de Conflit

1. Sécurité, souveraineté des données (Loi 18-07 ANPDP) et isolation multi-tenant (PostgreSQL RLS).
2. Exactitude physique, financière (DGI) et réglementaire algérienne (JORADP / ENACTA / 58 Wilayas).
3. Le Document Directeur [`MASTER_SPEC.md`](file:///e:/docteurflotte_2027_world_class/MASTER_SPEC.md).
4. Ce contrat maître `AGENTS.md` v4.0.
5. Le Plan Directeur d'Exécution [`docs/development-plan-master-spec.md`](file:///e:/docteurflotte_2027_world_class/docs/development-plan-master-spec.md).
6. Décisions d'architecture validées ([`docs/decisions/`](file:///e:/docteurflotte_2027_world_class/docs/decisions/)).
7. Code existant testé et vérifié dans le dépôt.

---

## 6. Sécurité — Zero Trust

### 6.1 Authentification
- Le frontend est **UNTRUSTED**.
- Ne jamais faire confiance à : React Context, contrôles UI cachés, `localStorage`, `sessionStorage`, rôle frontend, `tenant_id` frontend, `user_id` frontend, query-string identité, headers HTTP arbitraires, claims d'autorisation fournis par le client.
- Le backend **DOIT** déterminer : `IDENTITY + ROLE + TENANT + RESOURCE + ACTION` avant d'exécuter une opération sensible.
- Interdits en production : dev bypass, fake tokens, mock authentication, emails admin hardcodés, bypass headers, secrets admin côté client, identité fournie par le client comme preuve d'autorisation.

### 6.2 Service Role & Accès Privilégiés
- Toute clé à privilèges élevés (rôle DB `df_superadmin`, clé de service, credential de migration) est **BACKEND ONLY**.
- Interdits dans : React, code client, variables `VITE_*` / `NEXT_PUBLIC_*` sensibles, `localStorage`, `sessionStorage`, cookies JS-accessibles, logs, réponses API, Git, fixtures publiques.
- Chaque opération privilégiée **DOIT** établir explicitement : identité appelant/système, contexte tenant, autorisation, propriété ressource, scope de requête, exigences d'audit.
- Pour les requêtes tenant-scoped : `.eq('tenant_id', authorizedTenantId)` ou une contrainte DB équivalente **DOIT** être utilisée. Ne jamais utiliser les privilèges élevés comme raccourci pour éviter d'implémenter l'autorisation.

### 6.3 Multi-Tenant & RLS
- `tenant_id` est une frontière de sécurité.
- Ne jamais faire confiance à `tenant_id` fourni par : navigateur, webhook, provider externe, query parameter, URL, body de requête arbitraire. Le contexte tenant **DOIT** être dérivé de l'authentification de confiance ou de la résolution de device de confiance.
- Chaque table tenant-scoped **DOIT** contenir : `tenant_id`, FK appropriée, RLS, policies d'isolation tenant (`SELECT`, `INSERT`, `UPDATE`, `DELETE`).
- Les tests **DOIVENT** vérifier que Tenant A ne peut pas : lire Tenant B, modifier Tenant B, supprimer Tenant B, créer des ressources pour Tenant B, associer des devices à Tenant B.
- Contexte système (`app.system_context = 'true'`) **DOIT** être infalsifiable (rôle PostgreSQL dédié, pas un simple setting applicatif). Les tentatives de spoofing **DOIVENT** échouer et être auditées.

### 6.4 Invariant Critique DEVICE $\rightarrow$ VEHICLE $\rightarrow$ TENANT
Pour toutes les relations portant l'identité :
```text
DEVICE → VEHICLE → TENANT
```
l'invariant suivant **DOIT** tenir : `device_mappings.tenant_id == vehicles.tenant_id` pour le véhicule référencé.

Les vérifications applicatives seules sont insuffisantes pour les relations d'identité sécurité-critiques lorsque la base peut faire respecter l'invariant. Préférer les contraintes DB (FK composites, triggers) lorsque techniquement approprié.  
Un mapping qui viole cet invariant **DOIT** être rejeté.

### 6.5 Vehicle State Model — Health / Operational / Safety Gate
`vehicles.status` ne **DOIT PLUS** confluer trois concepts indépendants. Le modèle contrat est tridimensionnel (migration `20260842000000_vehicle_tridimensional_status.sql`) :
- `health_status` : `'Healthy' | 'Attention' | 'Critical' | 'Unknown'`
- `operational_status` : `'AVAILABLE' | 'IN_OPERATION' | 'RESERVED' | 'IN_MAINTENANCE' | 'OUT_OF_SERVICE'`
- `safety_gate` : `'CLEARED' | 'RESTRICTED' | 'UNSAFE'`

`status` est conservé comme miroir legacy read-only, piloté unidirectionnellement par trigger (`20260843000000`) :
```sql
IF safety_gate = 'UNSAFE' THEN status := 'Critical' ELSE status := health_status;
```
Jamais l'inverse. Aucun code ne **DOIT** écrire `status` directement une fois les trois colonnes en usage.

`safety_gate` a une autorité gouvernée : seul `public.update_vehicle_safety_gate()` (miroir du pattern `update_vehicle_lifecycle()`) peut la changer. Un trigger (`enforce_safety_gate_authority`) rejette toute autre `UPDATE` qui la touche. Cela garantit qu'un `PATCH /api/vehicles/:id` avec payload non-lié ne peut jamais clobber silencieusement un verrou de sécurité. R1 (Critical Safety) reste immuable ; seuls ses appelants changent ce qu'ils écrivent.

`lifecycle_status` (`ORDERED`/`IN_SERVICE`/`IMMOBILIZED`/`RETIRED`, via `update_vehicle_lifecycle()`) est un concept séparé pré-existant, non touché par ce modèle, et encore dépourvu de garde d'autorité équivalente (gap connu, à fixer).

### 6.6 Web Application Security
- Tous les endpoints web **DOIVENT** considérer : XSS, CSRF, SQL injection, command injection, path traversal, prototype pollution, SSRF, open redirects, insecure file uploads, CORS misconfiguration, session fixation, brute force, broken access control.
- Ne jamais interpoler du SQL. Ne jamais exécuter de commandes shell avec de l'input non-trusté. Les fichiers uploadés ne **DOIVENT PAS** être trustés sur le seul MIME type.
- Security headers **DOIVENT** inclure, où approprié : `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, frame protection, secure cookie attributes.

### 6.7 SSRF Protection
Toute requête HTTP server-side influencée par tenant/user **DOIT** être protégée. Bloquer par défaut : `localhost`, `127.0.0.0/8`, `::1`, ranges RFC1918, link-local, cloud metadata endpoints, adresses d'infrastructure internes. Utiliser : protocol allowlist, hostname validation, IP validation, redirect validation, timeout, response size limit.

---

## 7. Architecture Télématique Provider-Agnostic

### 7.1 Les 4 Modes Télématiques
DocteurFlotte **DOIT** supporter quatre modes opératoires :
- **MODE 0 — MANUEL / DÉCLARATIF :** Exploitation instantanée Jour 1. Réconciliation Naftal, DVIR PWA Offline-First, routage Valhalla. Zéro boîtier.
- **MODE 1 — GNSS / GPS Standard :** Ingestion Traccar, éco-conduite, dévers et corridors des 58 Wilayas.
- **MODE 2 — FULL CAN / J1939 / IoT :** Télémétrie moteur profonde (couple, régime, températures huile/eau, contre-pression FAP, micro-glissement boîte/pont, chaîne du froid).
- **MODE 3 — HYBRIDE :** Combinaison des modes ci-dessus selon le tier de l'actif.

La télémétrie est optionnelle. Le SaaS **DOIT** rester opérationnel sans aucun provider télématique connecté. Le Decision Engine **DOIT** continuer à fonctionner avec : incidents manuels, dossiers de maintenance, inspections, ordres de travail, inventaire, coûts, plannings, état déclaratif véhicule.

Honnêteté fonctionnelle par palier : respect strict des capacités associées au `telemetry_tier` de l'actif (`MODE_0_DECLARATIVE`, `MODE_1_GNSS`, `MODE_2_CAN_J1939`). Un actif MODE 0 ne **DOIT PAS** produire d'alertes nécessitant du CAN.

### 7.2 CanonicalTelemetryEvent
`CanonicalTelemetryEvent` est le contrat télématique interne. Les adapters provider **DOIVENT** transformer les payloads spécifiques en cette structure canonique, qui **DOIT** contenir uniquement des informations provider-neutral :
- identité device / véhicule / contexte tenant ;
- timestamp (event-time vs processing-time) ;
- GPS, vitesse, odomètre ;
- état moteur, défauts diagnostiques ;
- carburant, température, pression ;
- données CAN/J1939/FMS dérivées ;
- signaux driver/asset ;
- métadonnées source.

Les payloads bruts provider-specific ne **DOIVENT PAS** devenir des contrats de domaine métier. Ils **PEUVENT** être retenus séparément (diagnostic, conformité, réconciliation) avec rétention et contrôles de sécurité appropriés.

### 7.3 Telemetry Trust Boundary
Tout payload IoT/webhook est **UNTRUSTED**. Pipeline obligatoire :

```text
PAYLOAD BRUT
    ↓ AUTHENTICATION
    ↓ PROVIDER VALIDATION
    ↓ DEVICE RESOLUTION
    ↓ TENANT RESOLUTION
    ↓ VEHICLE RESOLUTION
    ↓ SCHEMA VALIDATION
    ↓ NORMALIZATION
    ↓ TIMESTAMP VALIDATION
    ↓ GPS / VALUE VALIDATION
    ↓ REPLAY PROTECTION
    ↓ IDEMPOTENCY
    ↓ RULE ENGINE
    ↓ PERSISTENCE
    ↓ EVENT PUBLICATION
```

Aucune étape ne **DOIT** être sautée pour faire réussir l'ingestion.

### 7.4 Webhook Authentication & Security
- Utiliser lorsque supporté : HMAC, signature validation, secret tokens, mTLS, restrictions réseau de confiance, replay protection. Un payload contenant `provider = "flespi"` n'est **PAS** une authentification.
- Les endpoints webhook **DOIVENT** implémenter : authentication, provider validation, strict schema validation, body size max, timeout, rate limiting, replay protection, idempotency, device resolution, tenant resolution, timestamp validation, GPS validation, safe error handling.
- Ne jamais retourner : stack traces, secrets, erreurs DB, SQL, paths internes, données tenant, credentials provider.

### 7.5 Replay Protection & Idempotency
- Les événements télématiques **PEUVENT** être dupliqués, retryés, retardés, rejoués malicieusement. Le système **DOIT** empêcher les événements rejoués de générer des actions métier dupliquées. Utiliser : `event_id`, nonce, provider sequence number, timestamp window, signature cryptographique, unicité DB.
- Les événements anciens ou suspects **PEUVENT** être mis en quarantaine (au lieu d'être silencieusement rejetés) lorsqu'une investigation forensique est utile.
- L'idempotence **DOIT** être forcée au niveau DB quand techniquement possible. Identité préférée : `provider + external_device_id + event_id`. Fallback déterministe si `event_id` indisponible.
- Un événement télématique **NE DOIT PAS** créer plusieurs : alertes, work orders, appels IA, notifications, actions comptables.

### 7.6 Rate Limiting & Input Validation
- Rate limiting granulaire **DOIT** protéger : auth endpoints, password/reset, webhooks, telemetry ingestion, AI endpoints, SUPER_ADMIN APIs, exports, bulk operations. Le rate limiting télématique **DEVRAIT** considérer `provider + device + endpoint + IP`.
- Tous les inputs externes **DOIVENT** être validés via Zod ou équivalent strict. Rejeter : structures inconnues dangereuses, enums invalides, UUIDs malformés, timestamps invalides, NaN, Infinity, valeurs numériques impossibles, arrays inattendus, strings excessives, payloads surdimensionnés. Ne **PAS** utiliser `Record<string, any>` comme contrat API externe.

### 7.7 Timestamp & GPS Validation
- Rejeter ou mettre en quarantaine : timestamps impossibles, timestamps excessivement dans le futur, timestamps hors fenêtre historique acceptée, latitude/longitude invalides, NaN, Infinity, vitesse impossible, transitions d'odomètre impossibles.
- Les coordonnées GPS **DOIVENT** être validées avant traitement métier.

### 7.8 Real-Time Architecture
Ne **PAS** utiliser PostgreSQL/Realtime pour broadcaster chaque point GPS haute fréquence. Architecture préférée :
```text
Telemetry → Latest Vehicle State → SSE / WebSocket / Live Transport Channel
```
Realtime **PEUT** être utilisé pour : alertes, changements d'état flotte, changements de work order, événements métier, état véhicule consolidé. La télémétrie brute haute fréquence ne **DOIT PAS** devenir une tempête de broadcast DB.

### 7.9 Provider Lock-in Prohibition
- Les SDKs, modèles de payload, structures DB et concepts propriétaires provider-specific ne **DOIVENT PAS** fuir en dehors de la frontière de l'adapter. Le code provider-specific **DEVRAIT** rester sous `src/services/telemetry/providers/`. Le reste du système **DOIT** consommer des contrats provider-neutral.
- Remplacer Flespi $\rightarrow$ Traccar, Traccar $\rightarrow$ Flespi, ou Flespi $\rightarrow$ Local Gateway **NE DOIT PAS** exiger de modifications aux règles métier.
- **Test de remplacement provider (contrat) :** les scénarios Teltonika $\rightarrow$ Flespi, Teltonika $\rightarrow$ Traccar, Teltonika $\rightarrow$ Local Gateway, Manual Entry **DOIVENT** produire un comportement métier équivalent pour des événements canoniques équivalents.

### 7.10 Device Registry
`device_mappings` est le registre de confiance pour l'identité device externe. Il **DOIT** définir au minimum : identité du mapping, provider, identifiant device externe, véhicule, tenant, état actif/inactif.

Un webhook ne **DOIT PAS** créer d'identité device implicite.  
- Unknown device $\rightarrow$ `REJECT`.  
- Inactive device $\rightarrow$ `REJECT`.  
- Cross-tenant device $\rightarrow$ `REJECT`.  
- Unknown provider $\rightarrow$ `REJECT`.  
- Ambiguous mapping $\rightarrow$ `REJECT`.  
Le système ne **DOIT PAS** deviner la propriété d'un device.

Les identifiants externes sont provider-scoped. Ne **PAS** assumer que `(provider, external_device_id)` est globalement unique sans vérification de la spec provider. Les contraintes d'unicité **DOIVENT** refléter le namespace provider réel.

---

## 8. Decision Engine

### 8.1 Architecture Générale
Le Decision Engine est provider-independent et backend-owned. Il est composé de deux familles complémentaires de règles :
1. **Les 15 Règles Métier Déterministes (Piliers 1 à 4)** — spécifiques DZ, fiscalité, physique, réglementaire, achats.
2. **Les Règles Opérationnelles R1-R18** — safety, scheduling, inventory, cost, budget, réconciliation, variance, risk scoring, fuel anomaly, tires, doc compliance, etc.

Aucun provider ne **DOIT** modifier ces règles. Chaque règle **DOIT** rester pure (pas d'accès DB dans la fonction elle-même) et provider-independent, conformément à la convention R1-R7.

Le **Rule Manifest** (`src/services/decisionEngine/ruleManifest.ts`) est le registre canonique, énumérable, de chaque règle : `id`, `family`, `description`, `active`/`planned` status, call-site réel de production. Un test (`ruleManifest.test.ts`) **DOIT** asserter que chaque règle active a une liste de call-sites non vide. Ce manifest existe pour prévenir le mode de défaillance déjà observé (règles définies et testées mais sans aucun appelant en production).

### 8.2 Les 5 Piliers & Familles de Règles

#### Pilier 1 — Fiscal & Comptable (DGI / SCF)
| Code | Nom | Base Légale | Verrou |
| :--- | :--- | :--- | :---: |
| `RULE_09_RAS` | Retenue à la Source IBS & TVA Autoliquidée | Art. 156 CIDTA, Art. 83 CTCA | **OUI** |
| `RULE_10_GUARANTEE_WITHHOLDING` | Retenue de Garantie Marchés BTPH | Décret 15-247 | NON |
| `RULE_11_STAMP_DUTY` | Droit de Timbre & Plafond Espèces | Art. 258 Code du Timbre, Art. 169 CIDTA | **OUI** |
| `RULE_12_F20_FRANCHISE` | Achats en Franchise de Taxe (F20/AAPI) | Art. 42 CTCA | **OUI** |
| `RULE_13_VAT_FORFEITURE` | Déchéance des Droits de Déduction TVA | Art. 34 CTCA | **OUI** |

#### Pilier 2 — Télématique & Physique Déterministe
| Code | Nom | Base Physique | Verrou |
| :--- | :--- | :--- | :---: |
| `RULE_T01_CUSUM` | Siphonnage Carburant CUSUM + Compensation Thermique/Topo | Dilatation gasoil, Valhalla | NON |
| `RULE_T02_GHOST_REFUEL` | Plein Fantôme & Fraude Cartes Naftal | Surcapacité, vitesse max Valhalla | NON |
| `RULE_T03_CYLINDER_HEAD` | Anti-Voilage Culasse EWMA | $\Delta T$ huile-eau, $T_{\text{eau}}$ | NON |
| `RULE_T04_IDLE_WASTE` | Ralenti Prolongé Injustifié | J1939 RPM / PTO / vitesse | NON |
| `RULE_T05_CLUTCH_SLIP` | Micro-Glissement Embrayage | SPN 513/191/524 | NON |

#### Pilier 3 — Réglementaire & Sécurité Routière DZ
| Code | Nom | Base Réglementaire | Verrou |
| :--- | :--- | :--- | :---: |
| `RULE_R01_ENACTA` | Contrôle Technique Automobile Périodique | ENACTA, Arrêté 25 Joumada 1424 | **OUI** |
| `RULE_R02_DRIVING_HOURS` | Temps de Conduite & Repos | Code de la Route DZ, AETR | NON |
| `RULE_R03_COLD_CHAIN` | Intégrité Chaîne du Froid Reefer | Normes DSV Algérie | NON |

#### Pilier 4 — Achats, Magasins PDR & Atelier
| Code | Nom | Base | Verrou |
| :--- | :--- | :--- | :---: |
| `RULE_A01_THREE_WAY_MATCH` | Rapprochement 3-Voies (Facture / BC / BL) | SCF, NIF DGI | NON |
| `RULE_A02_SPARE_PARTS_SERIAL` | Traçabilité Sérialisée PDR | OEM, ratio 2.5x | NON |
| `RULE_A03_ODOMETER_CHECK` | Contrôle Odométrique | CAN SPN 245, $\pm 50\text{ km}$ | NON |

#### Pilier 5 — Opérationnel & Maintenance (R1-R18)
| Code | Nom | Famille |
| :--- | :--- | :--- |
| `R1` | Critical Safety (fault critique $\rightarrow$ Unsafe/Red + dispatch removal) | Safety |
| `R2` | Schedule Conflict (départ < 3j + maintenance ouverte) | Scheduling |
| `R3` | Inventory Reservation (WO create: reserve, close: deduct) | Inventory |
| `R4` | Total Repair Cost (labor + parts) | Cost |
| `R5` | Budget Prioritization (severity 40% + days 30% + ROI 30%) | Budget |
| `R6` | Telemetry Reconciliation (incident sans fault $\rightarrow$ WO investigation) | Reconciliation |
| `R7` | Strategic Variance (actual vs projected > 10% $\rightarrow$ audit flag) | Variance |
| `R8` | Predictive Maintenance Readiness & Risk Scoring (rules-based, pas ML) | Risk |
| `R11` | Fuel consumption anomaly (baseline 90 jours glissants) | Fuel |
| `R12` | Tire condition (tread, rotation, pressure) | Tire |
| `R13` | Vehicle regulatory document compliance (insurance, inspection) | Compliance |
| `R9`, `R10`, `R14`-`R17` | (planifiées dans le manifest) | — |
| `R18` | Continuous learning — offline pipeline, **PAS** dans le shape synchrone `evalRuleRn(...)` | Learning |

> [!NOTE]
> **Chevauchement géré :** `R13` (compliance doc) et `RULE_R01_ENACTA` opèrent sur des périmètres complémentaires (`R13` = fenêtre d'expiration générique multi-documents, `R01` = verrou opérationnel strict sur le PV ENACTA).  
> `R11` (fuel anomaly) et `RULE_T01_CUSUM` sont complémentaires (`R11` = baseline statistique, `T01` = CUSUM topographique).  
> `R12` (tires) et `RULE_A02_SPARE_PARTS_SERIAL` sont complémentaires (`R12` = état, `A02` = traçabilité cycle de vie).

### 8.3 Configuration Hiérarchique 4 Niveaux (`engine_rules_config`)
La configuration unique par `tenant_id` échoue sur le terrain réel. Le moteur résout chaque paramètre selon la priorité décroissante :
- **Niveau 4 — Contextuel Spécifique :** `asset_id`, `vehicle_model`, `cargo_type`, `part_category`
- **Niveau 3 — Surcharge Organisation :** `tenant_id`
- **Niveau 2 — Profil d'Activité / Wilaya :** `activity_pack`, `wilaya_code`
- **Niveau 1 — Référence Nationale par Défaut :** `GLOBAL` / Pack Algérie SuperAdmin

L'algorithme de résolution **DOIT** intégrer un `scope_priority` pondéré et des contraintes d'unicité/exclusion bi-temporelles, pas seulement `tenant_id NULLS LAST`. Le `ORDER BY` **DOIT** être `scope_priority DESC, valid_from DESC` avec tie-breakers stables (`recorded_at DESC, id`).

### 8.4 Bi-Temporalité
Les règles légales évoluent avec les Lois de Finances (LF 2024, 2025, 2026, 2027) ou décrets exécutifs. Une facture de 2024 auditée en 2026 **DOIT** être évaluée avec les règles fiscales en vigueur à sa date d'émission (`asOf`), et non avec les règles courantes.

Chaque entrée de paramètre intègre les coordonnées bi-temporelles (`version`, `valid_from`, `valid_to`, `recorded_at`, `superseded_at`, `legal_reference`, `legal_source_hierarchy`, `source_hash`). La résolution **DOIT** filtrer sur :
```sql
valid_from <= asOf AND asOf < valid_to 
AND recorded_at <= knownAt 
AND (superseded_at IS NULL OR superseded_at > knownAt)
```

### 8.5 Tenant-Configurable Rule Parameters
Les seuils/poids préalablement hardcodés (scoring R5 par type, plage pression R12, fenêtre alerte R13, poids risque R8) **PEUVENT** être overridés par tenant via `tenant_rule_config` et résolus via `RuleConfigResolver`.

**Précédence :** surcharge VEHICLE > surcharge TENANT > défaut GLOBAL plateforme > défaut code-level hardcodé de l'appelant. Un tenant qui ne configure rien tombe toujours sur le défaut code — aucune ligne n'a besoin d'être seedée pour qu'une règle fonctionne.

Ne **PAS** forcer une config transverse non-liée à une règle (ex. priorité provider télématique) dans cette table — sa colonne `rule_id` est contrainte `CHECK` sur R1-R18. La configuration plateforme non-règle appartient ailleurs.

### 8.6 Moteur Stateful J1939 (T03, T04, T05, R03)
Ces règles ne peuvent être évaluées sur un point isolé sans risque de faux positifs massifs. Elles nécessitent un moteur stateful :
- **T03 (Culasse) :** fenêtre glissante 180 s, double confirmation.
- **T04 (Ralenti) :** session de stationnement continue 20 min sans PTO, machine à états formelle (`RUNNING` $\rightarrow$ `IDLE_CANDIDATE` $\rightarrow$ `IDLE_ACCUMULATING` $\rightarrow$ `IDLE_LEGITIMATE_PTO` | `IDLE_CRITICAL_ALERT` $\rightarrow$ `STOPPED`).
- **T05 (Embrayage) :** fenêtre continue 5.0 s sous charge moteur $\ge 70\%$.
- **R03 (Chaîne du Froid) :** filtre EWMA 25 min pour inertie thermique cargo.

- **Double couche de stockage :** Redis (L1, état in-flight, TTL 2h, Lua atomique) + TimescaleDB (L2, immuable, replay forensique trié par `device_timestamp`).
- **Sémantique temporelle :** event-time déterministe (`device_timestamp`), jamais processing-time. Watermark 120s en zone couverte, jusqu'à 72h pour rafales Store-and-Forward sahariennes. Déduplication absolue sur `(asset_id, device_timestamp, sequence_counter)`.
- **Double confirmation anti-parasite :** alerte émise si `Condition(Packet_N) AND Condition(Packet_N+1)`, sinon `TRANSIENT_GLITCH` sans alerte opérationnelle ($\Delta t < 3\text{ s}$).
- **Data Quality Flags :** `SPN_UNAVAILABLE`, `SENSOR_DISCONNECTED`, `DOOR_SWITCH_MISSING`, `BURST_OUT_OF_ORDER`, `SIGNAL_NOISE_OUTLIER` — règle mise en sommeil ou tolérance étendue selon le flag, jamais de fausse alerte.

### 8.7 Verrou Légal Inviolable (`is_locked_by_law`)
- Les paramètres légaux verrouillés (`is_locked_by_law = TRUE`) sont imposés par la DGI / l'État algérien. Modification impossible par le tenant sous peine de violation RLS et `ForbiddenException`.
- **Règle de shadowing interdite :** il est interdit de créer une surcharge `tenant_id`, `asset_id`, `vehicle_model`, `cargo_type` ou toute autre surcharge de scope inférieur pour un paramètre dont l'ancêtre global est `is_locked_by_law = TRUE`. Sans cette contrainte, la priorité de scope permettrait d'écraser silencieusement la valeur légale. Contrainte DB et/ou contrôle service **DOIVENT** faire respecter cette interdiction, avec test RLS dédié.
- **Visa légal formel :** `is_locked_by_law = TRUE` n'est pas une simple coche. Il exige un visa cryptographique Ed25519 via `PublicationGateValidator` (workflow Maker-Checker : `DRAFT` $\rightarrow$ `REVIEW_PENDING` $\rightarrow$ `SIGNED_EXPERT` $\rightarrow$ `PUBLISHED_ACTIVE` $\rightarrow$ `SUPERSEDED`). Gouvernance des clés à formaliser : HSM, rotation, révocation, registre des clés publiques, séparation Maker/Checker réellement appliquée par RBAC.

---

## 9. Différenciateurs DocteurFlotte (Maintenance 5.0)

### 9.1 Matrice des 5 Générations
| Génération | Paradigme | Limite / Rupture |
| :--- | :--- | :--- |
| **1.0 Réactive** | Casse sur route, dépannage d'urgence | Immobilisation lourde |
| **2.0 Préventive aveugle** | Intervalles calendaires fixes | Jet de lubrifiants encore viables |
| **3.0 Conditionnelle** | Voyants tableau de bord | Alerte tardive (>95°C, usure déjà amorcée) |
| **4.0 Prédictive statistique** | Modèles ML boîte noire | Faux positifs, pas de chiffrage rentabilité |
| **5.0 Prescriptive souveraine (DocteurFlotte)** | Physique déterministe 0 DA, arbitrage SAD $\rightarrow$ ADS, assistant Darja | **Rupture** |

### 9.2 Les 6 Organes & Physique Déterministe
Modélisation physique explicable (XAI) sans boîte noire des 6 organes d'usure :
1. `ENGINE_OIL` : cinétique d'oxydation d'Arrhenius ($E_a/R = 6\,500\text{ K}$), sévérité thermique et viscosité cSt.
2. `BATTERY_CRANKING` : SOH dynamique CVHI (chute de tension minimale de démarrage $V_{\text{min}} > 9.60\text{ V}$, impédance interne).
3. `BRAKE_PADS` : loi tribologique d'Archard (énergie dissipée cumulée $W = \frac{1}{2}m\Delta v^2$, dévers routier).
4. `COOLING_SYSTEM` : modèle différentiel thermique EWMA ($\Delta T = |T_{\text{huile}} - T_{\text{eau}}|$) pour prévenir le voilage culasse.
5. `DPF_FILTER` : bilan massique d'accumulation de suie et contre-pression d'échappement (mbar).
6. `TRANSMISSION_DRIVETRAIN` : micro-glissement sous couple J1939 (SPN 524 / SPN 191) et cisaillement fluide de pont $80\text{W}90$.

### 9.3 Calibrage Bioclimatique 58 Wilayas
`ALGERIA_58_WILAYAS_PROFILES` : Tell côtier (humidité, ralenti urbain), Steppes et Hauts-Plateaux (cols montagneux, amplitude $-5^\circ\text{C}$ à $40^\circ\text{C}$), Sahara profond (canicule jusqu'à $49^\circ\text{C}$, vents de sable, silice abrasive, pistes isolées).

### 9.4 Arbitrage SAD $\rightarrow$ ADS en DZD
- Coût d'Action Préventive Immédiate vs Risque Financier d'Inaction (casse, pénalités, immobilisation).
- Forfait remorquage désertique : **$75\,000\text{ DZD}$** (Ouargla, Tamanrasset, In Salah, Adrar) vs **$35\,000\text{ DZD}$** Nord/Tell.
- Coût d'immobilisation journalière : **$25\,000\text{ DZD/jour}$**.
- Calcul opposable de l'Économie Nette (DZD) et du ratio de ROI, avec suggestion d'actifs de substitution de la flotte.

### 9.5 Les 7 Innovations de Rupture
1. **Huissier & Greffier Juridique CUSUM Anti-Fraude + DET PDF SHA-256** (compensation topographique Valhalla, dévers routier, déport sonde).
2. **IA Souveraine Embarquée Ollama Qwen 2.5 1.5B + Routeur dialectal Darja** (`darja-intent-router.service.ts`, short-circuit déterministe < 50 ms sans LLM).
3. **Coffre de Connaissances RAG OEM :** 62 manuels constructeurs, `oem_technical_specifications`, BM25 + `pg_trgm`, zéro hallucination.
4. **Mode 0 & Réconciliation Naftal :** CSV/Excel/OCR, contrôle odométrique Valhalla, `ODOMETER_DISCREPANCY_ALERT`.
5. **Anti-Echo Storm + Passerelle ERP 1-Clic :** `anomaly_cooldown_ledger` 72h, export PC Compta (CSV SCF DGI), Sage 100, Odoo, SAP PM.
6. **Scanner OCR Naftal & Bilans Carburant Dynamiques :** prix résolus via `SystemConfig` / barèmes nationaux (zéro hardcode).
7. **Cockpit MapLibre 58 Wilayas + PWA DVIR Offline-First :** cartographie vectorielle souveraine, IndexedDB, photos WebP, signatures déconnectées.

### 9.6 Les 5 Modules Stratégiques Souverains
Détaillés en §2 du contrat historique v3.2 (Huissier CUSUM, IA souveraine, RAG OEM, Mode 0 Naftal, Anti-Echo + ERP). Ces modules **DOIVENT** rester alignés sur les piliers de règles et le moteur stateful décrits en §8.

---

## 10. Réglementaire, Fiscal & Souveraineté

### 10.1 Fiscalité DGI
- NIF, NIS, RC, AI, Timbre fiscal.
- Taux RAS 30% (Art. 156 CIDTA), TVA autoliquidée 19% (Art. 83 CTCA).
- Plafond espèces $1\,000\,000\text{ DZD}$ (Art. 169 CIDTA).
- Déchéance TVA 20 Décembre N+1 (Art. 34 CTCA).
- Conversion FX Banque d'Algérie à la date du fait générateur (Art. 14 CTCA), `Decimal.clone({ precision: 28, rounding: ROUND_HALF_UP })`, `EngineMath.roundDzd(value)`.
- Comptes SCF : 447200, 445660, 445760, 445780, 445790, 411700, 411000, 401000.

### 10.2 ENACTA
- Périodicités : VL 12 mois, VUL/PL/Engins/TMD 6 mois.
- Alertes J-30, J-15, J-7.
- Blocage mission à J+1 via `RegulatoryGateService.validateMissionDispatch()`. Verrou inviolable dans le module Dispatch.

### 10.3 Loi 18-07 ANPDP
- Aucune PII (nom chauffeur, téléphone, NIN, plaque, raison sociale) ne **DOIT** sortir vers un tiers (Flespi, cartographie externe, LLM cloud).
- Coupe-feu applicatif `Law1807SanitizerMiddleware` actif sur toutes les routes.
- Seul l'identifiant matériel pseudonymisé (`device_uuid`) est toléré vers les passerelles matérielles.
- Les paramètres de règle ne manipulent ni ne stockent de PII. Seuls `asset_id`, `device_uuid`, `wilaya_code` sont traités.

### 10.4 Souveraineté de Déploiement
DocteurFlotte **DOIT** supporter plusieurs modes de déploiement :
- **MODE A — CLOUD :** PostgreSQL managé + application cloud + provider IoT externe.
- **MODE B — SELF-HOSTED :** Docker + PostgreSQL 16 + TimescaleDB + NestJS + Next.js + Redis + Traccar self-hosted.
- **MODE C — ALGÉRIEN SOUVERAIN :** infrastructure algérienne + DB self-hosted + backend self-hosted + frontend self-hosted + gateway IoT locale.

Aucune logique métier ne **DOIT** exiger : Supabase Cloud, Vercel, Flespi, Traccar, Teltonika, ou tout cloud étranger. Ces composants sont remplaçables.

**Roadmap souveraineté IoT :**
`LEVEL 1` (Cloud + Flespi/Traccar) $\rightarrow$ `LEVEL 2` (Cloud + gateway client) $\rightarrow$ `LEVEL 3` (Self-hosted DocteurFlotte + Traccar/Flespi) $\rightarrow$ `LEVEL 4` (Hébergement algérien + gateway locale) $\rightarrow$ `LEVEL 5` (Fully sovereign : Device $\rightarrow$ Local Gateway $\rightarrow$ DocteurFlotte $\rightarrow$ PostgreSQL $\rightarrow$ Decision Engine, zéro processeur étranger obligatoire).

---

## 11. Audit, Observabilité & Résilience

### 11.1 Audit Ledger Hash-Chain
Toute mutation d'un paramètre (SuperAdmin DZ ou Tenant) et toute décision juridique critique (rejet déduction TVA, alerte CUSUM transmise) **DOIT** être consignée dans une table append-only scellée par hachage cryptographique :
- `sequence_id BIGSERIAL`, `audit_uuid`, `tenant_id`, `rule_code`, `param_key`, `action_type`, `old_value JSONB`, `new_value JSONB`, `legal_justification`, `actor_user_id`, `actor_ip_address`, `recorded_at`, `previous_record_hash`, `record_hash`.
- **Anti-fork :** `pg_advisory_xact_lock(hashtext('engine_rules_audit_ledger_global_lock'))` avant récupération de la dernière empreinte, sérialisation canonique RFC 8785, insertion atomique.
- **Permissions WORM :** `REVOKE UPDATE, DELETE, TRUNCATE ON engine_rules_audit_ledger FROM PUBLIC, df_tenant_role`. Rôle insert-only dédié.
- **Détection :** job périodique de vérification de chaîne, détection de trous de séquence, `df_engine_rules_audit_chain_breaks_total` métrique critique.
- **Ancrage :** ancrage périodique externe ou stockage WORM pour valeur forensique réelle.
- **Scalabilité :** mesurer le débit, prévoir partitionnement par tenant ou période si nécessaire.

### 11.2 Audit Log vs Audit Logs
Deux tables différentes, deux audiences différentes — ne pas les confondre, ne pas assumer que l'une est legacy :
- `audit_log` (singulier) — piste d'audit métier tenant-scoped (`entity_type`, `entity_id`, `before`, `after`, `actor_id`, `actor_role`, `tenant_id`, `created_at`), RLS par tenant. Toutes les nouvelles écritures d'audit métier server-side (véhicule CRUD, work orders, fuel, incidents, transitions lifecycle/safety-gate) **DOIVENT** utiliser `src/services/auditLogService.ts` (`recordServerAudit`). Lectures frontend via `src/services/auditService.ts` (`getAuditTrail`) et `FleetContext.getAuditTrailForVehicle`.
- `audit_logs` (pluriel) — piste d'audit cross-tenant de la console platform-admin (`entity_name`, `previous_value`, `new_value`, `user_role`, `user_email` ; pas de JSONB before/after). Écrite par `platformAdminService.server.ts` (`logAction()`) pour toute action console `SUPER_ADMIN`. Lue par `getPlatformAuditLogs()` / `getSystemMetrics()`. Également écrite directement par `assign_driver_to_vehicle()` (RPC réelle, `driverService.assignDriverToVehicle`).

> [!NOTE]
> **Incohérence connue non résolue :** `update_vehicle_lifecycle()` écrivait initialement dans `audit_logs` (pluriel), puis la migration `20260847000000` l'a déplacé vers `audit_log` (singulier) sur un raisonnement erroné. Un événement `VEHICLE_LIFECYCLE_CHANGED` est donc visible dans l'audit tab tenant mais **PAS** dans la vue cross-tenant platform-admin, contrairement à `DRIVER_ASSIGNED` du RPC frère. Décision produit non tranchée — ne pas "corriger" silencieusement dans un sens ou l'autre sans vérifier.
>
> **Anti-pattern historique résolu :** 7 sites d'écriture server-side (`workOrders.ts` $\times 2$, `maintenance.ts`, `incidents.ts`, `fuel.ts`, `vehicles.ts` $\times 2$) écrivaient dans `audit_log` avec des noms de colonnes qui ne matchaient aucune des deux tables (`resource_type`, `resource_id`, `details`) et ne vérifiaient jamais l'erreur retournée — chaque écriture échouait silencieusement. Corrigé via `recordServerAudit`. Ne pas réintroduire de `.from('audit_log').insert(...)` bespoke.

### 11.3 Observabilité
- La production **DOIT** fournir une observabilité suffisante pour diagnostiquer : échecs requête, rejet webhook, échec résolution device, échec résolution tenant, échec provider, télémétrie dupliquée, échec exécution règle, échec IA, échec DB, échec auth.
- Utiliser : `request_id`, `correlation_id`, logs structurés (avec `tenant_id`, `rule_code`, `scope`, `version`), métriques, health checks, traces distribuées.
- **Métriques Prometheus dédiées (contrat) :**
  - `df_engine_rules_evaluations_total`
  - `df_engine_rules_evaluation_duration_seconds` (histogram, buckets 1/5/10/25/50/100 ms)
  - `df_engine_rules_cache_hits_total` (L1/L2)
  - `df_engine_rules_cache_misses_total`
  - `df_engine_rules_locked_violations_total`
  - `df_engine_rules_audit_chain_breaks_total`
  - `df_engine_rules_stateful_glitches_total`
- **SLO mesurés :** P95 < 15 ms, P99 < 45 ms, cache hit (L1+L2) $\ge 99.2\%$.
- **Alerting :** dérive de règles, fallback global anormal, hash-chain cassée, backlog outbox, taux de glitch anormal.
- Ne **JAMAIS** logger de secrets.

### 11.4 Business Continuity
Si les services suivants tombent : Flespi, Traccar, Teltonika gateway, Ollama (LLM local), Realtime, provider IoT externe — DocteurFlotte **DOIT** continuer à opérer sur les capacités qui n'en dépendent pas.

Exemples :
- Flespi indisponible $\rightarrow$ Mode Manuel/Déclaratif continue.
- Ollama indisponible $\rightarrow$ règles déterministes R1-R18 + 15 Règles Métier continuent.
- Realtime indisponible $\rightarrow$ opérations DB transactionnelles continuent.
- Télémétrie indisponible $\rightarrow$ workflows maintenance continuent.

### 11.5 Backup & Disaster Recovery
La production **DOIT** définir : RPO, RTO, fréquence backup, rétention, chiffrement, offsite, procédure restore, test restore. Un backup n'est **PAS** considéré opérationnellement validé tant que le restore n'a pas été testé. Le déploiement souverain **DOIT** maintenir la résidence backup selon les exigences client et réglementations applicables (Loi 18-07).

---

## 12. IA Souveraine & Autorité Décisionnelle

L'IA est consultative.

**Interdit :** `React → Ollama → Work Order`  
**Requis :**
```text
Telemetry → Rule Engine → Anomaly → Predictive AI → Validation → Decision → Work Order / Alert
```

L'IA **NE DOIT PAS** directement :
- modifier l'identité tenant ;
- changer les permissions ;
- créer des utilisateurs privilégiés ;
- bypass RLS ;
- approuver des actions financières ;
- clôturer des work orders ;
- changer le statut de sécurité sans validation déterministe.

Les défaillances IA **NE DOIVENT PAS** désactiver les règles déterministes R1-R18 + 15 Règles Métier.

Contrôles requis : timeout, retry limit, cooldown, deduplication, confidence threshold, explainability, audit, circuit breaker, deterministic fallback.

Le LLM est 100% auto-hébergé sous **Ollama Qwen 2.5**, exécuté localement sur CPU (3 threads). Zéro dépendance cloud externe. Aucune donnée ne quitte le réseau de l'entreprise.

---

## 13. Anti-Patterns & Interdictions Absolues

- **Zéro Constante Métier ou Tarif en Dur :** prix carburant, forfaits dépannage/remorquage, taux TVA (via `ALGERIA_FISCAL_RATES`), paramètres régionaux $\rightarrow$ `SystemConfig` / `country_pack_dz` / `engine_rules_config` uniquement.
- **Zéro Fuite Multi-Tenant :** tout SQL d'exploitation transite par le contexte tenant validé avec RLS stricte (`df_tenant_role`). Contournement par superuser proscrit.
- **Zéro Violation Loi 18-07 :** aucune PII sortante. `Law1807SanitizerMiddleware` actif.
- **Zéro Donnée Démo en Environnement Réel & Zéro Mock Inline UI :** isolation hermétique `data_origin = 'DEMO'`, modules dynamiques sous `@/lib/simulation-sandbox/`, bundle production 0 Ko de mock. Pages UI affichent un Empty State explicite si le parc est vierge.
- **Zéro Déclaration Sans Preuve :** aucun statut PASS sans tests exécutés, code retour vérifié, logs inspectés.
- **Zéro Mock Database :** code production utilise la persistance réelle. Fixtures autorisées uniquement en tests.
- **Préservation de l'Hôte :** ne jamais stopper ou altérer un conteneur, port ou processus hôte extérieur.
- **Zéro Modification Silencieuse de R1-R7 (et R1-R18)** sans sign-off explicite.
- **Zéro Réintroduction de `.from('audit_log').insert(...)` bespoke** — utiliser `recordServerAudit`.
- **Zéro Surcharge d'un Paramètre Légal Verrouillé** via scope inférieur (shadowing interdit).
- **Zéro `as any` / `@ts-ignore` / `@ts-expect-error`** pour résoudre une erreur de type, sauf raison architecturale exceptionnelle documentée.
- **Zéro Désactivation de RLS, bypass auth, affaiblissement validation, suppression de tests pour CI verte, modification de contrôles sécurité pour faire marcher une feature.**

---

## 14. Exigences de Test

Avant de déclarer une fonctionnalité sécurité-sensible `VERIFIED`, exécuter là où l'environnement le permet :

```text
pnpm --filter @docteurflotte/contracts build
pnpm --filter @docteurflotte/web typecheck
pnpm --filter @docteurflotte/api test
pnpm --filter @docteurflotte/web test
node scripts/guardrails/lint-zero-hardcode-ui.cjs
secret scanning
security tests
```

**Catégories de tests sécurité requis :**
authentication, authorization, tenant isolation, RLS, malformed payload, unknown provider, unknown device, inactive device, cross-tenant device, replay, idempotency, rate limiting, oversized payload, invalid timestamp, invalid GPS, Service Role misuse, SUPER_ADMIN authorization, shadowing d'un paramètre légal verrouillé, hash-chain anti-fork, RLS asset (`asset_id` appartenant à un autre tenant), spoofing `app.system_context`.

**Tests de charge/chaos requis :**
résolution 4 niveaux sous concurrence, outbox invalidation < 150 ms, reconstruction état J1939 sur 1000+ paquets désordonnés, soak test Redis/TimescaleDB, chaos Redis/TimescaleDB.

---

## 15. Qualité TypeScript

- Ne **PAS** résoudre les erreurs de type avec `as any`, `@ts-ignore`, `@ts-expect-error`, sauf raison architecturale exceptionnelle documentée.
- Approche préférée : types DB corrects, types de domaine corrects, interfaces, nullabilité, generics, validation runtime.
- Une erreur de compilation **DOIT** être fixée à sa source.

---

## 16. Change Management

Avant de modifier un composant architectural :
1. Identifier les modules affectés.
2. Identifier les dépendances DB.
3. Identifier les dépendances R1-R18 + 15 Règles Métier.
4. Identifier les frontières de sécurité.
5. Identifier les frontières tenant.
6. Identifier les frontières provider.
7. Identifier les tests existants.
8. Faire le plus petit changement sûr.
9. Exécuter les tests pertinents.
10. Rapporter les échecs honnêtement.

Ne **PAS** réécrire des composants non-liés. Ne **PAS** introduire de features non sollicitées. Ne **PAS** modifier R1-R18 ou les 15 Règles Métier silencieusement.

---

## 17. Definition of Done (DoD — Standard Classe Mondiale)

Une tâche n'est déclarée `PASS` que si **100 %** des critères suivants sont remplis :

- [ ] **Alignement Fonctionnel :** conforme à [`MASTER_SPEC.md`](file:///e:/docteurflotte_2027_world_class/MASTER_SPEC.md) et au paradigme Maintenance 5.0 sans bouchon ni simulation de façade.
- [ ] **Honnêteté Fonctionnelle par Palier (3 Tiers) :** respect strict des capacités `telemetry_tier` (`MODE_0_DECLARATIVE`, `MODE_1_GNSS`, `MODE_2_CAN_J1939`).
- [ ] **Isolation Multi-Tenant :** requêtes SQL filtrées par tenant avec contexte RLS PostgreSQL Fail-Closed (`df_tenant_role`).
- [ ] **Invariant DEVICE $\rightarrow$ VEHICLE $\rightarrow$ TENANT** vérifié par contrainte DB ou test dédié.
- [ ] **Souveraineté Loi 18-07 :** zéro PII émise ; `Law1807SanitizerMiddleware` actif.
- [ ] **Zéro Hardcode :** constantes métier injectées dynamiquement depuis `SystemConfig` / `ALGERIA_FISCAL_RATES` / `engine_rules_config`.
- [ ] **Isolation Démo / Production :** validée par `scripts/guardrails/lint-zero-hardcode-ui.cjs` (0 mock inline).
- [ ] **Résilience Données IoT :** tolérance rafales Store-and-Forward triées `device_timestamp` ; DVIR PWA Offline-First IndexedDB.
- [ ] **Adaptation Algérie :** DZD, forfaits sahariens (75 000 DZD Sud vs 35 000 DZD Nord), profils 58 Wilayas, bilingue FR/AR (RTL).
- [ ] **Adaptation Provider-Agnostic :** aucune logique métier ne contient `if provider === "flespi"` ou équivalent. Test de remplacement provider (Flespi $\leftrightarrow$ Traccar $\leftrightarrow$ Local Gateway $\leftrightarrow$ Manual) passe.
- [ ] **Audit :** mutations critiques écrites via `recordServerAudit` ou `platformAdminService.logAction()` ; hash-chain intègre.
- [ ] **Qualité Validée :** `pnpm typecheck` 0 erreur TypeScript, 100% suites Jest et Vitest vertes.
- [ ] **Preuve Exécutable :** statut `VERIFIED` uniquement si preuve fournie (test, migration appliquée, inspection DB, test RLS, test HTTP, test webhook réel).

> [!IMPORTANT]
> Pour les fonctionnalités sécurité-sensibles, **DONE = VERIFIED**, pas seulement IMPLEMENTED.

---

## 18. Règle Finale de l'Agent & AI Agent Governance

### Règle Finale de l'Agent
En cas d'incertitude :
- **NE PAS DEVINER.**
- **NE PAS INFÉRER L'IDENTITÉ.**
- **NE PAS INFÉRER LE TENANT.**
- **NE PAS INFÉRER LA PROPRIÉTÉ D'UN DEVICE.**
- **NE PAS INFÉRER LA STRUCTURE DB.**
- **NE PAS BYPASSER LA SÉCURITÉ.**
- **NE PAS DÉCLARER SUCCÈS SANS PREUVE.**
- **STOP et signaler la condition bloquante.**

Le comportement sûr valide est :
```text
REJECT + LOG SAFELY + PRESERVE DATA + REPORT THE FAILURE
```
DocteurFlotte **DOIT** fail closed plutôt que de devenir silencieusement insecure.

### AI Agent Governance
Un agent IA de codage n'est jamais une autorité sur : sécurité, isolation tenant, RLS, intégrité DB, production readiness, compliance, règles métier. L'agent **DOIT** fournir une preuve exécutable pour chaque affirmation de complétion.

L'agent **NE DOIT PAS** : utiliser `as any` pour bypass une erreur de type, désactiver RLS, bypass authentication, affaiblir validation, supprimer des tests pour CI verte, modifier des contrôles de sécurité pour faire marcher une feature, marquer des changements DB `VERIFIED` sans inspecter la vraie base.

Quand la preuve est indisponible, le statut **DOIT** être `NOT VERIFIED`.

---

## 19. Protocole d'Exécution & Cycle en 7 Étapes

1. **Reconnaissance Initiale :** vérifier l'état Git (`git status`) et charger les variables d'environnement via `. .\scripts\load-env.ps1`.
2. **Cadrage Métier & Algérie-First :** relier la tâche aux spécifications [`MASTER_SPEC.md`](file:///e:/docteurflotte_2027_world_class/MASTER_SPEC.md), vérifier impacts réglementaires (Loi 18-07, DZD, FR/AR RTL, mode hors-ligne).
3. **Activation des Compétences :** consulter les guides et compétences applicables avant implémentation.
4. **Développement TDD :** écrire et exécuter les tests automatisés (incluant cas d'erreur réseau, données décalées, tentatives cross-tenant).
5. **Chaîne de Validation Locale :**
   - `pnpm --filter @docteurflotte/contracts build`
   - `pnpm --filter @docteurflotte/web typecheck`
   - `pnpm --filter @docteurflotte/api test` (100% suites vertes)
6. **Contrôle Souveraineté & Zero Hardcode :** vérifier absence de chaînes en dur, IPs externes non autorisées, données nominatives dans les flux.
7. **Compte Rendu & Traçabilité :** rédiger le rapport factuel au format strict du §21.

---

## 20. Environnement Local

Sous **Windows / PowerShell** avec **Docker Compose** :

```powershell
# 1. Chargement instantané des variables et détection des runtimes locaux
. .\scripts\load-env.ps1

# 2. Démarrage de l'infrastructure locale isolée (Postgres 5434, Redis 6380, Traccar 8085)
docker compose -f infra/compose.yaml up -d

# 3. Lancement du serveur NestJS API (Port 3001)
cd apps/api; node --max-old-space-size=2048 dist/main.js

# 4. Lancement du serveur Next.js Frontend (Port 3000)
cd apps/web; pnpm dev

# 5. Exécution complète des suites de tests automatisés
pnpm --filter @docteurflotte/api test
pnpm --filter @docteurflotte/web test

# 6. Vérification TypeScript stricte
pnpm --filter @docteurflotte/contracts build
pnpm --filter @docteurflotte/web typecheck
```

---

## 21. Format de Compte Rendu Final Obligatoire

À l'issue de chaque session de travail ou livraison, produire ce bloc exact :

```text
STATUT : PASS | PARTIAL | BLOCKED | NOT VERIFIED
GATE / EPIC : [Numéro et nom de l'EPIC dans docs/development-plan-master-spec.md]
OBJECTIF : [Description concise de la valeur livrée]
CHANGEMENTS : [Fichiers majeurs créés ou modifiés]
COMMIT : [Hash court du commit Git ou mention "Non commité"]
DURÉE : [Durée constatée]
TESTS EXÉCUTÉS : [Commande exacte + résumé chiffré des résultats]
TESTS NON EXÉCUTÉS : [Justification factuelle ou "Aucun"]
SÉCURITÉ & LOI 18-07 : [Preuve de validation RLS + absence de fuite PII]
SPÉCIFICITÉS ALGÉRIE & PERFORMANCE : [Conformité DZD/ENACTA/Naftal, i18n FR/AR, impact TimescaleDB]
DONNÉES / MIGRATIONS : [Migrations appliquées ou "Aucune"]
PREUVES : [Référence aux tests/migrations/inspections exécutées pour statut VERIFIED]
DÉCISIONS EN ATTENTE DU FONDATEUR : [Points bloquants ou mentions PROPOSÉ]
DETTE TECHNIQUE CRÉÉE : [Dette identifiée ou "Aucune"]
RESTANT À FAIRE : [Prochaine étape logique du plan directeur]
PROCHAINE ACTION : [Une seule action immédiate et concrète]
```

---

## 22. Référentiel Documentaire

| Niveau | Document Clé | Description |
| :---: | :--- | :--- |
| **0** | [`MASTER_SPEC.md`](file:///e:/docteurflotte_2027_world_class/MASTER_SPEC.md) | Spécification Maîtresse Intégrale v2.0+ (Architecture, Physique, Algorithmes). |
| **0** | [`docs/development-plan-master-spec.md`](file:///e:/docteurflotte_2027_world_class/docs/development-plan-master-spec.md) | Plan Directeur d'Ingénierie v3.0 par Épopées (EPIC 1 à 6). |
| **1** | [`docs/country-packs/dz-algeria.md`](file:///e:/docteurflotte_2027_world_class/docs/country-packs/dz-algeria.md) | Pack Réglementaire & Métier Algérie (58 Wilayas, ENACTA, Fiscalité DGI, Naftal). |
| **1** | [`docs/roadmap.md`](file:///e:/docteurflotte_2027_world_class/docs/roadmap.md) | Feuille de route vivante et Quality Gates 0 à 7. |
| **1** | [`docs/architecture/core-architecture.md`](file:///e:/docteurflotte_2027_world_class/docs/architecture/core-architecture.md) | Multi-tenant RLS, Traccar, TimescaleDB, mobile offline, sécurité. |
| **2** | [`docs/agent-roles/`](file:///e:/docteurflotte_2027_world_class/docs/agent-roles/) | Rôles spécialisés : Architecte, Télématique, Prédictif, Réglementaire, UX Terrain, Relecteur. |
| **2** | [`docs/architecture/threat-model.md`](file:///e:/docteurflotte_2027_world_class/docs/architecture/threat-model.md) | Analyse STRIDE par module réel du monorepo. |
| **3** | [`.agents/skills/`](file:///e:/docteurflotte_2027_world_class/.agents/skills/) | Procédures d'ingénierie et compétences spécialisées. |
| **Réf.** | [`packages/decision-engine/`](file:///e:/docteurflotte_2027_world_class/packages/decision-engine/) | Primitives mathématiques exactes (`Decimal.clone()`, `roundDzd`), moteur AST d'évaluation, audit immuable SHA-256, `PublicationGateValidator` Ed25519. |
| **Réf.** | `src/services/decisionEngine/ruleManifest.ts` | Registre canonique énumérable de chaque règle active/planifiée et ses call-sites. |
| **Réf.** | `src/services/decisionEngine/ruleConfigResolver.ts` | Résolution `GLOBAL > TENANT > VEHICLE` pour overrides de paramètres de règle. |

---

## 23. Synthèse de la Fusion v4.0 — Ce que DocteurFlotte Gagne

Ce contrat v4.0 est strictement supérieur à la somme des deux documents fusionnés. Il :

1. **Conserve l'âme DocteurFlotte :** Maintenance 5.0, physique déterministe, 58 Wilayas, SAD $\rightarrow$ ADS DZD, souveraineté Loi 18-07, 7 innovations, 5 modules stratégiques, 15 Règles Métier DZ.
2. **Absorbe la rigueur sécurité NextTransit :** Zero Trust, status model (`CONTRACT`/`IMPLEMENTED`/`VERIFIED`/`PARTIAL`/`REQUIRED`/`BLOCKED`), source of truth hierarchy, invariant `DEVICE → VEHICLE → TENANT`, tridimensional vehicle state, provider-agnostic strict, trust boundary télématique, replay/idempotency/rate limiting, agent governance, no false completion.
3. **Résout les conflits de stack :** stack souveraine DocteurFlotte (PostgreSQL 16 / TimescaleDB self-hosted, NestJS) prime sur l'hypothèse Supabase Cloud ; RLS `df_tenant_role` prime sur Supabase RLS ; Ollama local prime sur Gemini.
4. **Unifie les Decision Engines :** les 15 Règles Métier DZ (Piliers 1-4) et les R1-R18 (Pilier 5) cohabitent dans un manifest commun, avec règles de résolution 4 niveaux, bi-temporalité, verrou légal inviolable, visa Ed25519, moteur stateful J1939.
5. **Renforce l'audit :** distinction `audit_log` / `audit_logs` préservée, mais étendue avec hash-chain SHA-256 anti-fork, WORM, métriques d'intégrité.
6. **Renforce l'observabilité :** SLO mesurés, métriques Prometheus dédiées, alerting, traces.
7. **Renforce la gouvernance :** AI agent governance, preuve exécutable obligatoire, interdiction de `as any`/RLS disable/mock DB, protocole 7 étapes, format de rapport final obligatoire.

DocteurFlotte 2027 devient ainsi un produit world-class DZ-first, security-first, provider-agnostic, sovereign, auditable et opposable juridiquement, prêt pour la certification et le déploiement souverain algérien.
