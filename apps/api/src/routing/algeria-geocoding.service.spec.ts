import { BadRequestException } from '@nestjs/common';
import { AlgeriaGeocodingService } from './algeria-geocoding.service';

describe('AlgeriaGeocodingService (58 Wilayas Souverain)', () => {
  let service: AlgeriaGeocodingService;

  beforeEach(() => {
    service = new AlgeriaGeocodingService();
  });

  it('retrouve une wilaya par son code, son nom français sans accent ou son nom arabe', async () => {
    const byCode = await service.search('16');
    expect(byCode[0]?.nameFr).toBe('Alger');
    expect(byCode[0]?.wilayaCode).toBe(16);

    const byFrenchNoAccent = await service.search('setif');
    expect(byFrenchNoAccent.some((m) => m.wilayaCode === 19 && m.nameFr === 'Sétif')).toBe(true);

    const byArabic = await service.search('وهران');
    expect(byArabic.some((m) => m.wilayaCode === 31 && m.nameFr === 'Oran')).toBe(true);

    const hub = await service.search('Hassi Messaoud');
    expect(hub[0]?.wilayaCode).toBe(30);
    expect(hub[0]?.placeType).toBe('hub');
  });

  it('effectue un géocodage inverse hors-ligne précis dans les bornes algériennes', async () => {
    const match = await service.reverse(36.475, 2.83); // Proche Blida (09)
    expect(match.wilayaCode).toBe(9);
    expect(match.nameFr).toBe('Blida');
    expect(match.distanceKm).toBeLessThan(2);
    expect(match.source).toBe('SOVEREIGN_INDEX');
  });

  it('rejette les coordonnées hors du territoire algérien', async () => {
    await expect(service.reverse(48.8566, 2.3522)).rejects.toThrow(BadRequestException);
  });
});

