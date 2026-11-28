# Plan Détaillé de Développement & Mise à Niveau — Cartographie Souveraine Algérie (PMTiles / MapLibre) & Routage Topographique Valhalla

**Date :** 2026-11-26  
**Référence Contrat :** [`AGENTS.md`](file:///e:/docteurflotte_2027_world_class/AGENTS.md) v4.0 (Loi 18-07 ANPDP, Air-Gapped Ready, Zéro Lock-in, Zéro Hardcode)  
**Spécifications liées :**
- [`docs/architecture/sovereign-offline-cartography-pmtiles.md`](file:///e:/docteurflotte_2027_world_class/docs/architecture/sovereign-offline-cartography-pmtiles.md)
- [`docs/architecture/sovereign-valhalla-topographic-routing.md`](file:///e:/docteurflotte_2027_world_class/docs/architecture/sovereign-valhalla-topographic-routing.md)

---

## 1. Audit Réel du Code Existant (Avant Planification)

Conformément au modèle de statut de [`AGENTS.md`](file:///e:/docteurflotte_2027_world_class/AGENTS.md) §3–4, l'inspection directe du dépôt révèle un **écart critique** entre les documents d'architecture / libellés UI et l'exécution réelle.

| Composant / Fichier | Statut Réel | Constat Vérifié dans le Code |
| :--- | :---: | :--- |
| Dépendances cartographiques web [`apps/web/package.json`](file:///e:/docteurflotte_2027_world_class/apps/web/package.json#L11-L18) | `REQUIRED` | `maplibre-gl`, `pmtiles`, `@protomaps/basemaps` et `@mapbox/mapbox-gl-rtl-text` sont **absents** de `dependencies`. Seuls `@docteurflotte/contracts`, `lucide-react`, `next`, `react`, `react-dom` sont installés. |
| Composant [`SovereignMapLibre.tsx`](file:///e:/docteurflotte_2027_world_class/apps/web/src/components/live-cockpit/SovereignMapLibre.tsx#L64-L157) | `PARTIAL` | Charge les packages via `import(/* webpackIgnore: true */ ...)` (échoue systématiquement faute de packages installés et déclenche `onFallbackRequested('OSM_TILES')`). Manque : CSS MapLibre, plugin RTL arabe (`setRTLTextPlugin`), sélection dynamique de langue (`lang: 'fr'` hardcodé L121), sources/couches GeoJSON (véhicules, corridors, géofences), et mention ODbL standard (`© OpenStreetMap contributors`). |
| Composant [`FleetMap.tsx`](file:///e:/docteurflotte_2027_world_class/apps/web/src/components/live-cockpit/FleetMap.tsx#L257) | `PARTIAL` | `mapEngine` est initialisé par défaut à `'OSM_TILES'` (L257). La fonction `getTileUrl` (L387–L415) effectue des requêtes sortantes vers `server.arcgisonline.com`, `tile.opentopomap.org` et `tile.openstreetmap.org` — **non souverain (Loi 18-07) et inopérant en air-gapped**. |
| Composant [`MapLibreCorridorsMap.tsx`](file:///e:/docteurflotte_2027_world_class/apps/web/src/components/cockpit/MapLibreCorridorsMap.tsx#L1-L520) (utilisé sur [`/map`](file:///e:/docteurflotte_2027_world_class/apps/web/src/app/map/page.tsx#L8-L52)) | `PARTIAL` | Malgré son nom, n'importe aucune librairie MapLibre ni PMTiles : affiche des cartes HTML/CSS stylisées avec 4 véhicules démo codés en dur (`displayVehicles`). |
| Service Worker [`apps/web/public/sw.js`](file:///e:/docteurflotte_2027_world_class/apps/web/public/sw.js#L39-L73) | `PARTIAL` | Contourne `/api/` et `/_next/`, mais pas `/maps/`. Doit explicitement exclure `/maps/` pour éviter toute interférence avec les requêtes `Range: bytes` (`206 Partial Content`) de PMTiles. |
| Assets statiques `apps/web/public/maps/` | `REQUIRED` | Répertoire inexistant. Aucun `algeria.pmtiles`, `fonts/`, `sprites/` ni plugin RTL hébergé localement. |
| Reverse Proxy [`infra/caddy/Caddyfile`](file:///e:/docteurflotte_2027_world_class/infra/caddy/Caddyfile#L6-L61) | `IMPLEMENTED` | Configure déjà `/maps/*` (`Accept-Ranges bytes`, CORS, `Content-Range`, cache 30 j) et `{$DOMAIN_MAPS:maps.localhost}`, mais le volume `maps_prod_data` est vide tant que les scripts ne l'ont pas alimenté. |
| Utilitaires [`topographic-router.ts`](file:///e:/docteurflotte_2027_world_class/apps/api/src/routing/topographic-router.ts#L1-L226) | `PARTIAL` | Fonctions pures testées unitairement (`decodePolyline6WithElevation`, `computeElevationProfile`, `validateRouteSanity`), mais **zéro appelant en production**, aucun client HTTP Valhalla ni cache Redis. |
| [`TopographicConsistencyService`](file:///e:/docteurflotte_2027_world_class/apps/api/src/fleet-intelligence/services/topographic-consistency.service.ts#L158-L211) | `PARTIAL` | N'interroge pas Valhalla `:8002` : `calculateValhallaMinDistance()` multiplie Haversine par un `sinuosityFactor` fixe (`1.18 / 1.25 / 1.35`) et fabrique même des coordonnées synthétiques (`36.7 + (wilayaCode % 5) * 0.2`) si absentes. |
| [`CusumLegalClerkService`](file:///e:/docteurflotte_2027_world_class/apps/api/src/fleet-intelligence/services/cusum-legal-clerk.service.ts#L83-L90) & [`DispatchDecisionController`](file:///e:/docteurflotte_2027_world_class/apps/api/src/fleet-intelligence/controllers/dispatch-decision.controller.ts#L72-L88) | `PARTIAL` | `CusumLegalClerkService` attend `roadGradePercent` déjà calculé en entrée ; `DispatchDecisionController` retourne `valhallaAvoidPolygons` mais aucun module ne les soumet à Valhalla `/route`. |
| Scripts [`setup-sovereign-maps.sh`](file:///e:/docteurflotte_2027_world_class/scripts/setup-sovereign-maps.sh#L1-L48) / [`.ps1`](file:///e:/docteurflotte_2027_world_class/scripts/setup-sovereign-maps.ps1#L1-L46) | `PARTIAL` | Le `.sh` hardcode l'URL figée `20261025.pmtiles`, omet `algeria-latest.osm.pbf`, le polygone `algeria.geojson`/`.poly` et le build Valhalla. Le `.ps1` n'affiche que des instructions sans rien télécharger. |
| Orchestration Docker (`compose*.yaml`) | `PARTIAL` | • [`infra/compose.yaml`](file:///e:/docteurflotte_2027_world_class/infra/compose.yaml) (dev) : absent de `valhalla` et serveur de tuiles.<br>• [`infra/docker-compose.onpremise.yml`](file:///e:/docteurflotte_2027_world_class/infra/docker-compose.onpremise.yml#L88-L157) : image obsolète `gisops/valhalla:latest`, `build_elevation=True` sans `tile_urls` ni `min_x/min_y/max_x/max_y` ni `build_tar`, URL tuiles incohérente (`http://localhost:8080/tiles` au lieu de `/maps`).<br>• [`infra/compose.prod.secure.yaml`](file:///e:/docteurflotte_2027_world_class/infra/compose.prod.secure.yaml#L319-L330) : image `ghcr.io/gis-ops/docker-valhalla/valhalla:latest` présente sous `profiles: ["routing"]`, mais sans `min_x/min_y/max_x/max_y`, sans `build_tar=True`, sans `build_time_zones=True`, sans `use_tiles_ignore_pbf`, sans `serve_tiles=True`, et le service `api` n'a pas `VALHALLA_URL`. |

---

## 2. Architecture Cible Unifiée (Source Unique `.osm.pbf`)

Pour garantir une souveraineté 100 % locale (y compris en **air-gapped**), toute la chaîne repose sur la source unique OpenStreetMap Algérie (Geofabrik) et un pipeline **Connecté (Build/Staging) → Isolé (Production Air-Gapped)** :

```text
[Machine de Build / Staging connectée]
  ├── 1. Geofabrik: algeria-latest.osm.pbf (~288 Mo) + algeria.geojson / algeria.poly
  ├── 2. Fond vectoriel PMTiles -> algeria.pmtiles
  │      • Option A (rapide) : pmtiles extract <dernier_build_protomaps> algeria.pmtiles --region=algeria.geojson [--maxzoom=14]
  │      • Option B (100% local / tags PL) : Planetiler (ghcr.io/onthegomap/planetiler:latest) depuis algeria-latest.osm.pbf
  ├── 3. Graphe routier Valhalla -> ./custom_files/{valhalla_tiles.tar, valhalla.json, elevation_tiles/}
  │      • Image : ghcr.io/gis-ops/docker-valhalla/valhalla:latest
  │      • BBox Algérie : min_x=-8.7, min_y=18.9, max_x=12.0, max_y=37.2
  │      • build_tar=True, build_admins=True, build_time_zones=True, build_elevation=True
  └── 4. Assets self-hosted -> /maps/{fonts, sprites, rtl/mapbox-gl-rtl-text.js}

                  │  Copie artefacts scellés (SHA-256)
                  ▼

[Serveur Production Souverain / Air-Gapped]
  ├── Caddy (:80/:443) sert /maps/* avec Accept-Ranges: bytes (HTTP 206)
  ├── Valhalla (:8002, réseau interne Docker uniquement)
  │      • use_tiles_ignore_pbf=True, force_rebuild=False, build_elevation=False (tiles déjà pré-incluses), serve_tiles=True
  └── NestJS API -> ValhallaClientService (POST /route, /height, /matrix, /trace_route) + Cache Redis (24h)
```

> [!IMPORTANT]
> **Point critique vérifié sur l'élévation Valhalla (`build_elevation=True`) :** l'image `ghcr.io/gis-ops/docker-valhalla/valhalla` télécharge les dalles SRTM lors de la phase de compilation si `build_elevation=True` et exige la bounding box (`min_x`, `min_y`, `max_x`, `max_y`). Sur un serveur **air-gapped**, il faut **impérativement** compiler le graphe + élévation sur la machine de build (avec `build_tar=True`), transférer `./custom_files/` (incluant `valhalla_tiles.tar`, `valhalla.json` et le dossier d'élévation) vers la production, puis démarrer la production avec `use_tiles_ignore_pbf=True`, `force_rebuild=False` et `build_elevation=False` (ou élévation déjà montée en lecture seule dans `/custom_files/elevation_data`).

> [!NOTE]
> **Choix Option A vs Option B pour `algeria.pmtiles` :**
> - **Phase immédiate (MVP / Sprint Carto 1) — Option A (`pmtiles extract` + `--region=algeria.geojson`) :** zéro coût de maintenance style, compatible nativement avec `@protomaps/basemaps` (`layers('protomaps', ...)`), léger (~120–250 Mo selon `--maxzoom=14` ou `15`), supporte déjà `name`, `name:fr`, `name:ar`, `name:en` dans les tuiles Protomaps.
> - **Phase avancée (Surcouche Poids Lourds / Zones Industrielles DZ) — Option B (Planetiler custom ou tuile vectorielle overlay) :** compilation directe depuis `algeria-latest.osm.pbf` (~288 Mo) pour inclure des couches métiers dédiées (tags `hgv`, `maxweight`, `maxheight`, stations Naftal, zones industrielles Rouïba/Arzew/Hassi Messaoud) ou export HDX (`hotosm_dza_roads`) en secours.

---

## 3. Plan de Développement Détaillé par Chantiers

### Chantier 1 — Pipeline Données & Artefacts Souverains (`/maps` & `valhalla_data`)

**Objectif :** Rendre reproductible la génération hors-ligne des tuiles vectorielles, polices, sprites, plugin RTL arabe et graphe Valhalla Algérie.

1. **Refonte de [`scripts/setup-sovereign-maps.sh`](file:///e:/docteurflotte_2027_world_class/scripts/setup-sovereign-maps.sh) et [`scripts/setup-sovereign-maps.ps1`](file:///e:/docteurflotte_2027_world_class/scripts/setup-sovereign-maps.ps1) :**
   - Supprimer la date hardcodée `20261025.pmtiles` : interroger l'index JSON officiel `https://build-metadata.protomaps.dev/builds.json` (ou accepter `--build-date=YYYYMMDD` / `--from-pbf` via Planetiler).
   - Télécharger `https://download.geofabrik.de/africa/algeria-latest.osm.pbf` et `https://download.geofabrik.de/africa/algeria.geojson` (plus `.poly`) dans `./data/osm/` avec vérification d'intégrité `.md5`.
   - Extraire `algeria.pmtiles` via `--region=algeria.geojson` (plus précis et léger que `--bbox`) avec option `--maxzoom=14` (défaut production compact) ou `--maxzoom=15` (urbain détaillé).
   - Ajouter un mode `--engine=planetiler` exécutant `ghcr.io/onthegomap/planetiler:latest` localement sur `algeria-latest.osm.pbf` pour build 100 % indépendant de Protomaps CDN.
   - Provisionner dans `<TARGET_DIR>/` (et `apps/web/public/maps/` en dev, ou volume Caddy `maps_prod_data` en prod) :
     - `algeria.pmtiles` + `algeria.pmtiles.sha256`
     - `fonts/` (Noto Sans + Noto Sans Arabic + Noto Sans Tifinagh pour Tamazight/Néo-Tifinagh)
     - `sprites/` (`v4/light.*`, `v4/dark.*` à la racine `/sprites/light.*` et `/sprites/dark.*` correspondant au chemin `sprite` de `SovereignMapLibre.tsx`)
     - `rtl/mapbox-gl-rtl-text.js` (copié depuis `@mapbox/mapbox-gl-rtl-text` en local — zéro requête CDN externe).
   - Implémenter réellement [`scripts/setup-sovereign-maps.ps1`](file:///e:/docteurflotte_2027_world_class/scripts/setup-sovereign-maps.ps1) sous Windows (Invoke-WebRequest + Docker `protomaps/go-pmtiles` ou binaire Windows) au lieu de simples `Write-Host`.
2. **Nouveau script `scripts/build-valhalla-algeria.sh` (et `.ps1`) :**
   - Prend `data/osm/algeria-latest.osm.pbf` et génère le package autonome `./infra/valhalla_custom_files/` contenant `valhalla_tiles.tar`, `valhalla.json` (adapté mémoire/polygons) et les tuiles d'élévation pré-compilées pour la BBox Algérie (`-8.7, 18.9, 12.0, 37.2`).
   - Génère un manifeste `valhalla-bundle.sha256` et une archive transportable pour déploiement air-gapped.

---

### Chantier 2 — Frontend MapLibre GL JS, Multilingue DZ & Zéro Fuite Externe (Loi 18-07)

**Objectif :** Remplacer les fallbacks externes et simulations CSS par un vrai moteur vectoriel MapLibre + PMTiles fonctionnant hors-ligne, bilingue FR/AR (+ Tamazight) avec couches métier temps réel.

1. **Installation des dépendances dans [`apps/web/package.json`](file:///e:/docteurflotte_2027_world_class/apps/web/package.json) :**
   - Ajouter : `maplibre-gl`, `pmtiles`, `@protomaps/basemaps`, `@mapbox/mapbox-gl-rtl-text`.
   - Supprimer le hack `/* webpackIgnore: true */` dans [`SovereignMapLibre.tsx`](file:///e:/docteurflotte_2027_world_class/apps/web/src/components/live-cockpit/SovereignMapLibre.tsx#L64-L66) au profit d'imports statiques ou `next/dynamic` standards typés TypeScript (`import 'maplibre-gl/dist/maplibre-gl.css'`).
2. **Mise à niveau de [`SovereignMapLibre.tsx`](file:///e:/docteurflotte_2027_world_class/apps/web/src/components/live-cockpit/SovereignMapLibre.tsx) :**
   - **Plugin RTL Arabe self-hosted :** enregistrer une seule fois (garde idempotente `getRTLTextPluginStatus()`) :
     ```ts
     maplibregl.setRTLTextPlugin(`${mapServerUrl}/rtl/mapbox-gl-rtl-text.js`, false);
     ```
   - **Multilingue FR / AR / Tamazight :**
     - Passer `locale` (`'fr' | 'ar' | 'en'`) dans les props (au lieu de `{ lang: 'fr' }` codé en dur L121).
     - Utiliser l'option `lang` de `@protomaps/basemaps` (`layers('protomaps', customTheme, { lang: locale === 'ar' ? 'ar' : 'fr' })`) et enrichir/ajuster l'expression `text-field` des couches de labels principales avec `['coalesce', ['get', 'name:ar'], ['get', 'name:fr'], ['get', 'name:ber'], ['get', 'name']]` selon la langue active.
     - Vérifier que les glyph ranges couvrent les écritures latine, arabe et tifinagh (fonts locales dans `/maps/fonts/`).
   - **Attribution légale ODbL conforme :** remplacer `'© OpenStreetMap Souverain (DocteurFlotte DZ)'` (L117) par `'© OpenStreetMap contributors (ODbL) • Cartographie Souveraine DocteurFlotte DZ'`.
   - **Couches Vectorielles Métier (GeoJSON temps réel) :**
     - Source `fleet-vehicles` (clustering actif à faible zoom + icônes orientées par `heading`, couleur par statut tridimensionnel `safety_gate` / `health_status`, badge `Mode 0 / Mode 1 / Mode 2`).
     - Source `algeria-corridors` (tracés Valhalla réels ou corridors RN1/A1/RN3/RN6 + zones blanches sahariennes + polygones d'interdiction PL par Wilaya).
     - Source `geofences` (dépôts Naftal, chantiers, bases vie) + source `active-route` (polyligne 3D Valhalla + profil d'élévation cliquable).
     - Popups / sélection véhicule synchronisée avec `onSelectVehicle` et panneau latéral.
3. **Correction de souveraineté dans [`FleetMap.tsx`](file:///e:/docteurflotte_2027_world_class/apps/web/src/components/live-cockpit/FleetMap.tsx) :**
   - Changer le moteur par défaut (L257) de `'OSM_TILES'` vers `'PMTILES'` (ou `'SOVEREIGN_LOCAL'` si `NEXT_PUBLIC_DISABLE_PMTILES=true`).
   - En production / air-gapped (`NEXT_PUBLIC_SOVEREIGN_OFFLINE_ONLY=true`), **désactiver complètement** l'accès aux domaines externes (`openstreetmap.org`, `opentopomap.org`, `arcgisonline.com` aux L394–414) afin qu'aucune IP ou coordonnée de flotte ne fuite hors d'Algérie en cas d'indisponibilité PMTiles (fallback vers le rendu vectoriel SVG souverain local, jamais vers un serveur tiers).
   - Aligner `NEXT_PUBLIC_MAP_SERVER_URL` par défaut sur `/maps` (servi en same-origin via Caddy `/maps/*` ou proxy Next.js/API en dev, supprimant tout problème CORS et CSP).
4. **Refonte de [`MapLibreCorridorsMap.tsx`](file:///e:/docteurflotte_2027_world_class/apps/web/src/components/cockpit/MapLibreCorridorsMap.tsx) sur [`/map`](file:///e:/docteurflotte_2027_world_class/apps/web/src/app/map/page.tsx) :**
   - Supprimer la simulation CSS et le tableau codé en dur `displayVehicles` comme unique source ; connecter à l'API flotte authentifiée (`vehicles` + dernier état télémétrique + routes calculées via le futur `RoutingController`) et rendre le vrai `<SovereignMapLibre>` avec tracés corridors & graphes de pente Valhalla.
5. **Service Worker [`apps/web/public/sw.js`](file:///e:/docteurflotte_2027_world_class/apps/web/public/sw.js) & CSP [`apps/web/next.config.ts`](file:///e:/docteurflotte_2027_world_class/apps/web/next.config.ts) :**
   - Dans `sw.js` (L40), ajouter `url.pathname.startsWith('/maps/')` à l'exclusion de cache intercepteur pour laisser `pmtiles` exécuter ses requêtes HTTP `Range: bytes=...` (`206 Partial Content`) sans altération.
   - Dans `next.config.ts`, restreindre en prod la CSP (`img-src`, `connect-src`, `script-src`) pour retirer `https://*`, `https://unpkg.com` et `https://cdn.jsdelivr.net` lorsque le mode souverain strict est activé, en autorisant uniquement `'self'`, `blob:`, `data:` et `${NEXT_PUBLIC_MAP_SERVER_URL}`.

---

### Chantier 3 — Backend `RoutingModule` & Connexion Réelle à Valhalla (:8002)

**Objectif :** Transformer Valhalla d'une promesse textuelle en service backend NestJS robuste, résilient (circuit-breaker + cache Redis) et exploité par le Decision Engine.

1. **Création du module `apps/api/src/routing/routing.module.ts` & `ValhallaClientService` :**
   - Variable de configuration centralisée : `VALHALLA_URL` (défaut `http://valhalla:8002` en Docker, `http://localhost:8002` en local), `VALHALLA_TIMEOUT_MS` (défaut `3500` ms).
   - Endpoints Valhalla consommés :
     - `POST /route` avec `"costing": "truck"` (ou `"auto"` pour VL), paramètres PL injectés dynamiquement depuis le profil véhicule DB (`height`, `width`, `length`, `weight`, `axle_load`, `axle_count`, `hazmat`, `exclude_unpaved`) + `exclude_polygons` issus de `RegulatoryGateService.evaluateWilayaRestrictions()` + `directions_options: { units: 'kilometers', language: 'fr-FR' | 'ar' }`.
     - `POST /height` (`range: true`, `resample_distance: 250`) pour calculer le profil altimétrique et le pourcentage de pente exacte (`roadGradePercent`) d'un événement ou d'un trajet.
     - `POST /trace_route` (map-matching des traces GNSS Mode 1 sur la voirie OSM Algérie pour éliminer les dérives GPS et extraire la pente réelle segment par segment).
     - `POST /sources_to_targets` (`/matrix`) pour les substitutions de dispatch multi-véhicules.
   - **Exploitation effective de [`topographic-router.ts`](file:///e:/docteurflotte_2027_world_class/apps/api/src/routing/topographic-router.ts) :** décoder `trip.legs[].shape` (polyline précision 6) + altitudes `/height`, calculer `computeElevationProfile()` (D+, D-, pente max) et valider la cohérence avec `validateRouteSanity()`.
   - **Cache Redis (`RouteCacheService`) :** clé déterministe SHA-256 `(origin, destination, costingProfileHash, avoidPolygonsHash)` avec TTL 24h (invalidation sur version de graphe Valhalla) et fallback dégradé contrôlé (Haversine × sinuosité) *uniquement* si Valhalla est injoignable, en loggant `routingSource: 'VALHALLA' | 'DEGRADED_FALLBACK'`.
   - **Sécurité SSRF & Validation :** schéma Zod / `class-validator` bornant les coordonnées à l'Algérie (lat `[18.5, 37.6]`, lon `[-9.0, 12.5]`), URL Valhalla verrouillée côté serveur (`AGENTS.md` §6.7).
2. **Contrôleur API `apps/api/src/routing/routing.controller.ts` :**
   - Protégé par `JwtAuthGuard` + `RolesGuard` + contexte tenant (`AGENTS.md` §6.1–6.3).
   - Endpoints exposés :
     - `POST /api/routing/truck-route` (calcul itinéraire PL + profil altimétrique + avertissements pentes > 7 % / ponts bas / zones Wilayas)
     - `POST /api/routing/elevation-profile` (profil 3D sur tracé GPS ou couple O/D)
     - `GET /api/routing/health` (état du graphe Valhalla, timestamp tuiles, latence `/status`)
3. **Branchement sur les moteurs métier existants :**
   - **[`TopographicConsistencyService`](file:///e:/docteurflotte_2027_world_class/apps/api/src/fleet-intelligence/services/topographic-consistency.service.ts) :** injecter `ValhallaClientService` en source primaire pour `calculateValhallaMinDistance()` (et supprimer/signaler comme bloquant les coordonnées synthétiques de Wilaya lorsque les coordonnées réelles sont obligatoires en audit DGI/Mode 0).
   - **[`CusumLegalClerkService`](file:///e:/docteurflotte_2027_world_class/apps/api/src/fleet-intelligence/services/cusum-legal-clerk.service.ts) :** si `roadGradePercent` n'est pas fourni par le capteur, l'enrichir automatiquement via `ValhallaClientService.getRoadGradeAtPoint(lat, lon, heading)` (`POST /height` autour du point d'incident) avant scellement SHA-256 du PV.
   - **[`DispatchDecisionController`](file:///e:/docteurflotte_2027_world_class/apps/api/src/fleet-intelligence/controllers/dispatch-decision.controller.ts) :** calculer l'itinéraire PL réel en passant `wilayaCheck.avoidPolygons` dans `exclude_polygons` et joindre distance, durée, D+ et polyligne à la réponse de mission.
4. **Géocodage local Algérie (58 Wilayas / Communes) :**
   - Alimenter une table PostGIS `algeria_admin_boundaries` / `algeria_poi_index` à partir de l'extrait `algeria-latest.osm.pbf` (frontières administratives Wilayas + Communes + noms FR/AR + stations Naftal) pour recherche d'adresses 100 % hors-ligne sans Nominatim externe.

---

### Chantier 4 — Infrastructure Docker, Dev, Prod & Air-Gapped

1. **Unification des fichiers Compose :**
   - **[`infra/compose.yaml`](file:///e:/docteurflotte_2027_world_class/infra/compose.yaml) (Dev) :** ajouter le service `valhalla` (`ghcr.io/gis-ops/docker-valhalla/valhalla:latest`, port `8002`, profil optionnel ou actif) et monter `./apps/web/public/maps` sur `/var/www/maps` via Caddy dev (ou Nginx minimal Range-compatible) pour tester `Range: bytes` (206) dès le poste développeur.
   - **[`infra/compose.prod.secure.yaml`](file:///e:/docteurflotte_2027_world_class/infra/compose.prod.secure.yaml) :**
     - Compléter `valhalla` (L319–330) avec :
       ```yaml
       environment:
         tile_urls: ${VALHALLA_PBF_URL:-}
         min_x: "-8.7"
         min_y: "18.9"
         max_x: "12.0"
         max_y: "37.2"
         build_tar: "True"
         build_admins: "True"
         build_time_zones: "True"
         build_elevation: ${VALHALLA_BUILD_ELEVATION:-False}
         use_tiles_ignore_pbf: ${VALHALLA_USE_TILES_IGNORE_PBF:-True}
         force_rebuild: "False"
         serve_tiles: "True"
       ```
     - Ajouter `VALHALLA_URL: http://valhalla:8002` dans l'environnement du service `api` (L100+) et `NEXT_PUBLIC_MAP_SERVER_URL: /maps` dans `web`.
     - Vérifier le healthcheck HTTP Valhalla (`curl -sf http://localhost:8002/status || exit 1`).
   - **[`infra/docker-compose.onpremise.yml`](file:///e:/docteurflotte_2027_world_class/infra/docker-compose.onpremise.yml) :**
     - Remplacer `gisops/valhalla:latest` (L90) par `ghcr.io/gis-ops/docker-valhalla/valhalla:latest`.
     - Aligner les variables `valhalla` sur le mode air-gapped (`use_tiles_ignore_pbf=True`, `build_tar=True`, bbox Algérie) et corriger `NEXT_PUBLIC_MAP_SERVER_URL` (L128) de `http://localhost:8080/tiles` vers `/maps`.
2. **Documentation & Exploitation Air-Gapped :**
   - Mettre à jour [`docs/architecture/sovereign-offline-cartography-pmtiles.md`](file:///e:/docteurflotte_2027_world_class/docs/architecture/sovereign-offline-cartography-pmtiles.md) et [`docs/architecture/sovereign-valhalla-topographic-routing.md`](file:///e:/docteurflotte_2027_world_class/docs/architecture/sovereign-valhalla-topographic-routing.md) une fois implémentés pour refléter exactement les symboles et chemins vérifiés.

---

## 4. Matrice de Validation & Critères pour Passer au Statut `VERIFIED`

Aucune tâche de ce plan ne peut être déclarée `VERIFIED` sans preuve exécutable (voir [`AGENTS.md`](file:///e:/docteurflotte_2027_world_class/AGENTS.md) §3) :

| Domaine | Test / Preuve Exécutable Requise | Seuil d'Acceptation |
| :--- | :--- | :--- |
| **PMTiles Byte-Range** | `curl -I -H "Range: bytes=0-1023" https://<domain>/maps/algeria.pmtiles` | Code HTTP `206 Partial Content`, `Accept-Ranges: bytes`, `Content-Range` présent. |
| **Zéro Fuite Loi 18-07** | Inspection réseau DevTools / Playwright sur `/live-cockpit` et `/map` | **0 requête** vers `openstreetmap.org`, `opentopomap.org`, `arcgisonline.com`, `unpkg.com`, `jsdelivr.net` ou Google Fonts. |
| **Multilingue FR / AR** | Capture & inspection DOM/Canvas en locale `fr` et `ar` (ex. Alger / الجزائر, Oran / وهران) | Libellés arabes rendus de droite à gauche sans inversion ni caractères manquants (`mapbox-gl-rtl-text.js` chargé depuis `/maps/rtl/`). |
| **Mode Air-Gapped** | Coupure réseau WAN sur stack Docker Compose (`use_tiles_ignore_pbf=True`) | Fond de carte zoom 5→14, recherche Wilaya et calcul d'itinéraire Valhalla 100 % fonctionnels. |
| **Routage Poids Lourds** | Test d'intégration API `POST /api/routing/truck-route` : Alger → Sétif (A1) & Alger → Ghardaïa (RN1 / Gorges de la Chiffa) | Distance routière réaliste, `routingSource: 'VALHALLA'`, profil élévation 3D non vide, application des `exclude_polygons` Wilaya, latence < 200 ms à froid / < 10 ms sous cache Redis. |
| **Intégration CUSUM** | Test E2E `CusumLegalClerkService` sur pente RN1 sans `roadGradePercent` manuel | Pente résolue automatiquement par Valhalla `/height` et scellée dans le PV bilingue SHA-256. |
| **Sécurité Multi-Tenant** | Tests E2E auth/tenant sur `/api/routing/*` + bornage coordonnées + `verify-all.cjs` | `401` sans JWT, rejet SSRF / coords hors bornes, `verify-all.cjs` & `pnpm build` verts. |

---

## 5. Ordre d'Exécution Recommandé

1. **Lot A (Données & Infra locale — 1–2 jours) :** Refonte `setup-sovereign-maps.{sh,ps1}` + `build-valhalla-algeria.{sh,ps1}` + génération locale `algeria.pmtiles`, fonts/sprites/RTL + build graphe `valhalla_tiles.tar` + alignement des 3 fichiers Compose et `sw.js`.
2. **Lot B (Backend Valhalla — 2–3 jours) :** Création `ValhallaClientService` + `RouteCacheService` + `RoutingController` + branchement dans `TopographicConsistencyService`, `CusumLegalClerkService` et `DispatchDecisionController` + tests unitaires et d'intégration contre container Valhalla réel.
3. **Lot C (Frontend MapLibre Souverain — 2–3 jours) :** Installation `maplibre-gl` / `pmtiles` / `@protomaps/basemaps` / `@mapbox/mapbox-gl-rtl-text`, mise à niveau `SovereignMapLibre.tsx` (FR/AR/RTL + couches GeoJSON flotte/corridors/routes), sécurisation `FleetMap.tsx` (défaut `PMTILES`, zéro fallback externe en mode souverain) et remplacement simulation dans `MapLibreCorridorsMap.tsx`.
4. **Lot D (Validation `VERIFIED` — 1 jour) :** Suite Playwright zéro-fuite réseau + test air-gapped complet + bench Valhalla + mise à jour des docs d'architecture.

