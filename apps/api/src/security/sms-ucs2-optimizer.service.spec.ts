import { SmsUcs2OptimizerService } from './sms-ucs2-optimizer.service';

describe('SmsUcs2OptimizerService', () => {
  let service: SmsUcs2OptimizerService;

  beforeEach(() => {
    service = new SmsUcs2OptimizerService();
  });

  it('détecte correctement l encodage GSM-7 pour les SMS latins standard', () => {
    const text = 'DocteurFlotte: Alerte temperature liquide Kerax 16-118-09. Arret immediat requis.';
    const analysis = service.analyzeSms(text);

    expect(analysis.encoding).toBe('GSM-7');
    expect(analysis.isSingleSegment).toBe(true);
    expect(analysis.segmentCount).toBe(1);
    expect(analysis.characterCount).toBe(81);
    expect(analysis.estimatedCostMultiplier).toBe(1);
  });

  it('détecte le basculement obligatoire en UCS-2 dès l apparition de caractères arabes', () => {
    const arabicText = 'تنبيه: حرارة الزيت مرتفعة بالشاحنة 16-118-09.';
    const analysis = service.analyzeSms(arabicText);

    expect(analysis.encoding).toBe('UCS-2');
    expect(analysis.isSingleSegment).toBe(true);
    expect(analysis.segmentCount).toBe(1);
    expect(analysis.characterCount).toBeLessThanOrEqual(70);
  });

  it('calcule correctement la segmentation multiple pour un texte arabe dépassant 70 caractères', () => {
    // 75 caractères en arabe
    const longArabicText = 'تنبيه عاجل من دكتور فلوت: تم رصد انخفاض غير عادي في مستوى خزان الوقود بالشاحنة 16-118-09 في ورقلة';
    const analysis = service.analyzeSms(longArabicText);

    expect(analysis.encoding).toBe('UCS-2');
    expect(analysis.isSingleSegment).toBe(false);
    expect(analysis.segmentCount).toBe(2); // Dépasse 70 caractères, donc 2 segments facturés
    expect(analysis.estimatedCostMultiplier).toBe(2);
  });

  it('garantit un message d alerte critique arabe en 1 seul segment (<= 70 caractères)', () => {
    const alert = service.formatConciseArabicAlert(
      '00412-116-17',
      'حرارة المحرك حرجة',
      'التوقف الفوري مطلوب',
    );

    expect(alert.length).toBeLessThanOrEqual(70);
    const analysis = service.analyzeSms(alert);
    expect(analysis.encoding).toBe('UCS-2');
    expect(analysis.segmentCount).toBe(1); // 1 seul segment garanti, 0 da gaspillé
  });
});

