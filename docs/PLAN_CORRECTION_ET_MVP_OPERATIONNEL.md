# Plan de Correction, d'Optimisation & de Passage au MVP Opérationnel

**Date :** 2026-11-25  
**Références directrices :** [`MASTER_SPEC.md`](../MASTER_SPEC.md) · [`AGENTS.md`](../AGENTS.md) v4.0 · [`docs/development-plan-master-spec.md`](./development-plan-master-spec.md) · [`docs/architecture/CANONICAL_FEATURE_MATRIX.md`](./architecture/CANONICAL_FEATURE_MATRIX.md)  
**Statut global actuel :** Socle architectural & moteur décisionnel riches (`IMPLEMENTED`, 27 suites web / 172 tests verts au dernier check), mais **NON PRÊT POUR PRODUCTION** tant que les blocages P0 (sécurité, migrations, routage post-connexion, filtrage menus, TimescaleDB/Redis/stockage) ne sont pas levés et validés (`VERIFIED`).

---

## 1. Synthèse Executive — Pourquoi le SaaS n'est pas encore « MVP Opérationnel »

L'audit direct du code révèle quatre catégories d'écarts entre le niveau d'ingénierie du moteur décisionnel et l'exploitabilité réelle par un premier client pilote (Transport Routier PL, 50–200 véhicules) :

1. **Parcours Post-Connexion & Isolation des Pages Cassés (UX + Sécurité Client) :**
   - Après connexion (`/login`) ou fin d'onboarding (`/setup`), l'utilisateur est redirigé vers `/` (la landing page marketing) au lieu de `/dashboard`.
   - Plusieurs liens « Retour au Tableau de Bord » et le logo principal pointent encore vers `/`.
   - Aucun `middleware.ts` n'existe dans `apps/web/src/`, la session est stockée uniquement dans `localStorage`, et les pages protégées s'affichent sans authentification en basculant silencieusement sur le mode démo si autorisé au build.
2. **Menus Fragmentés, Surchargés et Exposant l'Administration SaaS :**
   - `NavFeaturesMenu.tsx` affiche ~44 liens sur 6 catégories sans lien vers `/dashboard`, expose le menu `Administration SaaS` (`/admin/*`) à tous les clients, et mélange le cœur MVP avec les verticaux Phase 4 (`agriculture`, `mining`, `tmd`).
   - `UserMenuDropdown.tsx` expose `/admin/ai-observability` hors du garde-fou `PLATFORM_ADMIN`.
   - `MobileNavDrawer.tsx` affiche la catégorie `control-plane` (`Administration SaaS`) aux `TENANT_ADMIN` alors que le backend (`PlatformAdminGuard`) et `admin/layout.tsx` exigent strictement `PLATFORM_ADMIN`.
   - Un deuxième shell concurrent (`HybridCommandShell.tsx` + `TopGlobalNavbar.tsx` + `navigationConfig.ts`) contient des données d'organisation/flotte mockées (`HQ-ALG-01`, `320 UNITÉS`).
3. **Failles P0 Backend / DB / Ingestion :**
   - `DatabaseService.runMigrations()` exécute `22b_rollback.sql` automatiquement juste après `22b_engine_rules_config_hardening.sql` (tri alphabétique des `.sql`).
   - `POST /api/v1/ingest/mode0-virtual` est non authentifié et accepte `tenantId` depuis le payload HTTP.
   - Absence de `RolesGuard` sur les contrôleurs métier tenant (`assets`, `work-orders`, etc.) ; `TelemetryWorkerService` stocke ses jobs en mémoire vive au lieu de BullMQ/Redis.
4. **Manques Fonctionnels B2B & Déploiement Souverain :**
   - Pas de CRUD/invitation multi-utilisateurs par tenant (un seul admin créé à l'inscription), pas de refresh token / reset password, pas de service de notification Email/SMS, pas de stockage objet S3/MinIO pour les preuves terrain (DVIR, Naftal, G50).
   - `infra/compose.prod.secure.yaml` utilise `postgres:16-alpine` (sans TimescaleDB), omet `22b_engine_rules_config_hardening.sql`, Valhalla, MinIO, Prometheus/Grafana/Alertmanager et les sauvegardes automatisées.
   - `apps/web/src/app/layout.tsx` charge des polices depuis `fonts.googleapis.com` (incompatible avec un environnement air-gapped).

---

## 2. Diagnostic Détaillé — Menus & Ouverture des Pages après Connexion

### 2.1 Cartographie des Redirections Cassées

| Point d'entrée / Composant | Comportement observé dans le code | Comportement cible attendu |
| :--- | :--- | :--- |
| `apps/web/src/app/login/hooks/useLoginForm.ts` (L114-118) | Si `isSetupCompleted === true` -> `router.push('/')` ; sinon `/setup` | Si `PLATFORM_ADMIN` -> `/admin` ; si `!isSetupCompleted` -> `/setup` ; sinon `/dashboard` (ou paramètre `next` validé) |
| `apps/web/src/app/login/hooks/useLoginForm.ts` (L87-96) | `handleEnterDemoMode` -> `router.push('/')` | Rediriger vers `/dashboard` (ou `/live-cockpit` selon CTA) en mode démo |
| `apps/web/src/app/setup/page.tsx` (L93) | Fin d'onboarding -> `router.push('/')` | Rediriger vers `/dashboard` |
| `apps/web/src/components/navigation/Navbar.tsx` (L134-136) | Logo principal -> `href="/"` même connecté | `href={session?.token ? '/dashboard' : '/'}` |
| `apps/web/src/components/navigation/Navbar.tsx` (L66-69) | `handleLogout()` efface `localStorage` sans rediriger | `AuthClient.clearSession()` + purge cookie session + `router.push('/login')` |
| `apps/web/src/components/navigation/CommandPaletteModal.tsx` (L43) | `Dashboard Exécutif & Arbitrage DZD` (`G D`) -> `href: '/'` | `href: '/dashboard'` + filtrage des commandes par rôle et vertical actif |
| `apps/web/src/app/settings/page.tsx` (L77) | Bouton `← Retour au Tableau de Bord` -> `href="/"` | `href="/dashboard"` |
| `apps/web/src/components/navigation/navigationConfig.ts` (L91) | `operations.href = '/'` | `'/dashboard'` (ou suppression du shell `HybridCommandShell` obsolète) |
| `apps/web/src/lib/routes.ts` (L1-33) | Contient `HOME: '/'`, sans `DASHBOARD` | Centraliser toutes les routes actives typées (`LANDING: '/'`, `DASHBOARD: '/dashboard'`, etc.) |
| `apps/web/src/app/page.tsx` (L1-12) & `/landing` | Les deux routes rendent `<LandingPageClient />` | `/` = vitrine publique (avec redirection optionnelle ou bannière nette vers `/dashboard` si déjà connecté), `/landing` = alias ou redirection vers `/` |

### 2.2 Failles de Sécurité & Cohérence des Menus

| Fichier | Anomalie observée | Correction requise |
| :--- | :--- | :--- |
| `apps/web/src/components/navigation/NavFeaturesMenu.tsx` | Affiche les 6 catégories (~44 liens) dont `Administration SaaS` (`/admin/*`) sans vérifier `user.role`, sans lien `/dashboard`, et sans filtrage `activityPack` | Ajouter un lien racine `/dashboard`, masquer `control-plane` hors `PLATFORM_ADMIN`, filtrer les modules selon rôle + `activityPack` + feature flags MVP |
| `apps/web/src/components/navigation/UserMenuDropdown.tsx` (L261-283) | `<Link href="/admin/ai-observability">` placé en dehors du bloc `user.role === UserRole.PLATFORM_ADMIN` | Déplacer ce lien à l'intérieur du bloc `PLATFORM_ADMIN` uniquement |
| `apps/web/src/components/navigation/MobileNavDrawer.tsx` (L174-175) | `isAdmin` inclut `UserRole.TENANT_ADMIN`, ce qui rend visible le bloc `control-plane` (`/admin/*`) | Restreindre `control-plane` à `UserRole.PLATFORM_ADMIN` uniquement ; garder `admin` (`Paramètres` tenant) pour `TENANT_ADMIN` |
| `apps/web/src/lib/api-auth.ts` (L161-181) | `getSavedTenants()` retourne en dur `{ name: 'Entreprise BTH', slug: 'entreprise-bth', email: 'admin@farsi.dz' }` | Supprimer tout tenant/email en dur hors environnement `NODE_ENV === 'development'` explicite |
| `apps/web/src/app/map/page.tsx` vs `maps/page.tsx` & `hardware/page.tsx` | Doublons de routes (`/map` autonome vs `/maps` -> `/live-cockpit`, `/hardware` -> `/telematics/hardware`) | Aligner la navigation sur les routes canoniques (`/live-cockpit`, `/telematics/hardware`) et unifier l'expérience |
| `apps/web/src/components/navigation/HybridCommandShell.tsx` / `TopGlobalNavbar.tsx` / `navigationConfig.ts` | Shell alternatif inutilisé avec données fictives (`320 UNITÉS`, `HQ-ALG-01`, `Maintenance 4.0`) | Archiver/supprimer ce shell doublon au profit d'un shell unique (`Navbar` + `TenantAuthGuard`) |

---

## 3. Plan d'Action Priorisé (4 Phases avec Critères de Sortie)

### Phase 1 — Correctifs P0 Bloquants (Sécurité, DB, Routage & Menus)
*Objectif : rendre le système sûr, cohérent après connexion et impossible à corrompre au boot.*

1. **Migration & Intégrité DB (Backend)**
   - Exclure `*_rollback.sql` (notamment `22b_rollback.sql`) de l'exécution automatique dans `apps/api/src/database/database.service.ts` (`runMigrations()`, L725-737).
   - Faire échouer le démarrage API (`fail-closed`) si une migration SQL échoue au lieu de logger en `debug`.
   - Déplacer le script de rollback vers un dossier dédié `infra/db/rollbacks/` non scanné par le runner.
   - Ajouter `22b_engine_rules_config_hardening.sql` dans les fichiers montés de `infra/compose.prod.secure.yaml` et passer l'image DB à `timescale/timescaledb:latest-pg16`.
2. **Sécurisation Ingestion & RBAC Backend**
   - Ajouter `@UseGuards(JwtAuthGuard, RolesGuard)` + dérivation stricte de `req.tenantId` sur `POST /api/v1/ingest/mode0-virtual` (`telemetry-ingestion.controller.ts` L98-105) ; interdire la lecture du `tenantId` depuis le body HTTP.
   - Implémenter `RolesGuard` + décorateur `@Roles(...)` dans `apps/api/src/auth/` et l'appliquer sur les contrôleurs tenant (`assets`, `work-orders`, `decisions`, `fiscal-compliance`, `tenants`, `dvir`).
3. **Correction Immédiate Post-Connexion & Déconnexion (Frontend)**
   - Créer une fonction partagée `resolvePostAuthRedirect(session, requestedNext?)` :
     - Si `next` est un chemin interne sûr (ex. `/work-orders`, jamais `//...` ou URL externe) -> rediriger vers `next`.
     - Sinon si `!tenant?.isSetupCompleted` -> `/setup`.
     - Sinon si `user?.role === 'PLATFORM_ADMIN'` -> `/admin`.
     - Sinon -> `/dashboard`.
   - Appliquer ce resolver dans `useLoginForm.ts` (login & demo), `setup/page.tsx`, et sur la redirection post-inscription (`register` -> `/setup` -> `/dashboard`).
   - Corriger tous les liens pointant à tort vers `/` (`Navbar.tsx` logo, `CommandPaletteModal.tsx` `G D`, `settings/page.tsx`, `routes.ts`).
   - Corriger `Navbar.tsx` `handleLogout()` pour rediriger vers `/login` et purger l'état de session/cookie.
4. **Garde de Routes & `middleware.ts` Next.js**
   - Compléter `AuthClient` avec un cookie de présence de session sécurisé (ou idéalement migration vers cookie `HttpOnly` + `/auth/refresh` en Phase 3) afin que `apps/web/src/middleware.ts` protège dès le serveur toutes les routes applicatives (`/dashboard`, `/assets`, `/work-orders`, `/dvir`, `/fiscal`, `/tco`, `/settings`, `/admin`, etc.) et redirige vers `/login?next=<path>` si non authentifié (sauf si mode démo explicitement activé en dev/sandbox).
   - Ajouter un composant `<AuthGuard>` client en défense en profondeur autour des layouts métier (pour gérer l'expiration JWT côté client et le retour propre vers `/login`).
5. **Nettoyage & Sécurisation des Menus (`Navbar`, `NavFeaturesMenu`, `UserMenuDropdown`, `MobileNavDrawer`)**
   - Supprimer l'accès visuel `/admin/ai-observability` hors `PLATFORM_ADMIN` dans `UserMenuDropdown.tsx`.
   - Corriger `isAdmin` dans `MobileNavDrawer.tsx` (`PLATFORM_ADMIN` uniquement pour `control-plane`).
   - Filtrer `FEATURE_CATEGORIES` (`NavFeaturesMenu.tsx`), `MOBILE_CATEGORIES` et `COMMANDS` (`CommandPaletteModal.tsx`) selon :
     - `user.role` (SuperAdmin vs Tenant Admin vs Opérateur/Atelier/Chauffeur/Comptable),
     - `tenant.activityPack` (`TRANSPORT`, `CONSTRUCTION`, `LIGHT_VEHICLES`, `MULTI`) et `featureFlags` (masquer en MVP les verticaux Phase 4 non activés : `agriculture`, `mining`, `tmd`),
     - `telemetry_tier` (honnêteté fonctionnelle Mode 0/1/2).
   - Ajouter `Tableau de Bord (/dashboard)` en première position de la navigation et supprimer `HybridCommandShell.tsx` / `TopGlobalNavbar.tsx` / `navigationConfig.ts` (ou les déprécier explicitement).
   - Retirer le fallback hardcodé `'Entreprise BTH'` / `'admin@farsi.dz'` de `AuthClient.getSavedTenants()` en production.

*Critère de sortie Phase 1 (`VERIFIED`) :* Test d'intégration API confirmant 401/403 sur `mode0-virtual` sans JWT et sur les actions non autorisées par rôle ; test DB confirmant que les règles `22b_engine_rules_config_hardening.sql` restent actives après boot ; test E2E Playwright/Vitest validant `login -> /setup -> /dashboard`, `login (setup done) -> /dashboard`, blocage `/dashboard` sans session (hors démo), et absence de tout lien `/admin*` pour un `TENANT_ADMIN`.

---

### Phase 2 — Packaging Navigation MVP & Expérience Métier Cohérente
*Objectif : proposer au client Transport Routier PL (50–200 véhicules) un cockpit épuré, lisible et sans friction.*

1. **Architecture de Menu Cible (Par Profil & Par Vertical)**
   - Structurer le menu principal en **4 pôles MVP lisibles** (plus `Administration SaaS` réservé `PLATFORM_ADMIN`) :
     1. **Pilotage & Flotte** : `/dashboard` (Cockpit Exécutif), `/assets` (Parc & Compteurs), `/drivers` (Conducteurs), `/dispatch` (Missions), `/live-cockpit` (Carte & Live).
     2. **Maintenance & Atelier** : `/dvir` (Inspection Chauffeur PWA), `/work-orders` (Ordres de Travail), `/preventive` (Maintenance Préventive), `/parts` (Stocks PDR), `/compliance` (ENACTA).
     3. **Carburant & Finance (DZD)** : `/fuel-scanner` (Naftal & Anti-Fraude), `/decisions` (Arbitrage SAD -> ADS), `/tco` (TCO & Rentabilité), `/fiscal` (DGI / G50), `/claims-fines` (Sinistres & Amendes).
     4. **Configuration** : `/settings` (Paramètres Tenant & Règles), `/settings/users` (Équipe & Rôles), `/settings/subscription` (Abonnement), `/setup` (Assistant).
   - Regrouper les modules spécialisés/avancés (`agriculture`, `mining`, `tmd`, `rental`, `logistics`, `cold-chain`, `oem-scraper`, `copilot`, `digital-twin`, `eco-driving`) derrière les packs `activityPack` / feature flags du tenant (activés uniquement pour les tenants souscrits ou en démonstration).
2. **Séparation stricte Réel vs Démo sur les Vues Opérationnelles**
   - Vérifier que lorsque `isDemoMode === false`, aucune page MVP (`/dashboard`, `/live-cockpit`, `/assets`, `/work-orders`, `/dvir`, `/fuel-scanner`) n'injecte de véhicules/KPI fictifs ; afficher des états vides actionnables (`EmptyFleetPrompt` -> « Ajouter un premier véhicule / Importer CSV / Configurer Traccar »).
   - Supprimer le dossier mort `apps/web/src/app/_legacy/` (18 fichiers obsolètes) afin d'assainir le code source et les recherches.

*Critère de sortie Phase 2 (`VERIFIED`) :* Revue UX sur les parcours clés (Directeur de Flotte, Chef d'Atelier, Chauffeur DVIR, Comptable) sur desktop et mobile (< 1024px via `MobileNavDrawer`) sans lien cassé ni fuite de module hors périmètre.

---

### Phase 3 — Fonctionnalités B2B Indispensables au MVP Opérationnel
*Objectif : permettre à une vraie PME algérienne d'exploiter DocteurFlotte avec toute son équipe sur le terrain.*

1. **Gestion Multi-Utilisateurs par Tenant (`/settings/users` + API `users`)**
   - Créer les endpoints backend sous `JwtAuthGuard` + `RolesGuard('TENANT_ADMIN')` : `GET /users`, `POST /users/invite` (ou création directe avec mot de passe temporaire), `PATCH /users/:id/role`, `PATCH /users/:id/status` (activation/désactivation).
   - Enforce le RLS PostgreSQL `tenant_id` sur toutes ces opérations.
   - Ajouter l'écran de gestion d'équipe dans `/settings`.
2. **Cycle Complet d'Authentification & Sessions**
   - Implémenter `refreshToken` (stocké hashé en DB avec rotation et révocation au logout) + `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/change-password`.
   - Réduire la durée de vie de l'`accessToken` (ex. 15 min) et privilégier les cookies `HttpOnly; SameSite=Lax; Secure` côté web.
3. **File d'Attente Télématique Persistante (BullMQ + Redis)**
   - Installer `bullmq` dans `apps/api` et remplacer la queue en mémoire `waitingJobs` / `processedEventIds` de `TelemetryWorkerService` par une file BullMQ persistante sur Redis + table d'idempotence DB (`provider, external_device_id, event_id`) conformément à `AGENTS.md` §7.5.
   - Câbler `TelemetryIngestionController` -> queue BullMQ -> Worker -> Decision Engine -> PostgreSQL/TimescaleDB.
4. **Stockage Objet Souverain (MinIO / S3) & Notifications**
   - Ajouter `minio` dans `infra/compose.prod.secure.yaml` + module `StorageService` (URLs présignées, validation MIME + taille, zéro stockage BLOB lourd en DB) pour photos DVIR, PV d'accidents, tickets Naftal et exports PDF G50/ENACTA.
   - Implémenter un `NotificationService` (SMTP souverain/local pour alertes critiques + abstraction SMS/WhatsApp DZ configurable dans `SystemConfig`) déclenché sur : échéance ENACTA (J-30 / J-15 / J-7), blocage sécurité R1 / DVIR critique, ouverture d'OT urgent.

*Critère de sortie Phase 3 (`VERIFIED`) :* Un `TENANT_ADMIN` invite un `WORKSHOP_CHIEF` et un `DRIVER` ; le `DRIVER` soumet un DVIR avec photo stockée sur MinIO ; l'anomalie déclenche un verrouillage `safety_gate = 'UNSAFE'` et un OT + alerte email ; redémarrer l'API Redis/Worker ne perd aucun événement télématique en attente.

---

### Phase 4 — Optimisations Techniques, Souveraineté & Déploiement Production
*Objectif : respecter le budget performance, la souveraineté air-gapped et passer les Exit Gates G0.1–G0.10.*

1. **Optimisations Frontend & Code-Splitting Restantes**
   - Éliminer la dépendance externe `fonts.googleapis.com` dans `apps/web/src/app/layout.tsx` (L55-60) en servant `Cairo` et `Readex Pro` en local (`next/font/local` dans `public/fonts/`) pour compatibilité 100 % air-gapped.
   - Découper et/ou lazy-loader (`next/dynamic`) les derniers gros composants clients encore > 700 lignes :
     - `apps/web/src/components/live-cockpit/VehicleDiagnosticTacticalHud.tsx` (1 872 L)
     - `apps/web/src/components/decisions/ProactiveAnomaliesWidget.tsx` (749 L)
     - `apps/web/src/components/fuel/CusumLegalReportViewer.tsx` (732 L)
     - `apps/web/src/app/admin/regulatory-studio/page.tsx` (720 L)
     - `apps/web/src/app/chantiers/page.tsx` (712 L)
     - `apps/web/src/app/eco-driving/page.tsx` (704 L)
     - `apps/web/src/components/preventive/BreakthroughInnovationsPanel.tsx` (701 L)
   - Supprimer `apps/web/src/app/_legacy/` après vérification qu'aucune route n'en dépend.
2. **Infrastructure Production & Observabilité (`infra/compose.prod.secure.yaml`)**
   - Ajouter les services manquants : `timescaledb` (au lieu de `postgres:16-alpine`), `valhalla` (routage topographique DZ), `minio` (stockage pièces/DVIR), `prometheus` + `grafana` + `alertmanager` (câblés sur `/metrics`), et un conteneur/cron de sauvegarde `pg_dump` chiffré avec test de restauration mensuel.
   - Vérifier la configuration TLS/reverse-proxy (Nginx/Caddy/Traefik), headers CSP stricts, `RateLimitGuard` sur auth/ingestion/AI, et `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` par défaut sur le build production client.
3. **CI/CD & Validation Finale (`VERIFIED`)**
   - Enrichir `.github/workflows/ci.yml` pour exécuter obligatoirement :
     1. `pnpm build` (vérification build Next.js production + bundle NestJS),
     2. Les suites E2E backend (`pnpm --filter @docteurflotte/api test:e2e`) avec vraie instance TimescaleDB + Redis (incluant tests d'isolation RLS inter-tenants A vs B),
     3. Un smoke test E2E Playwright sur les parcours critiques (`login`, `/setup`, `/dashboard`, `/dvir`, `/work-orders`, `/admin` bloqué pour non-superadmin).
   - Valider sur environnement staging production-like les Exit Gates `G0.1` à `G0.10` définis dans [`docs/development-plan-master-spec.md`](./development-plan-master-spec.md) et réaliser un pilote terrain réel (2 semaines, 10+ véhicules, DVIR mobile en zone blanche 3G).

---

## 4. Ordre d'Exécution Recommandé (Sprint par Sprint)

| Sprint | Contenu principal | Durée estimée | Livrable vérifiable |
| :--- | :--- | :---: | :--- |
| **Sprint 1 (P0)** | Fix `runMigrations` (`22b_rollback.sql`), TimescaleDB image, auth `mode0-virtual`, `RolesGuard`, fix redirections post-login (`/` -> `/dashboard`), `middleware.ts`, filtrage `NavFeaturesMenu` / `UserMenuDropdown` / `MobileNavDrawer` | 1 semaine | Tests API + E2E routing/menus verts |
| **Sprint 2 (P1)** | Gestion multi-utilisateurs tenant (`/settings/users`), refresh tokens + reset password, suppression `_legacy` + `HybridCommandShell`, fonts locales air-gapped, séparation stricte démo/réel | 1,5 semaine | Parcours B2B multi-rôles complet en staging |
| **Sprint 3 (P1/P2)** | Câblage BullMQ Redis pour télémétrie, MinIO S3 pour DVIR/Naftal/G50, notifications Email/SMS ENACTA/R1, découpage composants >700L | 1,5 semaine | Ingestion résiliente + alertes J-30/R1 vérifiées |
| **Sprint 4 (Prod)** | Stack complète `compose.prod.secure.yaml` (Valhalla, Prometheus/Grafana, Backups), `pnpm build` + E2E RLS en CI, Exit Gates G0.1–G0.10 + pilote terrain | 1–2 semaines | Go-Live Pilote 1 (50–200 véhicules PL) |

