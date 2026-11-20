import { Injectable } from '@nestjs/common';

export interface SmsEncodingAnalysis {
  encoding: 'GSM-7' | 'UCS-2';
  characterCount: number;
  segmentCount: number;
  maxCharsPerSegment: number;
  charsRemainingInCurrentSegment: number;
  isSingleSegment: boolean;
  estimatedCostMultiplier: number;
}

// Jeu de caractères GSM-7 standard
const GSM7_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\x1bÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM7_EXTENDED = '|^€{}[]~\\';

@Injectable()
export class SmsUcs2OptimizerService {
  /**
   * Vérifie si un texte contient des caractères hors alphabet GSM-7 (ex: Arabe, emojis, etc.)
   */
  isGsm7Only(text: string): boolean {
    for (const char of text) {
      if (!GSM7_BASIC.includes(char) && !GSM7_EXTENDED.includes(char)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Analyse l'encodage et le découpage en segments SMS
   */
  analyzeSms(text: string): SmsEncodingAnalysis {
    const isGsm = this.isGsm7Only(text);
    const encoding = isGsm ? 'GSM-7' : 'UCS-2';
    const characterCount = text.length;

    let segmentCount = 1;
    let maxCharsPerSegment = isGsm ? 160 : 70;

    if (isGsm) {
      if (characterCount <= 160) {
        segmentCount = 1;
      } else {
        segmentCount = Math.ceil(characterCount / 153);
        maxCharsPerSegment = 153;
      }
    } else {
      if (characterCount <= 70) {
        segmentCount = 1;
      } else {
        segmentCount = Math.ceil(characterCount / 67);
        maxCharsPerSegment = 67;
      }
    }

    const currentSegmentLimit = segmentCount === 1
      ? (isGsm ? 160 : 70)
      : segmentCount * (isGsm ? 153 : 67);

    const charsRemainingInCurrentSegment = currentSegmentLimit - characterCount;

    return {
      encoding,
      characterCount,
      segmentCount,
      maxCharsPerSegment,
      charsRemainingInCurrentSegment,
      isSingleSegment: segmentCount === 1,
      estimatedCostMultiplier: segmentCount,
    };
  }

  /**
   * Génère un message d'alerte critique en Arabe ultra-concis garanti 1 seul segment (<= 70 caractères)
   * pour éviter la surfacturation SMS aux flottes algériennes.
   */
  formatConciseArabicAlert(plate: string, fault: string, action: string): string {
    // Ex: "إنذار: عطل محرك بالشاحنة 16-118-09. التوقف الفوري مطلوب."
    const cleanPlate = plate.replace(/\s+/g, '');
    const candidate = `إنذار: ${fault} بالشاحنة ${cleanPlate}. ${action}`;

    if (candidate.length <= 70) {
      return candidate;
    }

    // Version compressée de secours
    const compressed = `إنذار ${cleanPlate}: ${fault}. ${action}`;
    if (compressed.length <= 70) {
      return compressed;
    }

    // Tronquage strict à 70 caractères
    return compressed.substring(0, 70);
  }
}

