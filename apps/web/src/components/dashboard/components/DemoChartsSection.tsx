'use client';

import React from 'react';
import { TrendChart, CostArbitrationBars } from '../../ui';
import { FLEET_SERIES } from '../../../lib/domain/fleet.constants';
import type { ExecutiveDashboardDemoData } from '../../../lib/simulation-sandbox/executive-dashboard.mock';

interface DemoChartsSectionProps {
  demoData: ExecutiveDashboardDemoData;
}

export function DemoChartsSection({ demoData }: DemoChartsSectionProps) {
  return (
    <section className="mb-8 grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Graphique temporel unifié */}
      <TrendChart
        title="Tendance Télématique & Santé Flotte (30 Jours)"
        subtitle="Indice composite VHI vs Consommation moyenne aux 100 km"
        data={demoData.trendData}
        series={FLEET_SERIES}
        height={270}
      />

      {/* Actuariat Financier SAD -> ADS DZD */}
      <CostArbitrationBars items={demoData.arbitrations} />
    </section>
  );
}

