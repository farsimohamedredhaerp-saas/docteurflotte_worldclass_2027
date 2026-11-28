# DOCTEURFLOTTE — MASTER SPEC & ROADMAP INDUSTRIEL v3.0
## Plateforme Souveraine de Télémétrie Multi-Métiers, Maintenance Prédictive OEM-First & Décision Réglementaire — Marché Algérien & Extensible

**Version :** 3.0 — Fusion MASTER_SPEC v2.0 + Roadmap NextTransit (22 août 2026)  
**Date :** 2026-11-21  
**Statut :** Document Directeur Unique (Spécification + Roadmap + État Réel d'Avancement)  
**Cible :** Google Antigravity IDE / Agents Autonomes / Architectes / Partenaires Stratégiques  
**Dépôt :** Monorepo TypeScript & Python — NestJS, FastAPI, Next.js 15, PostgreSQL 16 / TimescaleDB / PostGIS, Redis 7, BullMQ, Traccar 6.x, Flespi (failover stateless), Ollama Qwen 2.5  
**Document Associé :** [`AGENTS.md`](file:///e:/docteurflotte_2027_world_class/AGENTS.md) v4.0 (Contrat Maître d'Ingénierie — Garde-fous, DoD, règle finale)

---

## 1. Manifeste — Pourquoi DocteurFlotte Existe

Sur le marché algérien (Logistique, BTP & Mines, Agriculture, Agroalimentaire, Distribution, Hydrocarbures), les gestionnaires de flotte font face à quatre obstacles structurels :

1. **Hétérogénéité du parc et absence de boîtiers** — Conditionner le SaaS à l'installation matérielle bloque le cycle de vente et allonge le TTFV (*Time-To-First-Value*) de plusieurs mois.
2. **Coût de la panne imprévue et rareté des pièces OEM** — Une immobilisation sur la Transsaharienne, l'axe Alger–Hassi Messaoud ou la pénétrante de Béjaïa génère des surcoûts prohibitifs.
3. **Coulées de carburant et fraudes** — Siphonnage brusque et piquage lent (*Slow Bleeding*) pèsent lourdement sur la marge brute.
4. **Risque réglementaire et pénalités** — Un contrôle technique ENACTA expiré, une assurance RC/CatNat caduque, un dépassement de tonnage wilayal exposent à l'immobilisation immédiate.

La réponse DocteurFlotte n'est ni un GPS tracking, ni une dashboard de points sur une carte. C'est une **couche de décision prescriptive**, chiffrée en Dinars Algériens (DZD), opposable juridiquement, souveraine par construction.

### 1.1 La Rupture : Maintenance 5.0 Prescriptive Souveraine

| Génération | Paradigme | Limite / Rupture |
| :--- | :--- | :--- |
| **1.0 Réactive** | Casse sur route, dépannage d'urgence | Immobilisation lourde |
| **2.0 Préventive aveugle** | Intervalles calendaires fixes | Jet de lubrifiants encore viables |
| **3.0 Conditionnelle** | Voyants tableau de bord | Alerte tardive (>95°C, usure amorcée) |
| **4.0 Prédictive ML** | Modèles boîte noire probabilistes | Faux positifs, pas de chiffrage rentabilité |
| **5.0 Prescriptive (DocteurFlotte)** | Physique déterministe XAI + arbitrage SAD $\rightarrow$ ADS en DZD + assistant Darja local | **Rupture** |

**Trois invariants de rupture :**
- **Physique déterministe à 0 DA** — Zéro capteur externe requis. Modèles explicables (Arrhenius, Archard, EWMA thermique, CUSUM Page-Hinkley).
- **Arbitrage financier autonome en DZD** — Chaque signal devient un chiffrage Coût d'Inaction vs Coût d'Action Préventive, avec ROI opposable.
- **Souveraineté Loi 18-07** — Zéro PII sortante. LLM 100% local (Ollama). Cartographie MapLibre. Base PostgreSQL sur le territoire national.

### 1.2 Positionnement

```text
Télémétrie / Saisie Manuelle / DVIR / Naftal / OEM RMI
       ↓
CanonicalTelemetryEvent  (provider-agnostic)
       ↓
DeviceResolver → device_mappings → Tenant + Vehicle  (fail-closed)
       ↓
Moteur Physique Déterministe (6 organes, 58 Wilayas) + Règles Métier DZ
       ↓
Anomalie / Risque / Échéance
       ↓
Arbitrage SAD → ADS en DZD  (XAI, opposable)
       ↓
Décision Maintenance / Opérations / Coût / Blocage Réglementaire
```

> [!IMPORTANT]
> **La télémétrie est une entrée. Le Decision Engine est le produit.**

---

## 2. Principes Architecturaux Non Négociables

Tout développement **DOIT** respecter :

- **SECURITY FIRST / MULTI-TENANT FIRST / RLS FIRST** (`df_tenant_role`, Postgres RLS Fail-Closed)
- **SERVER AUTHORITY / ZERO TRUST / FAIL CLOSED**
- **PROVIDER-AGNOSTIC TELEMETRY** — Aucune logique métier dans un adapter (Traccar, Flespi, Teltonika, Wialon, ManualEntry)
- **BACKEND-OWNED DECISION ENGINE** — R1–R18 et 15 Règles Métier DZ restent provider-independent et purs
- **NO MOCK DATABASE / NO SECURITY BYPASS / NO FALSE COMPLETION**
- **AUDITABILITY** — hash-chain SHA-256, ledger append-only
- **DATA MINIMIZATION** — Loi 18-07 ANPDP, coupe-feu `Law1807SanitizerMiddleware`
- **SOVEREIGN DEPLOYMENT COMPATIBILITY** — Docker/VPS/Cloud/Algérie on-premise air-gapped
- **ZÉRO HARDCODE** — Tarifs Naftal, taux DGI, forfaits remorquage, seuils physiques $\rightarrow$ `SystemConfig` / `country_pack_dz` / `engine_rules_config` / `tenant_rule_config`
- **PROVIDER LOCK-IN PROHIBITION** — Remplacer Flespi $\leftrightarrow$ Traccar $\leftrightarrow$ Gateway $\leftrightarrow$ Manual ne modifie jamais R1–R18

Une fonctionnalité n'est **PAS** terminée parce que : l'UI marche, TS compile, une migration existe, un test existe, un webhook répond 200.

**Modèle de statut obligatoire :** `CONTRACT` | `IMPLEMENTED` | `VERIFIED` | `PARTIAL` | `REQUIRED` | `BLOCKED`. Jamais `IMPLEMENTED` $\rightarrow$ `VERIFIED` sans preuve exécutable.

---

## 3. Architecture « OEM-First & Hardware-Agnostic » — 3 Modes d'Exploitation

La plateforme opère dès J+1 sans attendre l'installation matérielle sur 100 % de la flotte.

| Mode | Source des Données | Fonctionnement Moteur | Cible Commerciale |
| :--- | :--- | :--- | :--- |
| **MODE 0 — Zéro Boîtier (OEM-First)** | Décodage VIN + OEM RMI · DVIR mobile OCR · Import Naftal (CSV/OCR) · Ordres de réparation | Estimation cinématique par carburant + missions Valhalla · Intervalles constructeurs ajustés climat DZ (Normal/Sévère) | Onboarding, sous-traitants, vieux camions, ateliers |
| **MODE 1 — GPS Standard (3 fils : +, −, Contact)** | Traccar existant · `gpsOdometerMeters` · Tension batterie · Contact filaire/virtuel | Suivi km & heures moteur virtuelles · Détection chute tension démarrage (SOH batterie) · Usure freins par décélération GPS + relief Valhalla | Flottes déjà équipées (Teltonika FMB920, Coban, Queclink, Ruptela) |
| **MODE 2 — Full CAN / J1939 / OBD-II / IoT** | Boîtiers CAN/J1939 via Traccar ou Flespi · Sondes capacitives · BLE · PTO | Maintenance prédictive temps réel RUL/VHI · DTC/SPN-FMI · Arrhenius huile · Colmatage FAP · Piquage carburant au ml | PL longue distance, BTP & carrières, frigorifique DSV, machinisme agricole ISOBUS |

> [!NOTE]
> **Honnêteté fonctionnelle par palier :** un actif `MODE_0_DECLARATIVE` ne **DOIT PAS** produire d'alertes nécessitant du CAN.

### 3.1 Verticalisation Multi-Métiers (`primary_industry`)

| Secteur | Spécificités |
| :--- | :--- |
| **Transport & Logistique** | Chaîne du froid BLE, réconciliation Naftal vs débitmètre CAN, ENACTA, restrictions horaires wilayales |
| **BTP & Mines** | Maintenance par heures moteur / PTO, geofencing chantier, coefficients filtration sévères |
| **Agriculture** | Heures tracteurs/moissonneuses, coefficient encrassement air/gazole (silice), ISOBUS J1939, tags BLE |
| **Ateliers** | Portail chefs d'atelier, OT générés par moteur, pièces, certification numérique |

### 3.2 Souveraineté & Cloisonnement Flespi
- Intégralité de la chaîne (App, API, PostgreSQL/TimescaleDB/PostGIS, Redis, Traccar, Valhalla/OSRM) hébergée en Algérie (Issal, AT, Ticos, on-premise).
- Flespi n'intervient qu'en décodeur stateless. Seul `device_imei` transite. Aucune PII (chauffeur, client, plaque, raison sociale) ne sort du territoire. Conformité Loi 18-07 ANPDP.

---

## 4. Telemetry Abstraction Layer & Pipeline Distribué

### 4.1 Provider Adapters — Abstraction Validée

```text
TelematicsProviderAdapter (interface)
    ├── FlespiAdapter          ✅ intégré
    ├── TraccarAdapter         ✅ validé par tests
    ├── ManualEntryAdapter     ✅
    ├── TeltonikaAdapter       ✅
    └── futurs adapters (Wialon, Ruptela, Queclink...)
```

**Règle absolue :** aucun adapter ne contient de logique métier. Tous produisent le même `CanonicalTelemetryEvent`. Remplacer un provider ne modifie pas R1–R18.

### 4.2 CanonicalTelemetryEvent — Format Unifié

| Clé canonique | Type SQL & Unité | Traccar | Flespi | Usage métier |
| :--- | :--- | :--- | :--- | :--- |
| `timestamp_utc` | TIMESTAMPTZ | fixTime/deviceTime | timestamp | Horodatage certifié |
| `latitude`/`longitude` | DOUBLE PRECISION | direct | position.* | Géorepérage, Valhalla |
| `altitude_m` | REAL | altitude | position.altitude | Énergie potentielle (freins) |
| `speed_kmh` | REAL | speed × 1.852 | position.speed | Cinématique, survitesse |
| `ignition_on` | BOOLEAN | attributes.ignition | engine.ignition.status | Segmentation trajets |
| `engine_state` | ENUM OFF/ON/IDLE | calculé | engine.motorhours.status | Ralenti, dilution huile |
| `odometer_km` | DOUBLE PRECISION | obdOdometer | vehicle.mileage | CAN prioritaire sur GPS |
| `engine_hours_s` | BIGINT | hours/1000 | motorhours × 3600 | BTP, engins, tracteurs |
| `engine_rpm` | INTEGER | attributes.rpm | engine.rpm | Surrégime, stress |
| `engine_load_pct` | REAL | engineLoad/io31 | engine.load | Stress thermique |
| `coolant_temp_c` | REAL | coolantTemp | engine.coolant.temperature | Culasse, thermostat |
| `battery_mv` | INTEGER | power/battery | external.powersource.voltage | SOH cranking |
| `fuel_level_pct` | REAL | fuel | fuel.level | Siphonnage, CUSUM |
| `fuel_used_total_l` | DOUBLE PRECISION | fuelUsed | fuel.consumed | Réconciliation Naftal |
| `def_level_pct` | REAL | adBlue | can.adblue.level | Bridage Euro 5/6 |
| `pto_engaged` | BOOLEAN | in1/in2/pto | can.pto.status | Benne, malaxeur, grue |
| `dtc_codes` | JSONB | dtcs | can.dtc/obd.dtc | P0xxx / SPN-FMI |

### 4.3 Pipeline Distribué — Fail-Closed

```text
Boîtier / Traccar / Flespi / Manual
        ↓
Webhook (auth gateway, rate limit Redis, replay check)
        ↓
202 Accepted (immédiat)
        ↓
BullMQ telemetry-ingestion (queue)
        ↓
Telemetry Worker  (concurrency=10, maxAttempts=3, backoff exp 2s/4s/8s, timeout 10s)
        ↓
Adapter Registry → Zod schema → Normalize
        ↓
DeviceResolver → device_mappings (autorité) → Tenant + Vehicle
        ↓
Cross-tenant check (fail-closed)
        ↓
PostgreSQL (UNIQUE event_id → idempotence finale)
        ↓
R1–R18 + 15 Règles Métier DZ
        ↓
Dashboard / Alerts / Work Orders
```

**Règles de production Fail-Closed :**
- Secret invalide, gateway inactive, rate limit dépassé, replay, payload malformé, cross-tenant spoofing, Redis DOWN pour contrôles sécurité $\rightarrow$ **REJET**.
- Aucun fallback silencieux vers la mémoire (`MemoryRateLimitStore` et `MemoryReplayStore` sont tests-only).

### 4.4 Device Resolver & Multi-Mapping
- `device_mappings` est l'autorité de résolution device $\rightarrow$ provider, identifiant externe, véhicule, tenant, état actif.
- Un véhicule peut avoir plusieurs mappings actifs (unicité `(provider, external_device_id)`, pas par véhicule).
- `is_primary` (contrainte d'unicité partielle) désigne la source autoritaire.
- `TelemetrySourceResolver` résout automatiquement en cas d'ambiguïté : priorité provider $\rightarrow$ télémétrie la plus récente $\rightarrow$ état explicitement non résolu (jamais de choix arbitraire).
- **Invariant critique :** `device_mappings.tenant_id == vehicles.tenant_id`. Contrainte DB (FK composite) ou trigger obligatoire. Un mapping qui viole l'invariant $\rightarrow$ **REJET**.

---

## 5. Modèle de Données Souverain

Extensions Postgres : `uuid-ossp`, `timescaledb`, `postgis`, `pg_trgm`.

### 5.1 Tables Clés

```sql
-- Tenants & Profil Métier
tenants (id, company_name, nif UNIQUE, primary_industry, default_climate_zone, created_at)
-- primary_industry ∈ LOGISTICS|TRANSPORT|BTP|AGRICULTURE|COLD_CHAIN|WORKSHOP
-- default_climate_zone ∈ TELL_URBAN|HIGH_PLATEAUS|SAHARA_SOUTH

-- OEM RMI (templates + tasks)
oem_maintenance_templates (wmi_prefix, make, model, engine_code, asset_category, fuel_type,
                           ref_consumption_l_100km, ref_consumption_l_hour, oil_capacity_liters, oil_norm_spec)
oem_maintenance_tasks (template_id, task_code, subsystem, normal_interval_*, severe_interval_*,
                       standard_labor_minutes, criticality_weight)

-- Véhicules (3 modes + états tridimensionnels)
vehicles (tenant_id, oem_template_id, vin UNIQUE, registration_plate, telemetry_mode,
          ingestion_provider, device_imei, operating_climate_zone,
          current_odometer_km, current_engine_hours, current_pto_hours,
          health_status, operational_status, safety_gate,  -- ← tridimensionnel
          status,                                            -- ← miroir legacy (trigger)
          vehicle_health_index, dispatch_status, updated_at)
-- telemetry_mode ∈ MODE_0_NO_BOX|MODE_1_GPS_BASIC|MODE_2_FULL_CAN
-- ingestion_provider ∈ NONE|TRACCAR_PRIMARY|FLESPI_FAILOVER
-- health_status ∈ Healthy|Attention|Critical|Unknown
-- operational_status ∈ AVAILABLE|IN_OPERATION|RESERVED|IN_MAINTENANCE|OUT_OF_SERVICE
-- safety_gate ∈ CLEARED|RESTRICTED|UNSAFE  (autorité : update_vehicle_safety_gate() uniquement)

-- Hypertable TimescaleDB
telemetry_events (time TIMESTAMPTZ, tenant_id, vehicle_id, source_provider,
                  latitude, longitude, altitude_m, speed_kmh, heading_deg,
                  ignition_on, engine_state, odometer_km, engine_hours_s,
                  engine_rpm, engine_load_pct, coolant_temp_c, ambient_temp_c,
                  battery_mv, fuel_level_pct, fuel_used_total_l, def_level_pct,
                  pto_engaged, harsh_event, dtc_codes JSONB, extra_iot_sensors JSONB,
                  event_id UNIQUE)  -- ← autorité idempotence
-- create_hypertable('telemetry_events','time', chunk_time_interval => INTERVAL '7 days')

-- Planning Maintenance
vehicle_maintenance_schedules (vehicle_id, oem_task_id, last_performed_*,
                               effective_interval_*, wear_ratio_pct,
                               predicted_rul_days, predicted_rul_km, status)

-- Conformité DZ
regulatory_compliances (tenant_id, entity_type VEHICLE|DRIVER, entity_id, document_type,
                        document_number, issued_at, expires_at, blocking_on_expiry, compliance_status)
-- document_type ∈ CONTROLE_TECHNIQUE_ENACTA|ASSURANCE_RC_CATNAT|VIGNETTE_AUTO|
--                 AUTORISATION_TRANSPORT_MARCHANDISES|AGREMENT_MATIERES_DANGEREUSES|
--                 PERMIS_CONDUIRE|BREVET_PROFESSIONNEL_CONDUCTEUR|CERTIFICAT_CHRONOTACHYGRAPHE

-- Telemetry abstraction
device_mappings (id, provider, external_device_id, vehicle_id, tenant_id, is_active, is_primary,
                 UNIQUE(provider, external_device_id))
telematics_gateways (id, tenant_id, provider, token_hash, is_active, created_at)

-- Decision Engine config
tenant_rule_config (tenant_id, rule_id CHECK rule_id ∈ R1..R18, param_key, param_value JSONB, scope ∈ VEHICLE|TENANT)
engine_rules_config (…, bi-temporel, voir AGENTS.md §8.3)

-- Audit (deux tables, deux audiences — voir AGENTS.md §11.2)
audit_log   (singulier — tenant-scoped, avant/après JSONB)
audit_logs  (pluriel   — platform-admin cross-tenant)
vehicle_safety_gate_history (vehicle_id, old_gate, new_gate, actor, reason, created_at)
```

### 5.2 Véhicule 360 — Modèle Tridimensionnel
`vehicles.status` (legacy) ne **DOIT PLUS** confluer trois concepts. Modèle contrat :
- `health_status` : `Healthy` | `Attention` | `Critical` | `Unknown`
- `operational_status` : `AVAILABLE` | `IN_OPERATION` | `RESERVED` | `IN_MAINTENANCE` | `OUT_OF_SERVICE`
- `safety_gate` : `CLEARED` | `RESTRICTED` | `UNSAFE`

`status` legacy est un miroir read-only piloté unidirectionnellement par trigger :
```sql
IF safety_gate = 'UNSAFE' THEN status := 'Critical' ELSE status := health_status;
```
Jamais l'inverse.

`safety_gate` a une autorité gouvernée : seul `update_vehicle_safety_gate()` peut la changer ; un trigger (`enforce_safety_gate_authority`) rejette toute autre `UPDATE`. R1 (Critical Safety) reste immuable, seuls ses appelants changent ce qu'ils écrivent.

`lifecycle_status` (`ORDERED` | `IN_SERVICE` | `IMMOBILIZED` | `RETIRED`) est un concept séparé, encore dépourvu de garde d'autorité (gap connu).

---

## 6. Les 6 Algorithmes Physiques & VHI

Modélisation explicable (XAI) des 6 organes d'usure, calibrée sur les 58 Wilayas (`ALGERIA_58_WILAYAS_PROFILES` : Tell côtier, Hauts-Plateaux, Sahara profond).

Coefficients de sévérité climatique :
- **Tell urbain** (Alger, Oran, Constantine, Annaba) : $\alpha = 0.75$ (trafic dense, ralenti)
- **Hauts-Plateaux** (Sétif, Batna, Bordj, Djelfa, Tiaret) : $\alpha = 0.80$ (déclivités, $-5^\circ\text{C}$ à $+42^\circ\text{C}$)
- **Sahara** (Hassi Messaoud, Ouargla, Adrar, In Salah, Tamanrasset) : $\alpha = 0.50$ filtration / $\alpha = 0.65$ huile ($> 45^\circ\text{C}$, silice abrasive)

### 6.1 Algorithme 1 — Dégradation Huile Moteur (RUL Huile)
Arrhenius couplé au ralenti prolongé et à la sévérité wilayale :

$$\Delta D_{\text{eff}} = \left( \Delta D_{\text{réel}} + \Delta t_{\text{idle}} \times v_{\text{éq\_idle}} \right) \cdot \Phi_{\text{Arrhenius}}(T) \cdot \Phi_{\text{charge}}(\text{RPM}, L) \cdot \frac{1}{\alpha_{\text{dz}}}$$

Avec :
- $v_{\text{éq\_idle}} = 35\text{ km/h}$
- $\Phi_{\text{Arrhenius}}(T) \approx 2^{\frac{T_{\text{coolant}} + 10 - 95}{10}}$ pour $T > 95^\circ\text{C}$
- $\Phi_{\text{charge}} = 1 + 0.45 \cdot (\text{RPM}/\text{RPM}_{\text{max}})^2 \cdot L/100$

### 6.2 Algorithme 2 — SOH Batterie par Cranking Drop

$$R_{\text{interne}} = \frac{V_{\text{repos}} - V_{\text{crank\_min}}}{I_{\text{start}}} \implies \text{SOH} = \text{clip}\left( \frac{V_{\text{crank\_min}}^{\text{corr}}(T) - V_{\text{crit}}}{V_{\text{neuf}} - V_{\text{crit}}} \times 100, \, 0, \, 100 \right)$$

Régression linéaire sur 15 démarrages $\rightarrow$ prédiction jours avant franchissement seuil critique ($9.6\text{ V}$ en 12V / $19.2\text{ V}$ en 24V).

### 6.3 Algorithme 3 — Modèle Thermique Résiduel (Culasse)

$$\hat{T}_{\text{coolant}} = T_{\text{thermostat}} + \beta_1 \frac{L}{100} + \beta_2 \max(0, T_{\text{amb}} - 25) - \beta_3 \sqrt{v}$$

Résidu $r_t = T_{\text{mesuré}} - \hat{T}_{\text{coolant}}$.  
- EWMA $> +7.5^\circ\text{C} \rightarrow$ entartrage radiateur / pompe.  
- EWMA $< -12^\circ\text{C}$ à $> 50\text{ km/h} \rightarrow$ thermostat bloqué ouvert.

### 6.4 Algorithme 4 — Usure Freins (Loi d'Archard)

$$\Delta E = \max\left(0, \, \frac{1}{2}m(v_1^2 - v_2^2) - mg\Delta h - E_{\text{aéro}} - E_{\text{frein\_moteur}}\right)$$

Comptabilise l'énergie dissipée par décélération active ($a < -1.1\text{ m/s}^2$).

### 6.5 Algorithme 5 — Colmatage FAP & Dérive Injecteurs
- Bilan massique suie à bas régime + contre-pression échappement (mbar).
- Dérive ratio carburant injecté / travail mécanique utile $> +7\% \rightarrow$ suspicion injecteur.

### 6.6 Algorithme 6 — Fraude Carburant (CUSUM Page-Hinkley)
- Siphonnage brusque à l'arrêt : chute jauge $> 4\%$ avec `ignition = false`.
- Piquage lent en roulant (CUSUM) :

$$S_k = \max\left(0, \, S_{k-1} + (\Delta V_{\text{réservoir}, k} - \Delta V_{\text{attendu}, k}) - \delta\right)$$

Compensation topographique Valhalla (dévers, déport sonde). Alerte si $S_k \ge h$ ($h = 15\text{ L}$, $k = 3.5\text{ L}$). Génération Dossier d'Expertise Technique (`DET-*`) SHA-256 opposable.

### 6.7 Implémentation Python Complète (`predictive_engine.py`)

```python
from dataclasses import dataclass
import math
from typing import Dict, List

@dataclass
class TelemetrySample:
    timestamp_s: float; speed_kmh: float; altitude_m: float; ignition_on: bool
    engine_rpm: int; engine_load_pct: float; coolant_temp_c: float; ambient_temp_c: float
    battery_mv: int; fuel_level_pct: float; fuel_used_cum_l: float; odometer_km: float

class PredictiveMaintenanceAndFraudEngine:
    CLIMATE_SEVERITY_ALPHA = {"TELL_URBAN": 0.75, "HIGH_PLATEAUS": 0.80, "SAHARA_SOUTH": 0.60}

    @classmethod
    def compute_oil_effective_wear_km(cls, prev: TelemetrySample, curr: TelemetrySample,
                                      climate_zone: str = "TELL_URBAN", max_rpm: int = 2500) -> float:
        dt_h = max(0.0, (curr.timestamp_s - prev.timestamp_s) / 3600.0)
        real_dkm = max(0.0, curr.odometer_km - prev.odometer_km)
        if not curr.ignition_on and curr.engine_rpm == 0:
            return 0.0
        is_idle = curr.engine_rpm > 400 and curr.speed_kmh < 3.0
        idle_km = dt_h * 35.0 if is_idle else 0.0
        t_oil = curr.coolant_temp_c + 10.0
        arr = math.pow(2.0, (t_oil - 95.0) / 10.0) if t_oil > 95.0 else 1.0
        rpm_r = min(1.2, curr.engine_rpm / float(max_rpm))
        load_r = min(1.0, max(0.0, curr.engine_load_pct / 100.0))
        stress = 1.0 + 0.45 * (rpm_r ** 2) * load_r
        alpha = cls.CLIMATE_SEVERITY_ALPHA.get(climate_zone, 0.75)
        return round((real_dkm + idle_km) * arr * stress / alpha, 4)

    @staticmethod
    def evaluate_battery_cranking_soh(crank_mv_hist: List[int], ambient_hist: List[float],
                                       is_24v: bool = True) -> Dict[str, float]:
        if not crank_mv_hist:
            return {"soh_pct": 100.0, "estimated_days_to_failure": 365.0}
        s = 2.0 if is_24v else 1.0
        v_new, v_crit = 11200.0 * s, 9600.0 * s
        corr = [v + 15.0 * s * (25.0 - t) for v, t in zip(crank_mv_hist, ambient_hist)]
        latest = corr[-1]
        soh = max(0.0, min(100.0, ((latest - v_crit) / (v_new - v_crit)) * 100.0))
        n = len(corr)
        if n >= 5:
            xm = (n - 1) / 2.0; ym = sum(corr) / n
            num = sum((i - xm) * (corr[i] - ym) for i in range(n))
            den = sum((i - xm) ** 2 for i in range(n)) or 1.0
            slope = num / den
            days = round(max(0.0, (latest - v_crit) / abs(slope)) / 4.0, 1) if slope < -5.0 else 180.0
        else:
            days = 180.0
        return {"soh_pct": round(soh, 1), "corrected_crank_mv": round(latest, 0),
                "estimated_days_to_failure": days}

    @staticmethod
    def analyze_cooling_residual(s: TelemetrySample, ewma_prev: float = 0.0) -> Dict[str, object]:
        if s.engine_rpm < 500:
            return {"ewma_residual_c": ewma_prev, "anomaly": "NONE"}
        exp = 86.0 + 14.0 * (s.engine_load_pct / 100.0) \
              + 0.35 * max(0.0, s.ambient_temp_c - 25.0) \
              - 0.85 * math.sqrt(max(0.0, s.speed_kmh))
        res = s.coolant_temp_c - exp
        ewma = 0.15 * res + 0.85 * ewma_prev
        anomaly = "NONE"
        if ewma >= 11.0 or s.coolant_temp_c >= 106.0:
            anomaly = "CRITICAL_OVERHEAT_OR_HEAD_GASKET_RISK"
        elif ewma >= 7.5:
            anomaly = "RADIATOR_CLOGGING_OR_WATER_PUMP_WEAR"
        elif ewma <= -12.0 and s.speed_kmh > 50.0:
            anomaly = "THERMOSTAT_STUCK_OPEN_OVERCONSUMPTION"
        return {"expected_coolant_c": round(exp, 1), "ewma_residual_c": round(ewma, 2), "anomaly": anomaly}

    @staticmethod
    def compute_brake_energy_mj(prev: TelemetrySample, curr: TelemetrySample, mass_kg: float = 18000.0) -> float:
        dt = curr.timestamp_s - prev.timestamp_s
        if dt <= 0 or dt > 30: return 0.0
        v1, v2 = prev.speed_kmh / 3.6, curr.speed_kmh / 3.6
        a = (v2 - v1) / dt
        if a >= -1.1: return 0.0
        ek = 0.5 * mass_kg * max(0.0, v1 ** 2 - v2 ** 2)
        dh = curr.altitude_m - prev.altitude_m
        ep = mass_kg * 9.81 * (-dh)
        return round(max(0.0, (ek + ep) * 0.75) / 1_000_000.0, 5)

    @staticmethod
    def detect_fuel_fraud(tank_l: float, prev_pct: float, curr_pct: float,
                          ecu_delta_l: float, dist_km: float, ref_l100: float,
                          ign_on: bool, cusum_l: float) -> Dict[str, object]:
        drop = ((prev_pct - curr_pct) / 100.0) * tank_l
        if not ign_on and dist_km < 0.2:
            if drop >= max(8.0, tank_l * 0.04):
                return {"fraud_type": "SUDDEN_SIPHONING_STOPPED",
                        "stolen_estimate_liters": round(drop, 1), "cusum_state_liters": cusum_l}
            return {"fraud_type": "NONE", "stolen_estimate_liters": 0.0, "cusum_state_liters": cusum_l}
        expected = ecu_delta_l if ecu_delta_l > 0 else (dist_km * ref_l100 / 100.0)
        new_cusum = max(0.0, cusum_l + (drop - expected) - 0.6)
        if new_cusum >= max(12.0, tank_l * 0.05):
            return {"fraud_type": "SLOW_FUEL_BLEEDING_OR_RETURN_LINE_TAP",
                    "stolen_estimate_liters": round(new_cusum, 1), "cusum_state_liters": round(new_cusum, 2)}
        return {"fraud_type": "NONE", "stolen_estimate_liters": 0.0, "cusum_state_liters": round(new_cusum, 2)}
```

### 6.8 VHI — Vehicle Health Index

$$\text{VHI} = \text{clip}\left(100 - \sum_i w_i \cdot \max(0, \text{Usure}_i - 70) - P_{\text{DTC}} - P_{\text{Thermique}} - P_{\text{Batterie}}, \, 0, \, 100\right)$$

- **$\text{VHI} \ge 80$ (Vert) :** apte à toute mission (Grand Sud inclus).
- **$50 \le \text{VHI} < 80$ (Orange) :** missions régionales/locales, OT planifié $< 7\text{ jours}$.
- **$\text{VHI} < 50$ (Rouge) :** `BLOCKED_SAFETY` — interdiction d'affectation.

---

## 7. Decision Engine — R1–R18 + 15 Règles Métier DZ

Le moteur est provider-independent et backend-owned.  
**Registre canonique énumérable :** `src/services/decisionEngine/ruleManifest.ts`.  
Un test (`ruleManifest.test.ts`) **DOIT** asserter que chaque règle active a une liste de call-sites non vide — prévient le mode de défaillance déjà observé (règles définies/testées sans aucun appelant production).

### 7.1 R1–R7 — Immuables sans sign-off
| Règle | Comportement |
| :--- | :--- |
| **R1** | Critical Safety — défaut critique $\rightarrow$ `safety_gate = UNSAFE` via RPC, retrait dispatch |
| **R2** | Schedule Conflict — départ $< 3\text{j}$ + maintenance ouverte $\rightarrow$ warning opérationnel |
| **R3** | Inventory Reservation — WO create : réserve · WO close : déduit · low stock : PR |
| **R4** | Total Repair Cost = Labor Hours × Rate + $\sum(\text{Qty} \times \text{Unit Cost})$ |
| **R5** | Budget Prioritization = Critical 40% + Days 30% + ROI 30% |
| **R6** | Telemetry Reconciliation — incident sans fault $\rightarrow$ WO investigation |
| **R7** | Strategic Variance — écart budget $> 10\% \rightarrow$ flag audit comptable |

### 7.2 R8–R18 — Extension contrôlée
| Règle | Statut | Module |
| :--- | :---: | :--- |
| **R8** Risk Scoring (rules/thresholds, PAS ML) — `vehicles.fault_score` | `ACTIVE` | `riskEngine.ts` |
| **R9** Priorisation réparation selon immobilisation déjà subie | `ACTIVE` | job `evaluate-fleet-availability` |
| **R10** — | planifiée | — |
| **R11** Anomalie consommation (baseline 90j, écart $> 20\%$) | `ACTIVE` | — |
| **R12** Pneumatiques (usure, rotation, pression) | `ACTIVE` | `tireRules.ts` |
| **R13** Conformité documentaire (fenêtre d'expiration) | `ACTIVE` | `complianceRules.ts` |
| **R14** TCO & recommandation remplacement (reporting, seuil configurable) | `ACTIVE` | `tco-report` |
| **R15** Optimisation affectation véhicule-mission | `BLOQUÉE` | Pas de concept "mission" dans le schéma |
| **R16, R17** — | planifiées | — |
| **R18** Apprentissage continu | planifiée | Pipeline offline, pas dans `evalRuleRn(...)` |

> [!NOTE]
> R1–R7 restent immuables. L'extension n'a ajouté que des règles sœurs, chacune dans son module, provider-independent et pure (pas d'accès DB dans la fonction).

### 7.3 Les 15 Règles Métier DZ (Piliers 1–4)

#### Pilier 1 — Fiscal (DGI/SCF)
| Code | Nom | Base | Verrou |
| :--- | :--- | :--- | :---: |
| `RULE_09_RAS` | RAS IBS 30% + TVA autoliq. 19% | Art. 156 CIDTA, Art. 83 CTCA | **OUI** |
| `RULE_10_GUARANTEE_WITHHOLDING` | Retenue garantie BTPH | Décret 15-247 | NON |
| `RULE_11_STAMP_DUTY` | Timbre & plafond espèces 1M DZD | Art. 258 Timbre, Art. 169 CIDTA | **OUI** |
| `RULE_12_F20_FRANCHISE` | Franchise F20/AAPI | Art. 42 CTCA | **OUI** |
| `RULE_13_VAT_FORFEITURE` | Déchéance TVA 20 Déc N+1 | Art. 34 CTCA | **OUI** |

- **Pilier 2 — Télématique/Physique :** `RULE_T01_CUSUM`, `RULE_T02_GHOST_REFUEL`, `RULE_T03_CYLINDER_HEAD`, `RULE_T04_IDLE_WASTE`, `RULE_T05_CLUTCH_SLIP`.
- **Pilier 3 — Réglementaire :** `RULE_R01_ENACTA` (verrou loi), `RULE_R02_DRIVING_HOURS`, `RULE_R03_COLD_CHAIN`.
- **Pilier 4 — Achats/Atelier :** `RULE_A01_THREE_WAY_MATCH`, `RULE_A02_SPARE_PARTS_SERIAL`, `RULE_A03_ODOMETER_CHECK`.

### 7.4 Configuration Tenant-Configurable
- Seuils/poids préalablement hardcodés (R5 scoring, R8 poids, R9 seuil, R12 pression, R13 fenêtre, R14 seuil TCO) $\rightarrow$ overridables via `tenant_rule_config` + `RuleConfigResolver`.
- **Précédence :** `VEHICLE > TENANT > GLOBAL plateforme > défaut code-level`. Un tenant qui ne configure rien $\rightarrow$ défaut code. Aucune ligne seedée n'est nécessaire pour que la règle fonctionne.
- Ne **PAS** forcer de config transverse (ex. priorité provider télématique) dans cette table — `rule_id` est CHECK-contraint sur R1–R18.

### 7.5 Verrou Légal Inviolable & Shadowing Interdit
- Paramètres `is_locked_by_law = TRUE` $\rightarrow$ modification impossible par le tenant (`ForbiddenException` + RLS).
- **Interdit** de créer une surcharge de scope inférieur pour un paramètre légal verrouillé — sinon la priorité de scope écrase silencieusement la valeur légale. Contrainte DB et/ou contrôle service + test RLS dédié.
- Visa Ed25519 obligatoire via `PublicationGateValidator` (Maker-Checker : `DRAFT` $\rightarrow$ `REVIEW_PENDING` $\rightarrow$ `SIGNED_EXPERT` $\rightarrow$ `PUBLISHED_ACTIVE` $\rightarrow$ `SUPERSEDED`). Gouvernance clés à formaliser (HSM, rotation, révocation, RBAC séparation Maker/Checker).

---

## 8. Moteur SAD → ADS & Décision Réglementaire DZ

### 8.1 Matrice Réglementaire Pré-Configurée

| Document | Périodicité | Pré-alerte | Décision automatique |
| :--- | :--- | :--- | :--- |
| **ENACTA PL/Public/Citernes** | 6 mois | J-30, J-15, J-7 | `BLOCKED_REGULATORY` + bon passage ENACTA |
| **ENACTA VL/Van** | 12 mois (>2 ans) | J-30, J-15, J-7 | Verrouillage J-0 00h01 |
| **Assurance RC/CatNat** | Annuelle/Semestrielle | J-30, J-7 | Hard-lock dispatch + notif juridique |
| **Permis C1/C2/E + Brevet** | selon visite médicale | J-45, J-15 | Retrait des suggestions d'affectation catégorie |
| **Agrément HAZMAT** | Annuel + visite citerne | J-45, J-15 | Interdiction mission HAZMAT + routage Valhalla hors tunnels |
| **Restrictions tonnage/horaires wilayales** | Arrêtés wilayaux | Continu | Ajustement ETD ou déviation |
| **Temps conduite (sécurité)** | 4h30 continu / 9h jour | Alerte 4h00 | Alerte chauffeur + guidage aire de repos |

### 8.2 Substitution Automatique Véhicule
Si véhicule assigné verrouillé (`BLOCKED_SAFETY` ou `BLOCKED_REGULATORY`) :

$$\text{Score}(v, M) = \mathbb{I}_{\text{Légal}}(v, M) \cdot \mathbb{I}_{\text{RUL}}(v, M) \cdot \left[ w_1 \text{VHI}_v - w_2 C_{\text{km}}(v) - w_3 D_{\text{approche}}(v, M) + w_4 \text{Équilibrage}(v) \right]$$

### 8.3 Arbitrage SAD $\rightarrow$ ADS
- Coût action préventive immédiate vs risque financier d'inaction (casse, pénalités, immobilisation).
- Forfait remorquage désertique : **75 000 DZD** (Ouargla, Tamanrasset, In Salah, Adrar) vs **35 000 DZD** Nord/Tell.
- Coût d'immobilisation journalière : **25 000 DZD/jour**.
- Calcul opposable de l'Économie Nette (DZD) et du ROI + suggestion d'actifs de substitution.

### 8.4 Fiscal DZ (extrait)
- NIF, NIS, RC, AI, Timbre fiscal.
- RAS 30%, TVA 19% autoliq., plafond espèces 1 000 000 DZD, déchéance TVA 20 Déc N+1.
- FX Banque d'Algérie à la date du fait générateur (Art. 14 CTCA), `Decimal.clone({precision: 28, rounding: HALF_UP})`, `EngineMath.roundDzd(value)`.
- Comptes SCF : 447200, 445660, 445760, 445780, 445790, 411700, 411000, 401000.

---

## 9. Architecture 5 Couches

```mermaid
flowchart TD
    subgraph Layer1["1. COUCHE D'ACQUISITION (HARDWARE-AGNOSTIC)"]
        M0["Mode 0 : Zero-Hardware<br/>(OEM RMI, Pleins Naftal, Valhalla, DVIR OCR)"]
        M1["Mode 1 : GPS Standard<br/>(Teltonika FMB920, Coban, Traccar)"]
        M2["Mode 2 : Full CAN / IoT<br/>(J1939, FMC650, Flespi, BLE)"]
    end

    subgraph Layer2["2. INGESTION & NORMALISATION SOUVERAINE"]
        TRAC["Traccar 6.x Self-Hosted<br/>(90-95% du parc - Port 5055/5023)"]
        FLES["Flespi Failover Stateless<br/>(5-10% exotique - Zéro PII)"]
        NORM["telemetry-normalizer Service<br/>(Format JSON Canonique Unique)"]
    end

    subgraph Layer3["3. STOCKAGE & ÉTATS TEMPS RÉEL"]
        REDIS[("Redis 7 Cluster<br/>(Last Known State & Pub/Sub)")]
        TIMESCALE[("PostgreSQL 16 + TimescaleDB<br/>(Hypertables Télémétrie + RLS)")]
    end

    subgraph Layer4["4. MOTEURS D'ANALYSE & PRÉDICTIF"]
        PDM["predictive-maintenance-engine<br/>(Arrhenius, Cranking SOH, Freins, VHI)"]
        FRAUD["fraud-detection-engine<br/>(Siphonnage & CUSUM Slow Bleeding)"]
    end

    subgraph Layer5["5. COEUR DÉCISIONNEL & APPLICATION SAAS"]
        DECISION["decision-engine (SAD/ADS)<br/>(ENACTA, Assurance, Substitution)"]
        DASH["Cockpit SaaS Next.js 15<br/>(Dense UI, Mode Sombre/Clair, Mobile DVIR)"]
    end

    M0 --> NORM
    M1 --> TRAC --> NORM
    M2 --> TRAC & FLES --> NORM
    NORM --> REDIS & TIMESCALE
    REDIS & TIMESCALE --> PDM & FRAUD
    PDM & FRAUD --> DECISION
    DECISION --> DASH
```

---

## 10. Sécurité Fail-Closed & Multi-Tenant

- **Auth :** frontend untrusted. `IDENTITY + ROLE + TENANT + RESOURCE + ACTION` déterminés côté backend.
- **Secrets :** `df_superadmin`, clés de service, creds migration $\rightarrow$ backend only. Interdits dans React, `VITE_*`/`NEXT_PUBLIC_*` sensibles, `localStorage`, logs, git.
- **RLS :** `df_tenant_role`, policies `SELECT`/`INSERT`/`UPDATE`/`DELETE`, `app.system_context = 'true'` infalsifiable (rôle PG dédié).
- **Invariant DEVICE $\rightarrow$ VEHICLE $\rightarrow$ TENANT :** contrainte DB (FK composite) ou trigger obligatoire.
- **Webhook :** auth gateway (token hashé) + provider + Zod + replay + idempotency + device/tenant/vehicle resolution + rate limit + body size + timeout.
- **Replay :** `event_id`, `(provider, external_device_id, event_id)` $\rightarrow$ `UNIQUE(event_id)` autorité finale PostgreSQL. Redis = optimisation, jamais remplacement.
- **SSRF :** bloquer `localhost`, `127.0.0.0/8`, `::1`, RFC1918, link-local, cloud metadata. Protocol allowlist + hostname + IP + redirect + timeout + size limit.
- **Web :** XSS, CSRF, SQLi, command injection, path traversal, prototype pollution, open redirects, CORS, session fixation, brute force, broken access control. Ne jamais interpoler SQL. Ne jamais exécuter de commandes shell avec un input non-trusted.
- **Loi 18-07 :** `Law1807SanitizerMiddleware` actif. PII jamais sortante. Seul `device_uuid` toléré vers les passerelles matérielles.

---

## 11. Observabilité, Audit, Résilience

### 11.1 Audit Hash-Chain
Table `engine_rules_audit_ledger` append-only avec `previous_record_hash` + `record_hash` SHA-256. Anti-fork via `pg_advisory_xact_lock`. Canonicalisation JSON RFC 8785. Permissions WORM : `REVOKE UPDATE, DELETE, TRUNCATE`. Job périodique de vérification + alerte `df_engine_rules_audit_chain_breaks_total`.

### 11.2 Deux Tables d'Audit (deux audiences)
- `audit_log` (singulier) — tenant-scoped, before/after JSONB, RLS. Écriture via `recordServerAudit`. Lecture via `getAuditTrail` / `FleetContext.getAuditTrailForVehicle`.
- `audit_logs` (pluriel) — platform-admin cross-tenant, `previous_value`/`new_value`, pas JSONB. Écriture via `platformAdminService.logAction()` + RPC `assign_driver_to_vehicle()`.

> [!NOTE]
> **Incohérence connue non résolue :** `update_vehicle_lifecycle()` écrivait dans `audit_logs`, puis la migration `20260847000000` l'a déplacé vers `audit_log` sur un raisonnement erroné. Conséquence : `VEHICLE_LIFECYCLE_CHANGED` visible côté tenant mais **PAS** côté platform-admin, contrairement à `DRIVER_ASSIGNED`. Décision produit non tranchée — ne pas "corriger" silencieusement.
>
> **Anti-pattern historique corrigé :** 7 sites d'écriture server-side échouaient silencieusement (`resource_type`, `resource_id`, `details` ne matchaient aucune colonne). Corrigé via `recordServerAudit`. Ne pas réintroduire de `.from('audit_log').insert(...)` bespoke.

### 11.3 Métriques Prometheus (Phase 2F)

| Métrique | Type | Labels |
| :--- | :---: | :--- |
| `df_engine_rules_evaluations_total` | Counter | `rule_code`, `scope_level`, `status` |
| `df_engine_rules_evaluation_duration_seconds` | Histogram | `rule_code`, `scope_level` (buckets 1/5/10/25/50/100 ms) |
| `df_engine_rules_cache_hits_total` | Counter | `cache_tier` (L1_MEM, L2_REDIS) |
| `df_engine_rules_cache_misses_total` | Counter | `rule_code` |
| `df_engine_rules_locked_violations_total` | Counter | `tenant_id`, `rule_code` |
| `df_engine_rules_audit_chain_breaks_total` | Counter | — |
| `df_engine_rules_stateful_glitches_total` | Counter | `rule_code`, `flag_type` |
| `redis_status`, `queue_waiting`/`active`/`failed`, `webhook_rejected`, `rate_limit_violations`, `replay_attempts`, `queue_latency`, `processing_latency`, `retry_count` | Gauge/Counter | — |

- **SLO mesurés :** P95 < 15 ms, P99 < 45 ms, cache hit $\ge 99.2\%$.
- **Corrélation :** `correlation_id` / `job_id` / `event_id`.

### 11.4 Résilience
- **Redis DOWN en production** $\rightarrow$ **FAIL CLOSED** (webhook rejeté, pas de fallback mémoire).
- **Ollama indisponible** $\rightarrow$ règles déterministes continuent.
- **Traccar/Flespi down** $\rightarrow$ Mode 0 / Déclaratif continue.
- **PostgreSQL down** $\rightarrow$ file d'attente (retry exp + DLQ), graceful shutdown SIGTERM.
- **Backups :** RPO/RTO définis, restore testé obligatoire, résidence Algérie (Loi 18-07).

---

## 12. Roadmap & État Réel d'Avancement

### Phase 1 — Socle SaaS 🟢 FONDATION
Multi-tenant, RBAC, PostgreSQL, RLS, users, vehicles, maintenance, inventory, audit, billing, FR/AR/EN.

### Phase 2 — Telemetry Abstraction & Security
| Sous-phase | Statut | Contenu |
| :--- | :---: | :--- |
| **2A — Telemetry Abstraction** | ✅ COMPLÉTÉE | Adapter, Registry, CanonicalEvent, DeviceResolver, `device_mappings` autorité, idempotence PG |
| **2B — Flespi Pipeline** | ✅ INTÉGRÉE | Premier provider de référence, sans privilège architectural |
| **2C — Traccar Adapter** | ✅ VALIDÉE TESTS | Zod strict, fail-closed, extraction uniqueId, cross-tenant protected |
| **2D — Webhook Security** | ✅ COMPLÉTÉE | `WebhookSecurityService`, gateway token hashé, rate limiting, replay, `UNIQUE(event_id)` |
| **2E — Redis + BullMQ** | 🟢 TERMINÉE & VÉRIFIÉE | Redis stores fail-closed, queue `telemetry-ingestion`, worker concurrency=10, retry 3×, DLQ, graceful shutdown |
| **2F — Observabilité** | 🟡 PROCHAINE | Métriques Phase 2F (voir §11.3) |

> Tests validés : `WebhookSecurity.test.ts` PASS · `TraccarIntegration.test.ts` PASS.

### Phase 3 — Production MVP / Fleet Pilot 🔴 PRIORITÉ COMMERCIALE
Onboarding tenant, mapping boîtiers, ingestion distribuée, supervision, maintenance, DVIR, R1–R18, monitoring, backups, procédures d'exploitation, première flotte réelle.

### Phase 4 — Industrialisation
Scaling horizontal, workers séparés, monitoring avancé, alerting, API publique, OpenAPI, CI/CD, DR, tests charge récurrents.

### Phase 5 — Intelligence Prédictive
Après accumulation de données réelles : détection anomalies, scoring dégradation, prédiction maintenance, analyse consommation, modèles statistiques/ML, recommandations. L'IA prédictive ne doit pas précéder la qualité et la traçabilité des données réelles.

### Phase 6 — Écosystème Enterprise
EDI, fournisseurs pièces, garages partenaires, API TMS/WMS, RFID/barcodes, ERP, SSO, ESG/CO₂, offline-first avancé.

### État Global (16 août 2026)
| Domaine | État |
| :--- | :---: |
| Architecture multi-tenant | 🟢 Avancée |
| Device Mapping | 🟢 En place |
| Telemetry Abstraction | 🟢 Validée |
| Flespi / Traccar Adapter | 🟢 Intégrés / Tests passés |
| Webhook Security | 🟢 Tests passés |
| Anti-Replay / Rate Limiting | 🟢 Validés |
| PostgreSQL idempotency | 🟢 Autorité finale |
| Redis distribué / BullMQ / Worker | 🟢 Phase 2E terminée |
| Load Testing | 🟡 À réaliser |
| Observabilité distribuée | 🟡 Phase 2F |
| Pilote flotte réel | 🟡 Prochaine étape |
| Decision Engine R8/R9/R11-R14 | 🟢 Actives (règles + config tenant) |
| Vehicle 360 | 🟡 Migrations écrites, db push à synchroniser |
| IA prédictive | ⚪ Après données réelles |
| API Enterprise / Offline-first avancé | ⚪ Future phase |

### 20 Modules Fonctionnels
`/` Landing · `/dashboard` Strategic · `/variance` R7 · `/vehicles` R1 Fleet Health · `/inventory` R3 · `/work-orders` R4 · `/conflicts` R2 · `/cae` R5 · `/incidents` R6 · `/mechanic` Mobile · `/driver` Mobile · `/tenant-config` · `/translation` · `/warranties` · `/fuel` · `/telemetry` · `/audit` · `/invitations` · `/billing` · `/forbidden` RBAC.

---

## 13. KPIs & Plan de Validation MVP

### 13.1 Cibles Produit (non encore mesurées en production)
| KPI | Objectif |
| :--- | :--- |
| Disponibilité flotte | $96.5\%$ |
| Réduction pannes route | $-45\%$ |
| Écart prévisionnel R7 | $< 5\%$ |
| Réduction MTTR | $-30\%$ |
| Webhooks correctement traités | $99.9\%$ |
| Perte d'événements acceptés | $0$ |
| Isolation cross-tenant | $100\%$ |
| Protection duplicates | $100\%$ |

### 13.2 Plan de Validation MVP
- **Sécurité :** mauvais secret · gateway inactive · provider inexistant · device inconnu · device inactif · cross-tenant spoofing · payload malformé · payload surdimensionné · flood webhook · shadowing d'un paramètre légal verrouillé · RLS asset (`asset_id` cross-tenant) · spoofing `app.system_context`.
- **Replay/Idempotence :** replay Redis · duplicate event · concurrence sur même événement · `UNIQUE(event_id)` PG.
- **Résilience :** Redis indisponible · PostgreSQL indisponible · queue indisponible · retry · DLQ · graceful shutdown · chaos Redis/TimescaleDB.
- **Charge :** 100 véhicules × 1 evt/10s · 500 × 1/10s · 1000 × 1/10s · montée progressive. Reconstruction état J1939 sur 1000+ paquets désordonnés. Outbox invalidation < 150 ms.

---

## 14. Protocole d'Exécution Agent (7 Étapes)

1. **Reconnaissance** — `git status`, `. .\scripts\load-env.ps1`, lire [`AGENTS.md`](file:///e:/docteurflotte_2027_world_class/AGENTS.md) v4.0.
2. **Cadrage** — relier à ce document, vérifier impacts Loi 18-07 / DZD / FR-AR-RTL / offline.
3. **Activation compétences** — consulter guides applicables.
4. **TDD** — tests incluant cas erreur réseau, données décalées, cross-tenant.
5. **Validation locale :**
   ```text
   pnpm --filter @docteurflotte/contracts build
   pnpm --filter @docteurflotte/web typecheck
   pnpm --filter @docteurflotte/api test   # 100 % vert
   pnpm --filter @docteurflotte/web test
   node scripts/guardrails/lint-zero-hardcode-ui.cjs
   ```
6. **Contrôle souveraineté** — zéro chaîne en dur, zéro IP externe non autorisée, zéro PII dans les flux.
7. **Compte rendu** — format obligatoire (`STATUT : PASS | PARTIAL | BLOCKED | NOT VERIFIED` + preuves).

> [!CAUTION]
> **Règle finale :** en cas d'incertitude $\rightarrow$ **STOP, REJECT + LOG SAFELY + PRESERVE DATA + REPORT THE FAILURE**. DocteurFlotte fail closed.

---

## 15. Référentiel Documentaire

| Niveau | Document | Rôle |
| :---: | :--- | :--- |
| **0** | **CE DOCUMENT ([`MASTER_SPEC.md`](file:///e:/docteurflotte_2027_world_class/MASTER_SPEC.md) & ROADMAP v3.0)** | Spécification + Roadmap + État réel unifiés |
| **0** | [`AGENTS.md`](file:///e:/docteurflotte_2027_world_class/AGENTS.md) v4.0 | Contrat maître d'ingénierie — garde-fous, DoD, règle finale |
| **1** | [`docs/country-packs/dz-algeria.md`](file:///e:/docteurflotte_2027_world_class/docs/country-packs/dz-algeria.md) | Pack réglementaire & métier Algérie (58 Wilayas, ENACTA, DGI, Naftal) |
| **1** | [`docs/roadmap.md`](file:///e:/docteurflotte_2027_world_class/docs/roadmap.md) | Feuille de route vivante, Quality Gates 0–7 |
| **1** | [`docs/architecture/core-architecture.md`](file:///e:/docteurflotte_2027_world_class/docs/architecture/core-architecture.md) | Multi-tenant RLS, Traccar, TimescaleDB, mobile offline |
| **2** | [`docs/agent-roles/`](file:///e:/docteurflotte_2027_world_class/docs/agent-roles/) | Architecte, Télématicien, Prédictif, Compliance, UX Terrain, Relecteur |
| **2** | [`docs/architecture/threat-model.md`](file:///e:/docteurflotte_2027_world_class/docs/architecture/threat-model.md) | STRIDE par module réel |
| **3** | [`.agents/skills/`](file:///e:/docteurflotte_2027_world_class/.agents/skills/) | Procédures d'ingénierie spécialisées |
| **Réf.** | [`packages/decision-engine/`](file:///e:/docteurflotte_2027_world_class/packages/decision-engine/) | Primitives exactes, AST évaluation, audit SHA-256, PublicationGateValidator Ed25519 |
| **Réf.** | `src/services/decisionEngine/ruleManifest.ts` | Registre canonique R1–R18 + call-sites |
| **Réf.** | `src/services/decisionEngine/ruleConfigResolver.ts` | Résolution `VEHICLE > TENANT > GLOBAL` |

---

## 16. Prochaine Action Immédiate

### Priorité 1 — Finaliser Phase 2F (Observabilité distribuée) avant pilote réel :
1. Brancher les métriques Prometheus §11.3 sur `TelemetryWorker` + `EngineRulesConfigService` + `BullMQ`.
2. Alerting : Redis down, hash-chain cassée, fallback anormal, taux glitch anormal.
3. Dashboard Grafana (queue latency, cache hit, violations verrou).

### Priorité 2 — Validation production avant flotte importante :
1. Tests de charge 100/500/1000 véhicules.
2. Pannes Redis / PostgreSQL / queue, concurrence, cross-tenant, récupération.
3. Backup + restore testé.

### Priorité 3 — Premier pilote flotte réel :
```text
Boîtier réel → Gateway → Webhook → Redis → BullMQ → Worker → Adapter Registry
    → CanonicalEvent → DeviceResolver → PostgreSQL → R1–R18 + 15 Règles DZ → Dashboard
```
**Mesurer :** qualité données · fréquence réelle · couverture capteurs · latence · faux positifs · disponibilité · valeur réelle des alertes.

> [!IMPORTANT]
> Le prochain jalon critique n'est plus l'ajout d'un provider. C'est de rendre l'ingestion distribuée, résiliente, observable et testable sous charge, puis de la confronter à une flotte réelle.
> 
> **DocteurFlotte 2027** — Plateforme souveraine DZ-first, security-first, provider-agnostic, auditable et opposable juridiquement. Ce document remplace et unifie MASTER_SPEC v2.0 et la Roadmap NextTransit v22-08-2026. Toute divergence entre ce document et le code/migrations réels doit être résolue en faveur du code réel et de la base de données (cf. hiérarchie des sources de vérité dans [`AGENTS.md`](file:///e:/docteurflotte_2027_world_class/AGENTS.md) v4.0 §4).
