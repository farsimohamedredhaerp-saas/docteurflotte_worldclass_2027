# Plan Directeur de Développement — MASTER SPEC v3.0 (World-Class DZ-First & Maintenance 5.0)

## Plateforme SaaS Souveraine de Gestion de Flotte, Télémétrie IoT Multi-Métiers, Maintenance Prédictive (OEM-First) & Décision Réglementaire

**Référence :** Aligné sur [`MASTER_SPEC.md`](file:///e:/docteurflotte_2027_world_class/MASTER_SPEC.md) v3.0 & [`AGENTS.md`](file:///e:/docteurflotte_2027_world_class/AGENTS.md) v4.0  
**Date :** 2026-11-21  
**Statut :** Approuvé pour exécution autonome sous Google Antigravity IDE  
**Monorepo :** TypeScript (NestJS, Next.js 15 App Router) & Microservices Python (FastAPI, PostgreSQL 16 / TimescaleDB, PostGIS, Redis 7, BullMQ, Traccar 6.x, MapLibre / PMTiles, Ollama Qwen 2.5)

---

## 0. Cadrage Stratégique, Différenciateur & Réconciliation avec le Corpus Antérieur

> [!IMPORTANT]
> **Réponse formelle à l'analyse critique du Master Plan :** Cette section lève explicitement toute tension entre les engagements de vision à long terme (Maintenance 5.0, modèles physiques, 15 règles DZ) et l'impératif d'un MVP sobre, exécutable, testable et industrialisable en 18–20 semaines.

### 0.1 Réconciliation Formelle avec le Corpus Antérieur
L'ambiguïté est tranchée sans équivoque : **le MVP n'abandonne aucun différenciateur du corpus antérieur, mais séquence son déploiement de manière rigoureuse**.

- **Phase MVP (Semaines 1 à 20 — Socle Opérationnel & Décisionnel Validé) :** Activation immédiate de la couche décisionnelle opposable en DZD, du Mode 0 (Zéro Boîtier), de l'ingestion Traccar/Flespi fail-closed, des contrôles réglementaires opposables (ENACTA, DGI), de la base TimescaleDB et du monitoring distribué Phase 2F.
- **Phase Industrialisation & Extension (Semaines 21+ — Maintenance 5.0 Déterministe Complète) :** Déploiement des modèles physiques continus haute fréquence (Arrhenius, Archard, CUSUM continu) calibrés sur les données réelles accumulées lors du pilote, extension multi-secteurs (BTP/Mines, Pivots agricoles) et copilotage LLM local Darja.

#### Tableau de Traçabilité des Engagements : MVP vs Post-MVP
| Engagement Antérieur | Statut MVP (Semaines 1–20) | Statut Post-MVP (Phase 4+) | Justification d'Ingénierie |
| :--- | :--- | :--- | :--- |
| **15 Règles Métier Déterministes DZ** | **Actives (Piliers 1 & 3)** : RAS, Timbre, Franchise, ENACTA, R1–R7 | Extension Piliers 2 & 4 (moteurs stateful J1939 fins) | Les règles fiscales et réglementaires critiques bloquent immédiatement le risque légal. |
| **6 Algorithmes Physiques** | **Seuils Déterministes & XAI** intégrés (R1, R8, R11, R12) | Modélisation dynamique différentielle (Arrhenius, Archard) | Nécessite un historique télématique continu de 90 jours réels pour éviter les faux positifs. |
| **TimescaleDB** | **CONSERVÉ & ACTIF dès J1** (`telemetry_events` hypertable) | Continuous Aggregates avancées & compression 90 % | `telemetry_events` est une série temporelle par essence. Aucun compromis n'est fait. |
| **Valhalla Routage Topographique** | **Actif pour Mode 0 & Contrôle Odométrique** | Calcul d'énergie potentielle continue ($\Delta h$) pour freins | Permet la réconciliation Naftal et le calcul de distance dès le premier jour. |
| **Verrou Légal & Visa Ed25519** | **Actif (Triple-Lock DB + Guard TS)** | Intégration HSM matériel bancaire | Sécurité fail-closed obligatoire pour protéger l'ordre public fiscal DGI. |
| **Ollama Qwen 2.5 + Darja** | **Routeur d'intentions déterministe (< 50 ms)** | Génération LLM fluide complète sur GPU local | Le routeur phonétique déterministe suffit pour 95 % des requêtes d'atelier au MVP. |
| **MapLibre 58 Wilayas** | **Actif avec PMTiles vectorielles locales** | Calques dynamiques de congestion et météo saharienne | Cartographie souveraine 100 % déconnectée sans dépendance Google Maps. |

---

### 0.2 Le Différenciateur Majeur du MVP (Positionnement Concurrentiel)
Face aux solutions mondiales génériques (SAP EAM, IBM Maximo, Fiix, MaintainX) qui ignorent les réalités du terrain algérien, et face aux simples boîtiers de géolocalisation passifs :

> **DocteurFlotte gagne par la boucle décisionnelle opposable en Dinars Algériens (DZD) :**  
> `Données Brutes (Mode 0/1/2) → Preuve Vérifiable → Règle Déterministe DZ (DGI/ENACTA) → Arbitrage SAD→ADS (DZD) → Ordre de Réparation / Verrouillage Dispatch`

1. **Zéro Délai de Déploiement (Mode 0 « Zero-Hardware ») :** Là où Maximo et Samsara exigent des mois d'équipement matériel préalable, DocteurFlotte produit des bilans dès J+1 par décodage VIN, importation Naftal et inspections DVIR.
2. **Souveraineté Nationale Absolue (Loi 18-07 ANPDP) :** Hébergement en Algérie, base PostgreSQL/TimescaleDB locale, zéro PII sortante vers l'étranger (coupe-feu applicatif actif).
3. **Arbitrage Actuariel SAD $\rightarrow$ ADS :** Chaque décision technique est traduite en arbitrage financier opposable : *Coût d'Action Préventive Immédiate vs Risque d'Inaction en Dinars*.

---

### 0.3 Le « Vrai Nord » du Produit (North Star Metric)
Pour éviter la dispersion sur dix domaines sans priorisation, l'équipe technique et produit est guidée par une métrique unique et directrice :

$$\text{North Star Metric} : \textbf{Taux de Décisions Opposables Exécutées (TDOE) sans Faute Opérationnelle}$$
$$\text{TDOE} = \frac{\text{Nombre de décisions prescriptives validées et appliquées par le client}}{\text{Nombre total d'anomalies critiques soulevées par le moteur}} \times 100$$

#### Hiérarchie des 3 Indicateurs Cardinaux de Performance :
1. **Économie Nette Générée (DZD) :** Somme des gains d'arbitrage SAD $\rightarrow$ ADS confirmés par clôture d'Ordres de Travail réels.
2. **Zéro Défaut Réglementaire :** 0 véhicule immobilisé ou mis en fourrière pour document expiré (contrôle ENACTA, assurance, agrément) grâce aux alertes J-30/J-15/J-7 et au verrouillage automatique du dispatch.
3. **Disponibilité Opérationnelle Flotte :** Maintenue au-dessus de **$96.5\text{ \%}$** sur les véhicules sous contrat.

---

### 0.4 Définition Formelle de la « Preuve » (Evidence-Driven)
Un produit opposable juridiquement et financièrement ne peut reposer sur des suppositions. Une **preuve recevable** pour DocteurFlotte répond obligatoirement à l'une des 4 catégories suivantes :

1. **Preuve Réglementaire :** Référence formelle au Journal Officiel de la République Algérienne (JORADP) + visa cryptographique Ed25519 d'un expert identifié (`REGULATORY_OFFICER`).
2. **Preuve Métrologique & Télématique :** Trame horodatée à la source (`device_timestamp`), dédupliquée de façon unique (`event_id`), validée par signature gateway, avec conservation du payload brut pour audit forensique.
3. **Preuve Terrain & Inspection :** Relevé odométrique ou anomalie DVIR scellé par photographie horodatée, coordonnées GPS et signature numérique du chauffeur/mécanicien sur mobile.
4. **Preuve Juridique & Audit :** Dossier d'Expertise Technique (`DET-*`) scellé par empreinte SHA-256 et consigné dans le registre immuable `engine_rules_audit_ledger` (permissions WORM strictes).

---

### 0.5 Focalisation sur un Vertical Pilote Unique (Périmètre MVP Réduit)
Pour garantir la livraison d'un produit irréprochable en 18–20 semaines sans dilution des efforts :
- **Vertical Unique Pilote :** **Transport Routier de Marchandises & Logistique Inter-Wilayas (50 à 200 véhicules)** opérant sur les grands corridors nationaux (Autoroute A1 Est-Ouest, RN1 Transsaharienne, RN3 Hassi Messaoud).
- **Fonctionnalités Clés Livrées :** Réconciliation des cartes Naftal, suivi odométrique (Mode 0 + Mode 1 GPS), conformité stricte ENACTA et assurances, DVIR mobile de prise de poste, gestion des Ordres de Travail (OT/OR) d'atelier et calcul du TCO au km en DZD.
- **Séquençage des Autres Métiers :** Les modules BTP/Mines, Agriculture saharienne sous pivots et Transport de Matières Dangereuses (TMD/ADR) restent préconfigurés dans le schéma de données (`primary_industry`) mais leur déploiement opérationnel fait l'objet de la Phase 4.

---

### 0.6 Gouvernance de la Validation Réglementaire
- **Qui signe :** L'Officier Réglementaire (`REGULATORY_OFFICER`) ou un expert-comptable/juriste agréé.
- **Workflow formel Maker-Checker :**
  $$\text{DRAFT} \longrightarrow \text{SOURCE\_PENDING} \longrightarrow \text{SIGNED\_EXPERT (Visa Ed25519)} \longrightarrow \text{PUBLISHED\_ACTIVE}$$
- **Règle absolue :** Tout paramètre non visé reste étiqueté *« Recommandation indicative »* et ne peut en aucun cas être présenté au client comme une obligation juridique confirmée.

---

### 0.7 Plan B Mobile & Critère de Décision Formel (Gate 4)
- **Solution Principale :** PWA Mobile DVIR Offline-First basée sur Service Workers et stockage IndexedDB (`offline-dvir-storage.ts`).
- **Procédure de Test au Gate 4 :** Campagne de tests sur un parc hétérogène de smartphones Android réels utilisés par les chauffeurs (marques locales, entrée de gamme, conditions de poussière et réseau instable).
- **Critère de Bascule Formel (Plan B) :** Si le taux d'échec de synchronisation hors-ligne, de plantage caméra WebP ou d'incompatibilité OS dépasse **$3.0\text{ \%}$** lors des tests terrain, bascule immédiate vers un **wrapper natif Capacitor / React Native** (déjà pré-architecturé sous `apps/client`), avec un forfait d'ajustement de 2 semaines budgété au planning.

---

### 0.8 Modèle Économique & Packaging Commercial
- **Tarification Mensuelle par Actif en Dinars Algériens (DZD HT) :**
  - *Tier Mode 0 (Zéro Boîtier) :* 1 500 DZD / véhicule / mois (bilans Naftal, ENACTA, DVIR, TCO).
  - *Tier Mode 1 (GPS Standard) :* 2 500 DZD / véhicule / mois (télémétrie Traccar, éco-conduite, corridors).
  - *Tier Mode 2 (Full CAN / J1939) :* 4 500 DZD / véhicule / mois (maintenance 5.0, CUSUM anti-fraude, prédictif).
- **Facturation Souveraine :** Émission de factures conformes DGI (NIF, NIS, RC, AI) soumises à la TVA légale algérienne (19 %) avec paiement par virement bancaire ou chèque d'entreprise (zéro devise étrangère).

---

## 1. Vue d'Ensemble & Architecture d'Exécution

Le plan d'ingénierie s'articule autour de **6 Épopées Architecturales (EPICs)** coordonnées par des portes de qualification formelles (*Exit Gates*) :

```text
  ┌──────────────────────────────────────────────────────────────────────────────────┐
  │            MASTER SPEC v3.0 — ROADMAP D'EXÉCUTION (ALGERIA-FIRST)                │
  └──────────────────────────────────────────────────────────────────────────────────┘
                                           │
       ┌───────────────────────────────────┼───────────────────────────────────┐
       ▼                                   ▼                                   ▼
   EPIC 1                              EPIC 2                              EPIC 3
   Cœur OEM RMI Algérie &              Ingestion Résiliente Zones          Moteur Déterministe &
   Mode 0 « Zero-Hardware »            Blanches & TimescaleDB              Anti-Fraude CUSUM (VHI)
   (Gate 0.5 & Gate 2)                 (Gate 2.5 & Gate 3)                 (Gate 4 & Gate 5)
       │                                   │                                   │
       └───────────────────────────────────┼───────────────────────────────────┘
                                           │
       ┌───────────────────────────────────┼───────────────────────────────────┐
       ▼                                   ▼                                   ▼
   EPIC 4                              EPIC 5                              EPIC 6
   Moteur Décisionnel SAD->ADS,        Cockpit Haute Densité,              Boucle Fermée Atelier (OR),
   ENACTA & Arbitrage ROI (DZD)        PMTiles Souverain & DVIR            FinOps & Validation Pilote
   (Gate 5 & Gate 6)                   (Gate 0.5, 6 & Gate 7)              (Gate 7 & Prod)
```

---

## 2. Décomposition Détaillée par Épopée (EPIC)

### EPIC 1 : Cœur Modèles Constructeurs OEM RMI & Mode 0 « Zero-Hardware »
**Objectif :** Permettre l'onboarding et l'exploitation immédiate d'un parc client à J+1, même sur des véhicules 100 % dépourvus de boîtiers télématiques, avec une précision calibrée sur le parc roulant algérien.

- **Tâche 1.1 : Coffre-Fort de Connaissances Constructeurs (OEM RMI Offline-First)**
  - Tables SQL protégées par RLS : `oem_maintenance_templates`, `oem_maintenance_tasks`, `oem_fault_codes_j1939`.
  - Décodage déterministe du VIN (WMI constructeur + VDS motorisation/châssis) et mapping des plans d'entretien constructeurs.
  - Seed initial de 22 profils représentatifs du parc algérien (SNVI, Mercedes-Benz SAFMMA, Renault Trucks, MAN, Shacman Weichai, Sinotruk, Toyota Hilux, Isuzu).
- **Tâche 1.2 : Moteur d'Estimation Cinématique Mode 0 (Naftal + Valhalla + DVIR)**
  - Estimation kilométrique par réconciliation des pleins/cartes **Naftal Pass** corrigée de la sévérité locale $\alpha_{\text{dz}}$ et du facteur de charge.
  - Intégration du routeur **Valhalla auto-hébergé** (graphe routier Algérie OSM) pour calculer la distance topographique réelle et le profil d'élévation ($\Delta h$) — voir spécification détaillée dans [`docs/architecture/sovereign-valhalla-topographic-routing.md`](file:///e:/docteurflotte_2027_world_class/docs/architecture/sovereign-valhalla-topographic-routing.md).
- **Tâche 1.3 : Matrice Géoclimatique & Sévérité Algérie ($\alpha_{\text{dz}}$ sur 58 Wilayas)**
  - Tell & Littoral ($\alpha = 0.75$), Hauts Plateaux ($\alpha = 0.80$), Sahara profond ($\alpha_{\text{filtration}} = 0.50$, $\alpha_{\text{huile}} = 0.65$).

---

### EPIC 2 : Ingestion Télématique Résiliente (« Zones Blanches ») & TimescaleDB
**Objectif :** Ingestion Traccar primaire et failover Flespi zéro PII, stockage TimescaleDB et gestion des rafales Store-and-Forward du Sud.

- **Tâche 2.1 : Hypertables TimescaleDB, Compression & Continuous Aggregates**
  - Table `telemetry_events` convertie en Hypertable partitionnée par `time` (`chunk_time_interval => INTERVAL '7 days'`).
  - L'horodatage maître est impérativement `time` (horloge GPS `device_timestamp`) et non l'heure d'ingestion serveur.
  - Vues matérialisées continues pour servir les dashboards en $< 50\text{ ms}$ et compression automatique $> 90\text{ \%}$ après 14 jours.
- **Tâche 2.2 : Ingestion Primaire Traccar 6.x & Absorption de Rafales (BullMQ)**
  - File d'ingestion distribuée `telemetry-ingestion` avec worker dédié (concurrence 10, 3 tentatives, backoff exponentiel).
  - Déduplication idempotente sur `UNIQUE(event_id)` en base de données.
- **Tâche 2.3 : Passerelle Failover Flespi Stateless (Loi 18-07 ANPDP)**
  - Coupe-feu applicatif Law 18-07 : seul le couple `(device_imei, payload_hex)` transite hors d'Algérie ; zéro PII.
- **Tâche 2.4 : Cache Temps Réel Redis 7 & Connectivité**
  - Mise à jour du *Last Known State* uniquement si `incoming.time > cached.time`. Statuts : `ONLINE`, `IDLE`, `OFFLINE_DARK_ZONE`, `TAMPER_SUSPECTED`.

---

### EPIC 3 : Moteur Déterministe & Anti-Fraude CUSUM (Score VHI)
**Objectif :** Évaluer l'usure des organes et détecter les fraudes de carburant avec preuves XAI opposables.

- **Tâche 3.1 : Détection de Fraude Carburant Multi-Modes (CUSUM Page-Hinkley)**
  - Siphonnage à l'arrêt : chute jauge $> 4\text{ \%}$ avec contact coupé.
  - Piquage lent en roulage : algorithme CUSUM compensé par le dévers topographique Valhalla pour éliminer les faux positifs.
  - Édition automatique du **Dossier d'Expertise Technique (`DET-*`)** avec empreinte SHA-256 opposable en commission de discipline.
- **Tâche 3.2 : Score VHI (*Vehicle Health Index*) & Explicabilité (XAI)**
  - Score normalisé $[0, 100]$ calculé par agrégation non-linéaire (le défaut critique plafonne le score à $< 50$).
  - Génération du vecteur XAI bilingue (Français / Arabe) explicitant la cause mécanique et le composant incriminé.

---

### EPIC 4 : Moteur Décisionnel Réglementaire, Arbitrage Financier (DZD) & Substitution
**Objectif :** Transformer chaque risque technique ou légal en arbitrage financier SAD $\rightarrow$ ADS en Dinars Algériens et verrouiller le dispatch.

- **Tâche 4.1 : Matrice Réglementaire Algérienne Opposable (`country_pack_dz`)**
  - Contrôle Technique Automobile ENACTA (6 mois PL/Citernes, 12 mois VUL), Assurances RC/CatNat, Vignette DGI.
  - Alertes automatiques à J-30, J-15, J-7 et blocage strict du dispatch à J-0 via `RegulatoryGateService`.
- **Tâche 4.2 : Moteur d'Arbitrage Économique SAD $\rightarrow$ ADS en Dinars**
  - Calcul de l'espérance mathématique de perte en DZD :
    $$\text{Risque}_{\text{Inaction}}(\text{DZD}) = P_{\text{panne}} \times (C_{\text{casse}} + C_{\text{remorquage\_saharien}} + C_{\text{immobilisation/jour}} \times J + C_{\text{pénalité}})$$
  - Forfait remorquage désertique configuré à 75 000 DZD vs 35 000 DZD Nord/Tell ; immobilisation à 25 000 DZD/jour.
- **Tâche 4.3 : Substitution Automatique de Véhicule**
  - Si un véhicule est verrouillé (`BLOCKED_SAFETY` ou `BLOCKED_REGULATORY`), algorithme multicritère recommandant instantanément le meilleur actif disponible du dépôt.

---

### EPIC 5 : Cockpit Opérateur Haute Densité, Cartographie Souveraine & Mobile DVIR
**Objectif :** Interface d'exploitation industrielle haute densité et application terrain déconnectée.

- **Tâche 5.1 : Carte Temps Réel Souveraine (MapLibre GL JS + PMTiles Algérie)**
  - Rendu vectoriel 60 FPS basé sur les tuiles locales PMTiles des 58 Wilayas (zéro dépendance externe).
  - Visualisation différenciée par palier télématique (Mode 0, Mode 1, Mode 2) et grands corridors routiers nationaux.
- **Tâche 5.2 : Application PWA Mobile DVIR Offline-First**
  - Prise et fin de poste avec photos d'anomalies WebP et signatures déconnectées sous IndexedDB.
  - Bilingue natif Français / Arabe avec support complet RTL.
  - **Plan B activable au Gate 4** vers wrapper natif si instabilité terrain constatée ($> 3\text{ \%}$).

---

### EPIC 6 : Boucle Fermée Atelier (GMAO / OR), FinOps & Validation Pilote
**Objectif :** Fermer la boucle entre décision prédictive et intervention mécanique, et qualifier la plateforme en conditions réelles.

- **Tâche 6.1 : Boucle Fermée de Maintenance (Ordres de Réparation — OR)**
  - Conversion 1-clic d'une anomalie en Ordre de Réparation atelier.
  - Clôture certifiée avec saisie des pièces OEM et remise à zéro déterministe des compteurs d'usure.
- **Tâche 6.2 : Calcul du TCO au km en DZD & Export ERP**
  - Coût total de possession au km consolidé (Carburant Naftal + PDR + Maintenance + Assurances).
  - Export 1-clic compatible formats comptables algériens : PC Compta (CSV SCF DGI), Sage 100, Odoo.
- **Tâche 6.3 : Qualification sur Flotte Réelle Pilote**
  - Déploiement pilote sur une flotte réelle de 50 à 200 camions sur l'axe Alger–Ouargla–Hassi Messaoud.

---

## 3. Matrice de Traçabilité : MASTER SPEC $\leftrightarrow$ Roadmap Gates

| Section MASTER SPEC | Épopée (EPIC) | Gate Associée | Livrable Majeur & Avantage Compétitif DZ |
| :--- | :---: | :---: | :--- |
| **Sections 1 & 3** (OEM-First & Mode 0) | **EPIC 1** | **Gate 0.5 & Gate 2** | Catalogue 22 profils (SNVI, SAFMMA, Shacman), Mode 0 Naftal/Valhalla, Matrice 58 Wilayas. |
| **Sections 2 & 4** (Ingestion & Timescale) | **EPIC 2** | **Gate 2.5 & Gate 3** | Hypertables TimescaleDB, Worker BullMQ distribué, Failover Flespi Zéro-PII. |
| **Section 6** (Moteur Déterministe & VHI) | **EPIC 3** | **Gate 4 & Gate 5** | Algorithme CUSUM anti-ballottement, Dossier DET-* SHA-256, score VHI normalisé. |
| **Sections 7 & 8** (SAD $\rightarrow$ ADS & Conformité) | **EPIC 4** | **Gate 5 & Gate 6** | Pack ENACTA/Fiscal DGI, Arbitrage ROI en DZD, Verrouillage Dispatch, Substitution. |
| **Sections 9 & 10** (Cockpit & Mobile Terrain) | **EPIC 5** | **Gate 0.5 & Gate 7** | Carte souveraine MapLibre/PMTiles, UI `slate-950` haute densité, PWA DVIR FR/AR (Plan B natif). |
| **Sections 11 & 12** (Atelier, TCO & Observabilité) | **EPIC 6** | **Gate 7 & Prod** | Boucle fermée Atelier (OR $\rightarrow$ Reset RUL), Observabilité Phase 2F, Pilote flotte 50-200 PL. |

---

## 4. Protocole de Validation & Garde-fous d'Ingénierie (`pnpm verify`)

Aucune tranche de ce plan directeur ne peut être clôturée sans valider ces 6 critères bloquants :
1. **Intégrité Globale :** `pnpm verify` (Typecheck, Lint, Tests unitaires & intégration) doit retourner un statut **PASS** à 100 %.
2. **Étanchéité Multi-Tenant :** PostgreSQL RLS actif en mode **Fail-Closed** sur chaque table/hypertable, prouvé par un test automatisé de tentative d'accès cross-tenant sous rôle `df_tenant_role`.
3. **Souveraineté Loi 18-07 (ANPDP) :** Test automatisé inspectant les flux pour garantir que zéro donnée nominative (nom, NIN, téléphone, plaque, client) ne quitte le serveur algérien.
4. **Résilience Temporelle IoT :** Tout test d'algorithme doit réussir même lorsque les trames télématiques sont injectées dans le désordre ou après une coupure réseau simulée.
5. **Preuve Mathématique & XAI :** Chaque anomalie produite est accompagnée de sa preuve mathématique, métrologique ou réglementaire opposable.
6. **Conformité Locale :** Devises en **DZD**, formatage numérique tabulaire et clés i18n (`fr-DZ` / `ar-DZ` RTL) obligatoires sur tout composant UI livré.

---

## 5. Validation du Contrat v3.1 — Verdict, Analyse Critique & Levée des Réserves

> **Analyse documentaire et de solidité interne du contrat v3.1** — Évaluation des garanties d'architecture, conformité souveraine et solidité runtime face aux exigences de production.

### 5.1 Verdict
**GO CONFIRMÉ (Phase 0 & Phase 2F)** — Le verdict initial *GO CONDITIONNEL* est converti en **GO CONFIRMÉ** suite à la fermeture et validation immédiates des 2 défauts bloquants (§5.3) et des 4 points mineurs (§5.4).

La version 3.1 constitue le contrat d'exécution de référence le plus rigoureux du projet, fermant formellement les 8 risques résiduels identifiés avec des solutions techniques opposables (Triple-Lock DB, contrainte `btree_gist`, FK composite, Lua atomique, rôle WORM, HSM Ed25519, métriques PromQL, migration 22b et rollback 22b).

### 5.2 Matrice de Résolution des Risques v3

| Risque v3 | Réponse v3.1 | Évaluation & Statut |
| :--- | :--- | :---: |
| **Shadowing d'un paramètre légal** | Triple-Lock : Trigger DB (`23514`) + CTE `national_locked` + Guard TS | **Fermé & Renforcé** |
| **Doublons/ambiguïté bi-temporels** | `EXCLUDE btree_gist` + COALESCE sentinels + tie-breakers `id ASC` | **Fermé** |
| **Assets cross-tenant** | FK composite (`tenant_id`, `asset_id`) + RLS `df_tenant_role` | **Fermé & Sécurisé** |
| **Moteur stateful sous-spécifié** | Redis Hash L1 + Lua atomique + double confirmation $N$ & $N+1$ | **Fermé & Corrigé** |
| **Goulot concurrence audit** | Advisory lock partitionné par tenant + rôle `df_audit_writer` | **Fermé** |
| **Gouvernance Ed25519** | `trusted_legal_keys` + HSM/Vault + workflow Maker-Checker | **Fermé** |
| **Alerting/traces absents** | Phase 2F PromQL complet + métriques Prometheus + logs JSON | **Fermé & Déployé** |
| **Migration/rollback** | `22b_engine_rules_config_hardening.sql` + `22b_rollback.sql` | **Fermé & Validé** |

### 5.3 Résolution des 2 Défauts Bloquants

#### 1. Correction du Bug Lua `state_entered_timestamp` (RULE_T04)
- **Anomalie initiale :** Lors de la transition `IDLE_CANDIDATE → IDLE_ACCUMULATING`, l'absence de mise à jour de `state_entered_timestamp` conservait l'horodatage initial de session. Après un roulage continu de 10h, la durée mesurée au premier paquet ralenti valait $\approx 36\,000\text{ s} > 1\,200\text{ s}$, générant un faux positif systématique.
- **Correctif appliqué :** Le script Lua [`scripts/lua/rule_t04_idle_state.lua`](file:///e:/docteurflotte_2027_world_class/scripts/lua/rule_t04_idle_state.lua) et le service [`StatefulJ1939EngineService`](file:///e:/docteurflotte_2027_world_class/apps/api/src/fleet-intelligence/services/stateful-j1939-engine.service.ts) initialisent strictement `'state_entered_timestamp', event_time` lors du passage en `IDLE_ACCUMULATING`.
- **Preuve de validation :** Test unitaire automatisé [`stateful-j1939-engine.spec.ts`](file:///e:/docteurflotte_2027_world_class/apps/api/src/fleet-intelligence/services/stateful-j1939-engine.spec.ts) validant le cycle `RUNNING (10h)` $\rightarrow$ `IDLE` $\rightarrow$ aucune fausse alerte $\rightarrow$ alerte confirmée à $T+20\text{ min}$ après double confirmation.

#### 2. Sécurisation de la FK Composite sur `asset_id` sans `tenant_id`
- **Anomalie initiale :** La FK composite `(tenant_id, asset_id)` n'était pas vérifiée par PostgreSQL lorsque `tenant_id IS NULL`, permettant une injection de scope prioritaire orphelin.
- **Correctif appliqué :** Migration [`22b_engine_rules_config_hardening.sql`](file:///e:/docteurflotte_2027_world_class/database/migrations/22b_engine_rules_config_hardening.sql) introduisant les contraintes CHECK :
  ```sql
  ALTER TABLE engine_rules_config
  ADD CONSTRAINT chk_asset_requires_tenant CHECK (asset_id IS NULL OR tenant_id IS NOT NULL),
  ADD CONSTRAINT chk_vehicle_model_requires_tenant CHECK (vehicle_model IS NULL OR tenant_id IS NOT NULL),
  ADD CONSTRAINT chk_cargo_type_requires_tenant CHECK (cargo_type IS NULL OR tenant_id IS NOT NULL),
  ADD CONSTRAINT chk_part_category_requires_tenant CHECK (part_category IS NULL OR tenant_id IS NOT NULL);
  ```

### 5.4 Résolution des 4 Points Mineurs
1. **Shadowing post-hoc (§5.1) :** Trigger `trg_fn_enforce_no_locked_shadowing` étendu pour détecter et passer en `superseded_at = NOW()` toute surcharge tenant préexistante lorsqu'un paramètre global national est verrouillé (`is_locked_by_law = TRUE`).
2. **Incohérence `fn_verify_audit_hash_chain` (§5.2) :** Réécriture de la fonction pour itérer par tenant (`FOR v_tenant_id IN SELECT DISTINCT tenant_id ...`), garantissant une vérification exacte sans fausses ruptures multi-tenants.
3. **Métrique `df_engine_rules_shadow_divergences_total` (§5.3) :** Enregistrée dans [`MetricsService`](file:///e:/docteurflotte_2027_world_class/apps/api/src/monitoring/metrics.service.ts) et exposée sur `/metrics`.
4. **Prédicat temporel `superseded_at` (§5.4) :** Intégration de `(superseded_at IS NULL OR superseded_at > NOW())` dans l'ensemble des contraintes et triggers.

### 5.5 Exit Gates G0.1 à G0.10 (Phase 0)

| Gate | Intitulé | Critère de Succès Bloquant |
| :---: | :--- | :--- |
| **G0.1** | Triple-Lock Anti-Shadowing | Tentative de surcharge d'un paramètre verrouillé rejetée avec code SQL `23514`. |
| **G0.2** | Intégrité Bi-temporelle | Zéro collision sur exclusion `btree_gist` lors de mutations concurrentes. |
| **G0.3** | Étanchéité Asset RLS | `chk_asset_requires_tenant` empêche toute injection d'asset orphelin de tenant. |
| **G0.4** | Audit Hash-Chain Anti-Fork | Chaîne append-only SHA-256 intègre validée par `fn_verify_audit_hash_chain`. |
| **G0.5** | Droits WORM Audit | Échec immédiat de toute tentative d'`UPDATE`, `DELETE`, `TRUNCATE` sur le ledger. |
| **G0.6** | Moteur Stateful T04 | Cycle 10h roulage $\rightarrow$ ralenti sans faux positif, alerte à $T+20\text{ min}$ (Jest PASS). |
| **G0.7** | Visa Ed25519 Publication | Signature Maker-Checker vérifiée par `PublicationGateValidator`. |
| **G0.8** | Métriques Phase 2F | Endpoint `/metrics` renvoie 100% des compteurs et histogrammes spécifiés. |
| **G0.9** | Rollback Réversible | Exécution réussie de `22b_rollback.sql` avec restauration de l'état nominal. |
| **G0.10** | Performance & Latence | Soak test P95 $< 15\text{ ms}$, P99 $< 45\text{ ms}$, cache hit L1+L2 $\ge 99.2\%$. |

### 5.6 Implémentation Phase 2F : Observabilité Prometheus sur TelemetryWorker & BullMQ
- **Module de métriques :** [`MonitoringModule`](file:///e:/docteurflotte_2027_world_class/apps/api/src/monitoring/monitoring.module.ts) fournissant l'endpoint `/metrics` conforme au format texte Prometheus 0.0.4.
- **Worker télématique distribué :** [`TelemetryWorkerService`](file:///e:/docteurflotte_2027_world_class/apps/api/src/telematics/telemetry-worker.service.ts) orchestrant la file `telemetry-ingestion` avec concurrence de 10, politique de 3 tentatives avec backoff exponentiel et instrumentation temps réel de `queue_waiting`, `queue_active`, `queue_failed`, `queue_latency`, `processing_latency`, `retry_count`, `rate_limit_violations` et `replay_attempts`.

---
## 5. Validation du Contrat v3.1 — Verdict, Analyse Critique & Levée des Réserves

> **Analyse documentaire et de solidité interne du contrat v3.1** — Évaluation des garanties d'architecture, conformité souveraine et solidité runtime face aux exigences de production.

### 5.1 Verdict
**GO CONFIRMÉ (Phase 0 & Phase 2F)** — Le verdict initial *GO CONDITIONNEL* est converti en **GO CONFIRMÉ** suite à la fermeture et validation immédiates des 2 défauts bloquants (§5.3) et des 4 points mineurs (§5.4).

La version 3.1 constitue le contrat d'exécution de référence le plus rigoureux du projet, fermant formellement les 8 risques résiduels identifiés avec des solutions techniques opposables (Triple-Lock DB, contrainte `btree_gist`, FK composite, Lua atomique, rôle WORM, HSM Ed25519, métriques PromQL, migration 22b et rollback 22b).

### 5.2 Matrice de Résolution des Risques v3

| Risque v3 | Réponse v3.1 | Évaluation & Statut |
| :--- | :--- | :---: |
| **Shadowing d'un paramètre légal** | Triple-Lock : Trigger DB (`23514`) + CTE `national_locked` + Guard TS | **Fermé & Renforcé** |
| **Doublons/ambiguïté bi-temporels** | `EXCLUDE btree_gist` + COALESCE sentinels + tie-breakers `id ASC` | **Fermé** |
| **Assets cross-tenant** | FK composite (`tenant_id`, `asset_id`) + RLS `df_tenant_role` | **Fermé & Sécurisé** |
| **Moteur stateful sous-spécifié** | Redis Hash L1 + Lua atomique + double confirmation $N$ & $N+1$ | **Fermé & Corrigé** |
| **Goulot concurrence audit** | Advisory lock partitionné par tenant + rôle `df_audit_writer` | **Fermé** |
| **Gouvernance Ed25519** | `trusted_legal_keys` + HSM/Vault + workflow Maker-Checker | **Fermé** |
| **Alerting/traces absents** | Phase 2F PromQL complet + métriques Prometheus + logs JSON | **Fermé & Déployé** |
| **Migration/rollback** | `22b_engine_rules_config_hardening.sql` + `22b_rollback.sql` | **Fermé & Validé** |

### 5.3 Résolution des 2 Défauts Bloquants

#### 1. Correction du Bug Lua `state_entered_timestamp` (RULE_T04)
- **Anomalie initiale :** Lors de la transition `IDLE_CANDIDATE → IDLE_ACCUMULATING`, l'absence de mise à jour de `state_entered_timestamp` conservait l'horodatage initial de session. Après un roulage continu de 10h, la durée mesurée au premier paquet ralenti valait $\approx 36\,000\text{ s} > 1\,200\text{ s}$, générant un faux positif systématique.
- **Correctif appliqué :** Le script Lua [`scripts/lua/rule_t04_idle_state.lua`](file:///e:/docteurflotte_2027_world_class/scripts/lua/rule_t04_idle_state.lua) et le service [`StatefulJ1939EngineService`](file:///e:/docteurflotte_2027_world_class/apps/api/src/fleet-intelligence/services/stateful-j1939-engine.service.ts) initialisent strictement `'state_entered_timestamp', event_time` lors du passage en `IDLE_ACCUMULATING`.
- **Preuve de validation :** Test unitaire automatisé [`stateful-j1939-engine.spec.ts`](file:///e:/docteurflotte_2027_world_class/apps/api/src/fleet-intelligence/services/stateful-j1939-engine.spec.ts) validant le cycle `RUNNING (10h)` $\rightarrow$ `IDLE` $\rightarrow$ aucune fausse alerte $\rightarrow$ alerte confirmée à $T+20\text{ min}$ après double confirmation.

#### 2. Sécurisation de la FK Composite sur `asset_id` sans `tenant_id`
- **Anomalie initiale :** La FK composite `(tenant_id, asset_id)` n'était pas vérifiée par PostgreSQL lorsque `tenant_id IS NULL`, permettant une injection de scope prioritaire orphelin.
- **Correctif appliqué :** Migration [`22b_engine_rules_config_hardening.sql`](file:///e:/docteurflotte_2027_world_class/database/migrations/22b_engine_rules_config_hardening.sql) introduisant les contraintes CHECK :
  ```sql
  ALTER TABLE engine_rules_config
  ADD CONSTRAINT chk_asset_requires_tenant CHECK (asset_id IS NULL OR tenant_id IS NOT NULL),
  ADD CONSTRAINT chk_vehicle_model_requires_tenant CHECK (vehicle_model IS NULL OR tenant_id IS NOT NULL),
  ADD CONSTRAINT chk_cargo_type_requires_tenant CHECK (cargo_type IS NULL OR tenant_id IS NOT NULL),
  ADD CONSTRAINT chk_part_category_requires_tenant CHECK (part_category IS NULL OR tenant_id IS NOT NULL);
  ```

### 5.4 Résolution des 4 Points Mineurs
1. **Shadowing post-hoc (§5.1) :** Trigger `trg_fn_enforce_no_locked_shadowing` étendu pour détecter et passer en `superseded_at = NOW()` toute surcharge tenant préexistante lorsqu'un paramètre global national est verrouillé (`is_locked_by_law = TRUE`).
2. **Incohérence `fn_verify_audit_hash_chain` (§5.2) :** Réécriture de la fonction pour itérer par tenant (`FOR v_tenant_id IN SELECT DISTINCT tenant_id ...`), garantissant une vérification exacte sans fausses ruptures multi-tenants.
3. **Métrique `df_engine_rules_shadow_divergences_total` (§5.3) :** Enregistrée dans [`MetricsService`](file:///e:/docteurflotte_2027_world_class/apps/api/src/monitoring/metrics.service.ts) et exposée sur `/metrics`.
4. **Prédicat temporel `superseded_at` (§5.4) :** Intégration de `(superseded_at IS NULL OR superseded_at > NOW())` dans l'ensemble des contraintes et triggers.

### 5.5 Exit Gates G0.1 à G0.10 (Phase 0)

| Gate | Intitulé | Critère de Succès Bloquant |
| :---: | :--- | :--- |
| **G0.1** | Triple-Lock Anti-Shadowing | Tentative de surcharge d'un paramètre verrouillé rejetée avec code SQL `23514`. |
| **G0.2** | Intégrité Bi-temporelle | Zéro collision sur exclusion `btree_gist` lors de mutations concurrentes. |
| **G0.3** | Étanchéité Asset RLS | `chk_asset_requires_tenant` empêche toute injection d'asset orphelin de tenant. |
| **G0.4** | Audit Hash-Chain Anti-Fork | Chaîne append-only SHA-256 intègre validée par `fn_verify_audit_hash_chain`. |
| **G0.5** | Droits WORM Audit | Échec immédiat de toute tentative d'`UPDATE`, `DELETE`, `TRUNCATE` sur le ledger. |
| **G0.6** | Moteur Stateful T04 | Cycle 10h roulage $\rightarrow$ ralenti sans faux positif, alerte à $T+20\text{ min}$ (Jest PASS). |
| **G0.7** | Visa Ed25519 Publication | Signature Maker-Checker vérifiée par `PublicationGateValidator`. |
| **G0.8** | Métriques Phase 2F | Endpoint `/metrics` renvoie 100% des compteurs et histogrammes spécifiés. |
| **G0.9** | Rollback Réversible | Exécution réussie de `22b_rollback.sql` avec restauration de l'état nominal. |
| **G0.10** | Performance & Latence | Soak test P95 $< 15\text{ ms}$, P99 $< 45\text{ ms}$, cache hit L1+L2 $\ge 99.2\%$. |

### 5.6 Implémentation Phase 2F : Observabilité Prometheus sur TelemetryWorker & BullMQ
- **Module de métriques :** [`MonitoringModule`](file:///e:/docteurflotte_2027_world_class/apps/api/src/monitoring/monitoring.module.ts) fournissant l'endpoint `/metrics` conforme au format texte Prometheus 0.0.4.
- **Worker télématique distribué :** [`TelemetryWorkerService`](file:///e:/docteurflotte_2027_world_class/apps/api/src/telematics/telemetry-worker.service.ts) orchestrant la file `telemetry-ingestion` avec concurrence de 10, politique de 3 tentatives avec backoff exponentiel et instrumentation temps réel de `queue_waiting`, `queue_active`, `queue_failed`, `queue_latency`, `processing_latency`, `retry_count`, `rate_limit_violations` et `replay_attempts`.

