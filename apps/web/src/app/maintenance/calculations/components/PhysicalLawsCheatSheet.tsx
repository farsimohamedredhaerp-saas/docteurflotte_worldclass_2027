'use client';

import React from 'react';
import { IconActivity, IconMapPin } from '@/components/navigation/TechIcons';

export function PhysicalLawsCheatSheet() {
  const laws = [
    {
      organ: 'ENGINE_OIL (Huile Moteur)',
      lawName: 'Oxydation Cumulée d’Arrhenius, Charge & Abrasion Wilaya',
      formula: 'D_oil = ∫ [ k_th(T_oil) + k_fuel(SPN 183) + k_abr(κ_wilaya, SPN 107) ] dt',
      spns: 'SPN 175 • SPN 183 • SPN 92 • SPN 107 • Wilaya',
      xai: 'Décomposition additive exacte : % thermique + % carburant/charge + % abrasion silice.',
      thresholds: 'Préventive : D_oil ≥ 80% | Critique : D_oil ≥ 100% ou T_oil ≥ 125°C',
    },
    {
      organ: 'BATTERY_CRANKING (Batterie de Démarrage)',
      lawName: 'Impédance Normalisée à 25°C & Dérive Temporelle',
      formula: 'R_25 = ((V_ocv - V_min) / I_crank) · exp(0.015 · (T_amb - 25))',
      spns: 'SPN 168 • SPN 171 • EWMA + Dérive dR_25/dt',
      xai: 'Corrige l’illusion de capacité à 45°C au Sahara et isole la dérive de sulfatation.',
      thresholds: 'Préventive : R_25 ≥ 1.6·R_0 ou dR/dt ≥ +0.12 mΩ/j | Critique : ≤ 9.4V / 18.8V',
    },
    {
      organ: 'BRAKE_PADS (Plaquettes & Garnitures)',
      lawName: 'Archard Non-Linéaire sous Bilan Valhalla & Ralentisseur',
      formula: 'W_mec = ½mΔv² + m·g·sin(θ)·d - W_ret(SPN 520/513)',
      spns: 'SPN 520 • SPN 513 • Pente θ Valhalla • T_disc',
      xai: 'Ventile % urbain Stop&Go, % pentes nettes du ralentisseur et % sur-usure >280°C.',
      thresholds: 'Préventive : garniture ≤ 25% | Critique : ≤ 12% ou T_disc ≥ 360°C (fade)',
    },
    {
      organ: 'COOLING_SYSTEM (Refroidissement & Culasse)',
      lawName: 'Écart Résiduel Normalisé, Encrassement & Joint de Culasse',
      formula: 'ε_cool = EWMA(T_eau - T_nom(SPN 92, SPN 171)) | I_rad(SPN 977)',
      spns: 'SPN 110 • SPN 175 • SPN 92 • SPN 171 • SPN 977',
      xai: 'Sépare encrassement sable radiateur (ventilateur saturé) et instabilité rapide culasse.',
      thresholds: 'Préventive : ε_cool ≥ +6°C | Critique : ≥ +12°C, T_eau ≥ 105°C ou |dT/dt| > 0.45°C/s',
    },
    {
      organ: 'DPF_FILTER (Filtre à Particules FAP)',
      lawName: 'Darcy Corrigé (Q_vol, μ_gaz) & Bilan Suie / Cendres',
      formula: 'R_norm = ΔP_dpf / (μ(T_exh) · Q_vol(MAF, T_exh)) = R_0 + k_s·M_suie + k_a·M_cendre',
      spns: 'SPN 3251 • MAF SPN 132 • SPN 3242 • Couplage ENGINE_OIL',
      xai: 'Dissocie la suie réversible (régénération) des cendres irréversibles (nettoyage atelier).',
      thresholds: 'Préventive : Suie ≥ 75% ou Cendres ≥ 80% | Critique : Suie ≥ 95% (mode dégradé)',
    },
    {
      organ: 'TRANSMISSION_DRIVETRAIN (Chaîne Cinématique)',
      lawName: 'Glissement Transitoire & Dégradation Film 80W90',
      formula: 'E_slip = ∫ T_eng·S_slip·ω dt | ΔT_res = T_trans - T_nom(P_trans, T_amb)',
      spns: 'SPN 190/191 • SPN 513 • SPN 524 • SPN 177 • SPN 171',
      xai: 'Distingue l’usure mécanique d’embrayage de la perte de rendement huile boîte/pont.',
      thresholds: 'Préventive : S_slip > 4% ou ΔT_res ≥ +10°C | Critique : S_slip > 10% ou T_trans ≥ 125°C',
    },
  ];

  const zones = [
    { zone: '1. Littoral & Urbain', wilayas: 'Alger (16), Oran (31), Annaba (23)…', kappa: '1.00–1.10', priority: 'DPF_FILTER (×1.35) • TRANSMISSION' },
    { zone: '2. Tell, Kabylie & Aurès', wilayas: 'Tizi Ouzou (15), Sétif (19), Batna (05)…', kappa: '1.10–1.25', priority: 'BRAKE_PADS θ (×1.45) • COOLING' },
    { zone: '3. Hauts Plateaux & Steppe', wilayas: 'Djelfa (17), Tiaret (14), M’Sila (28)…', kappa: '1.35–1.55', priority: 'BATTERY R_25 (×1.35) • ENGINE_OIL' },
    { zone: '4. Grand Sud & Sahara', wilayas: 'Ouargla (30), Tamanrasset (11), Adrar (01)…', kappa: '1.65–1.85', priority: 'COOLING (×1.50) • ENGINE_OIL (×1.50)' },
  ];

  return (
    <div
      style={{
        background: 'var(--df-bg-surface-1)',
        border: '1px solid var(--df-border-subtle)',
        borderRadius: 'var(--df-radius-lg)',
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
      }}
    >
      <div>
        <h2 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--df-text-main)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <IconActivity size={18} className="text-sky-400" />
          Référentiel des 6 Lois Physiques Déterministes (Zéro Boîte Noire)
        </h2>
        <p style={{ fontSize: '12px', color: 'var(--df-text-secondary)', margin: '3px 0 0 0' }}>
          Équations à décomposition additive (XAI) opposables, signaux SAE J1939 + topographie Valhalla, calibrées sur les 58 Wilayas d&apos;Algérie.
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '14px',
        }}
      >
        {laws.map((l, idx) => (
          <div
            key={idx}
            style={{
              background: 'var(--df-bg-base)',
              border: '1px solid var(--df-border-subtle)',
              borderRadius: '10px',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ fontSize: '11px', color: 'var(--df-brand-primary)', fontWeight: 700, textTransform: 'uppercase' }}>
              {l.organ}
            </div>
            <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--df-text-main)' }}>
              {l.lawName}
            </div>
            <div
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: '11px',
                background: 'var(--df-bg-surface-1)',
                border: '1px solid var(--df-border-subtle)',
                padding: '6px 8px',
                borderRadius: '6px',
                color: 'var(--df-status-ok)',
              }}
            >
              {l.formula}
            </div>
            <div style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--df-accent-cyan, #0ea5e9)' }}>
              {l.spns}
            </div>
            <p style={{ fontSize: '11.5px', color: 'var(--df-text-secondary)', margin: '2px 0 0 0', lineHeight: 1.45 }}>
              <strong>XAI :</strong> {l.xai}
            </p>
            <div style={{ fontSize: '10.5px', color: 'var(--df-text-muted)', marginTop: '2px' }}>
              {l.thresholds}
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          background: 'var(--df-bg-base)',
          border: '1px solid var(--df-border-subtle)',
          borderRadius: '10px',
          padding: '12px 14px',
        }}
      >
        <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--df-text-main)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <IconMapPin size={14} /> Calibration Géoclimatique — 58 Wilayas (4 Zones)
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
          {zones.map((z) => (
            <div
              key={z.zone}
              style={{
                padding: '8px 10px',
                borderRadius: '8px',
                background: 'var(--df-bg-surface-1)',
                border: '1px solid var(--df-border-subtle)',
                fontSize: '11px',
              }}
            >
              <div style={{ fontWeight: 800, color: 'var(--df-text-main)' }}>{z.zone}</div>
              <div style={{ color: 'var(--df-text-muted)', marginTop: '2px' }}>{z.wilayas}</div>
              <div style={{ color: 'var(--df-status-ok)', fontWeight: 700, marginTop: '3px' }}>
                κ_silice = {z.kappa} • {z.priority}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
