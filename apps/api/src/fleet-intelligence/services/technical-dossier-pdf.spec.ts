import { TechnicalDossierPdfService, TechnicalDossierInput } from './technical-dossier-pdf.service';

describe('TechnicalDossierPdfService', () => {
  let service: TechnicalDossierPdfService;

  beforeEach(() => {
    service = new TechnicalDossierPdfService();
  });

  it('doit générer un Dossier d Expertise Technique certifié avec empreinte SHA-256 et chiffrage DZD opposable', () => {
    const input: TechnicalDossierInput = {
      tenantName: 'Entreprise Nationale de Transport Logistique (ENTL)',
      vehicleId: 'uuid-veh-01',
      vehiclePlate: '16-118-09',
      vehicleBrandModel: 'Renault Trucks Kerax 440 DXi',
      driverPseudonym: 'CHAUFFEUR-AH-B48F',
      incidentTimestamp: '2026-11-03T23:15:00Z',
      wilayaCode: 30, // Ouargla
      locationDetails: 'Aire de stationnement RN3 - Hassi Messaoud',
      roadGradePercent: 0.5,
      rawVolumeDropLiters: 120.0,
      apparentSlopeDropLiters: 2.0,
      netSiphonedVolumeLiters: 118.0,
      fuelType: 'GASOIL',
      officialUnitPriceDzd: 29.01,
      historicalLevels: [380, 360, 310, 262],
      telemetryTier: 'MODE_2_CAN_J1939',
    };

    const dossier = service.generateTechnicalDossier(input);

    expect(dossier.title).toBe("Dossier d'Expertise Technique & Traçabilité Carburant");
    expect(dossier.dossierReference).toContain('DET-CARB-1611809');
    expect(dossier.integritySha256).toHaveLength(64); // SHA-256 valide
    expect(dossier.financialPrejudiceDzd).toBe(3423.18); // 118 * 29.01
    expect(dossier.isOpposable).toBe(true);
    expect(dossier.htmlContent).toContain('Dossier d\'Expertise Technique');
    expect(dossier.htmlContent).toContain(dossier.integritySha256);
    expect(dossier.htmlContent).toContain('3423.18 DZD');
    expect(dossier.summaryText).toContain('SHA-256');
  });

  it('doit générer un Dossier d Expertise Technique en Arabe officiel avec RTL, police Cairo et isolation bdi', () => {
    const input: TechnicalDossierInput = {
      locale: 'ar',
      tenantName: 'المؤسسة الوطنية لنقل البضائع واللوجستيك (ENTL)',
      vehicleId: 'uuid-veh-01',
      vehiclePlate: '16-118-09',
      vehicleBrandModel: 'Renault Trucks Kerax 440 DXi',
      driverPseudonym: 'CHAUFFEUR-AH-B48F',
      incidentTimestamp: '2026-11-03T23:15:00Z',
      wilayaCode: 30, // Ouargla (ورقلة)
      locationDetails: 'محطة الشاحنات حاسي مسعود - الطريق الوطني رقم 3',
      roadGradePercent: 1.2,
      rawVolumeDropLiters: 150.0,
      apparentSlopeDropLiters: 4.5,
      netSiphonedVolumeLiters: 145.5,
      fuelType: 'GASOIL',
      officialUnitPriceDzd: 31.0,
      historicalLevels: [420, 390, 310, 270],
      telemetryTier: 'MODE_2_CAN_J1939',
    };

    const dossier = service.generateTechnicalDossier(input);

    expect(dossier.title).toBe('ملف الخبرة التقنية وتتبع الوقود');
    expect(dossier.htmlContent).toContain('lang="ar" dir="rtl"');
    expect(dossier.htmlContent).toContain('Cairo');
    expect(dossier.htmlContent).toContain('ورقلة');
    expect(dossier.htmlContent).toContain('<bdi dir="ltr" class="df-isolated">16-118-09</bdi>');
    expect(dossier.htmlContent).toContain('4510.50 دج');
    expect(dossier.htmlContent).toContain(dossier.integritySha256);
    expect(dossier.summaryText).toContain('ملف الخبرة التقنية');
    expect(dossier.summaryText).toContain('الخسارة الصافية المؤكدة');
    expect(dossier.isOpposable).toBe(true);
  });

  it('doit générer un Dossier d Expertise Technique en Anglais pour les audits internationaux', () => {
    const input: TechnicalDossierInput = {
      locale: 'en',
      tenantName: 'National Logistics Transport Corp',
      vehicleId: 'uuid-veh-02',
      vehiclePlate: '00412-116-17',
      vehicleBrandModel: 'Mercedes-Benz Actros 3344',
      driverPseudonym: 'CHAUFFEUR-KB-92C1',
      incidentTimestamp: '2026-11-04T10:00:00Z',
      wilayaCode: 47, // Ghardaïa
      locationDetails: 'RN1 Highway Corridor - Berriane',
      roadGradePercent: -0.8,
      rawVolumeDropLiters: 85.0,
      apparentSlopeDropLiters: 3.0,
      netSiphonedVolumeLiters: 82.0,
      fuelType: 'GASOIL',
      officialUnitPriceDzd: 31.0,
      historicalLevels: [500, 480, 415],
      telemetryTier: 'MODE_2_CAN_J1939',
    };

    const dossier = service.generateTechnicalDossier(input);

    expect(dossier.title).toBe('Technical Expertise Dossier & Fuel Traceability');
    expect(dossier.htmlContent).toContain('lang="en" dir="ltr"');
    expect(dossier.htmlContent).toContain('DETERMINISTIC PHYSICAL & TOPOGRAPHIC AUDIT');
    expect(dossier.htmlContent).toContain('2542.00 DZD');
    expect(dossier.summaryText).toContain('TECHNICAL EXPERTISE DOSSIER');
    expect(dossier.isOpposable).toBe(true);
  });
});
