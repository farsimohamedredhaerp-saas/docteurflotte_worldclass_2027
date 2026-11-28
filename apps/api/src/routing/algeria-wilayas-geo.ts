export interface AlgeriaGeoPlace {
  wilayaCode: number;
  nameFr: string;
  nameAr: string;
  placeType: 'wilaya' | 'commune' | 'hub' | 'naftal_station' | 'poi';
  lat: number;
  lon: number;
}

/**
 * Référentiel souverain des 58 Wilayas d'Algérie et grands pôles logistiques/énergétiques.
 * Coordonnées géographiques exactes (chefs-lieux et bassins industriels).
 */
export const ALGERIA_GEO_PLACES_SEED: AlgeriaGeoPlace[] = [
  { wilayaCode: 1, nameFr: 'Adrar', nameAr: 'أدرار', placeType: 'wilaya', lat: 27.8742, lon: -0.2939 },
  { wilayaCode: 2, nameFr: 'Chlef', nameAr: 'الشلف', placeType: 'wilaya', lat: 36.1653, lon: 1.3345 },
  { wilayaCode: 3, nameFr: 'Laghouat', nameAr: 'الأغواط', placeType: 'wilaya', lat: 33.8000, lon: 2.8651 },
  { wilayaCode: 4, nameFr: 'Oum El Bouaghi', nameAr: 'أم البواقي', placeType: 'wilaya', lat: 35.8754, lon: 7.1135 },
  { wilayaCode: 5, nameFr: 'Batna', nameAr: 'باتنة', placeType: 'wilaya', lat: 35.5559, lon: 6.1741 },
  { wilayaCode: 6, nameFr: 'Béjaïa', nameAr: 'بجاية', placeType: 'wilaya', lat: 36.7509, lon: 5.0567 },
  { wilayaCode: 7, nameFr: 'Biskra', nameAr: 'بسكرة', placeType: 'wilaya', lat: 34.8481, lon: 5.7280 },
  { wilayaCode: 8, nameFr: 'Béchar', nameAr: 'بشار', placeType: 'wilaya', lat: 31.6167, lon: -2.2167 },
  { wilayaCode: 9, nameFr: 'Blida', nameAr: 'البليدة', placeType: 'wilaya', lat: 36.4702, lon: 2.8288 },
  { wilayaCode: 10, nameFr: 'Bouira', nameAr: 'البويرة', placeType: 'wilaya', lat: 36.3749, lon: 3.9019 },
  { wilayaCode: 11, nameFr: 'Tamanrasset', nameAr: 'تمنراست', placeType: 'wilaya', lat: 22.7850, lon: 5.5228 },
  { wilayaCode: 12, nameFr: 'Tébessa', nameAr: 'تبسة', placeType: 'wilaya', lat: 35.4042, lon: 8.1242 },
  { wilayaCode: 13, nameFr: 'Tlemcen', nameAr: 'تلمسان', placeType: 'wilaya', lat: 34.8783, lon: -1.3150 },
  { wilayaCode: 14, nameFr: 'Tiaret', nameAr: 'تيارت', placeType: 'wilaya', lat: 35.3710, lon: 1.3170 },
  { wilayaCode: 15, nameFr: 'Tizi Ouzou', nameAr: 'تيزي وزو', placeType: 'wilaya', lat: 36.7118, lon: 4.0459 },
  { wilayaCode: 16, nameFr: 'Alger', nameAr: 'الجزائر', placeType: 'wilaya', lat: 36.7538, lon: 3.0588 },
  { wilayaCode: 17, nameFr: 'Djelfa', nameAr: 'الجلفة', placeType: 'wilaya', lat: 34.6728, lon: 3.2514 },
  { wilayaCode: 18, nameFr: 'Jijel', nameAr: 'جيجل', placeType: 'wilaya', lat: 36.8205, lon: 5.7667 },
  { wilayaCode: 19, nameFr: 'Sétif', nameAr: 'سطيف', placeType: 'wilaya', lat: 36.1911, lon: 5.4137 },
  { wilayaCode: 20, nameFr: 'Saïda', nameAr: 'سعيدة', placeType: 'wilaya', lat: 34.8303, lon: 0.1517 },
  { wilayaCode: 21, nameFr: 'Skikda', nameAr: 'سكيكدة', placeType: 'wilaya', lat: 36.8762, lon: 6.9092 },
  { wilayaCode: 22, nameFr: 'Sidi Bel Abbès', nameAr: 'سيدي بلعباس', placeType: 'wilaya', lat: 35.1899, lon: -0.6308 },
  { wilayaCode: 23, nameFr: 'Annaba', nameAr: 'عنابة', placeType: 'wilaya', lat: 36.9000, lon: 7.7667 },
  { wilayaCode: 24, nameFr: 'Guelma', nameAr: 'قالمة', placeType: 'wilaya', lat: 36.4621, lon: 7.4261 },
  { wilayaCode: 25, nameFr: 'Constantine', nameAr: 'قسنطينة', placeType: 'wilaya', lat: 36.3650, lon: 6.6147 },
  { wilayaCode: 26, nameFr: 'Médéa', nameAr: 'المدية', placeType: 'wilaya', lat: 36.2642, lon: 2.7525 },
  { wilayaCode: 27, nameFr: 'Mostaganem', nameAr: 'مستغانم', placeType: 'wilaya', lat: 35.9312, lon: 0.0892 },
  { wilayaCode: 28, nameFr: "M'Sila", nameAr: 'المسيلة', placeType: 'wilaya', lat: 35.7058, lon: 4.5419 },
  { wilayaCode: 29, nameFr: 'Mascara', nameAr: 'معسكر', placeType: 'wilaya', lat: 35.3966, lon: 0.1403 },
  { wilayaCode: 30, nameFr: 'Ouargla', nameAr: 'ورقلة', placeType: 'wilaya', lat: 31.9493, lon: 5.3250 },
  { wilayaCode: 31, nameFr: 'Oran', nameAr: 'وهران', placeType: 'wilaya', lat: 35.6971, lon: -0.6308 },
  { wilayaCode: 32, nameFr: 'El Bayadh', nameAr: 'البيض', placeType: 'wilaya', lat: 33.6832, lon: 1.0193 },
  { wilayaCode: 33, nameFr: 'Illizi', nameAr: 'إيليزي', placeType: 'wilaya', lat: 26.4833, lon: 8.4667 },
  { wilayaCode: 34, nameFr: 'Bordj Bou Arréridj', nameAr: 'برج بوعريريج', placeType: 'wilaya', lat: 36.0732, lon: 4.7611 },
  { wilayaCode: 35, nameFr: 'Boumerdès', nameAr: 'بومرداس', placeType: 'wilaya', lat: 36.7664, lon: 3.4772 },
  { wilayaCode: 36, nameFr: 'El Tarf', nameAr: 'الطارف', placeType: 'wilaya', lat: 36.7672, lon: 8.3138 },
  { wilayaCode: 37, nameFr: 'Tindouf', nameAr: 'تندوف', placeType: 'wilaya', lat: 27.6711, lon: -8.1474 },
  { wilayaCode: 38, nameFr: 'Tissemsilt', nameAr: 'تيسمسيلت', placeType: 'wilaya', lat: 35.6072, lon: 1.8108 },
  { wilayaCode: 39, nameFr: 'El Oued', nameAr: 'الوادي', placeType: 'wilaya', lat: 33.3561, lon: 6.8632 },
  { wilayaCode: 40, nameFr: 'Khenchela', nameAr: 'خنشلة', placeType: 'wilaya', lat: 35.4358, lon: 7.1433 },
  { wilayaCode: 41, nameFr: 'Souk Ahras', nameAr: 'سوق أهراس', placeType: 'wilaya', lat: 36.2864, lon: 7.9511 },
  { wilayaCode: 42, nameFr: 'Tipaza', nameAr: 'تيبازة', placeType: 'wilaya', lat: 36.5897, lon: 2.4475 },
  { wilayaCode: 43, nameFr: 'Mila', nameAr: 'ميلة', placeType: 'wilaya', lat: 36.4503, lon: 6.2644 },
  { wilayaCode: 44, nameFr: 'Aïn Defla', nameAr: 'عين الدفلى', placeType: 'wilaya', lat: 36.2640, lon: 1.9679 },
  { wilayaCode: 45, nameFr: 'Naâma', nameAr: 'النعامة', placeType: 'wilaya', lat: 33.2667, lon: -0.3167 },
  { wilayaCode: 46, nameFr: 'Aïn Témouchent', nameAr: 'عين تموشنت', placeType: 'wilaya', lat: 35.2975, lon: -1.1404 },
  { wilayaCode: 47, nameFr: 'Ghardaïa', nameAr: 'غرداية', placeType: 'wilaya', lat: 32.4909, lon: 3.6736 },
  { wilayaCode: 48, nameFr: 'Relizane', nameAr: 'غليزان', placeType: 'wilaya', lat: 35.7373, lon: 0.5560 },
  { wilayaCode: 49, nameFr: 'Timimoun', nameAr: 'تيميمون', placeType: 'wilaya', lat: 29.2639, lon: 0.2310 },
  { wilayaCode: 50, nameFr: 'Bordj Badji Mokhtar', nameAr: 'برج باجي مختار', placeType: 'wilaya', lat: 21.3275, lon: 0.9461 },
  { wilayaCode: 51, nameFr: 'Ouled Djellal', nameAr: 'أولاد جلال', placeType: 'wilaya', lat: 34.4333, lon: 5.0667 },
  { wilayaCode: 52, nameFr: 'Béni Abbès', nameAr: 'بني عباس', placeType: 'wilaya', lat: 30.1333, lon: -2.1667 },
  { wilayaCode: 53, nameFr: 'In Salah', nameAr: 'عين صالح', placeType: 'wilaya', lat: 27.1935, lon: 2.4607 },
  { wilayaCode: 54, nameFr: 'In Guezzam', nameAr: 'عين قزام', placeType: 'wilaya', lat: 19.5667, lon: 5.7667 },
  { wilayaCode: 55, nameFr: 'Touggourt', nameAr: 'تقرت', placeType: 'wilaya', lat: 33.1053, lon: 6.0580 },
  { wilayaCode: 56, nameFr: 'Djanet', nameAr: 'جانت', placeType: 'wilaya', lat: 24.5542, lon: 9.4844 },
  { wilayaCode: 57, nameFr: "El M'Ghair", nameAr: 'المغير', placeType: 'wilaya', lat: 33.9500, lon: 5.9242 },
  { wilayaCode: 58, nameFr: 'El Meniaa', nameAr: 'المنيعة', placeType: 'wilaya', lat: 30.5792, lon: 2.8792 },
  { wilayaCode: 30, nameFr: 'Hassi Messaoud (Pôle Pétrolier)', nameAr: 'حاسي مسعود', placeType: 'hub', lat: 31.6800, lon: 6.0700 },
  { wilayaCode: 31, nameFr: 'Arzew (Pôle GNL & Raffinerie)', nameAr: 'أرزيو', placeType: 'hub', lat: 35.8500, lon: -0.2800 },
  { wilayaCode: 37, nameFr: 'Gara Djebilet (Pôle Minier)', nameAr: 'غار جبيلات', placeType: 'hub', lat: 26.8800, lon: -7.1500 },
  { wilayaCode: 3, nameFr: "Hassi R'Mel (Pôle Gazier)", nameAr: 'حاسي الرمل', placeType: 'hub', lat: 32.9300, lon: 3.2700 },
  { wilayaCode: 16, nameFr: 'Zone Industrielle Rouïba', nameAr: 'المنطقة الصناعية الرويبة', placeType: 'hub', lat: 36.7386, lon: 3.2808 },
  { wilayaCode: 18, nameFr: 'Port de Djen Djen', nameAr: 'ميناء جن جن', placeType: 'hub', lat: 36.8147, lon: 5.8878 },
];

export const WILAYA_CENTER_BY_CODE: Record<number, AlgeriaGeoPlace> = Object.fromEntries(
  ALGERIA_GEO_PLACES_SEED.filter((p) => p.placeType === 'wilaya').map((p) => [p.wilayaCode, p]),
);

