-- ==============================================================================
-- Migration 31 : Référentiel Cartographique & Géocodage Souverain Algérie (58 Wilayas)
-- Table de référence géographique publique (sans données tenant ni PII — Loi 18-07)
-- Alimentée par les 58 Wilayas + pôles logistiques / extensible via OSM (.osm.pbf)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS algeria_geo_places (
  id BIGSERIAL PRIMARY KEY,
  osm_id BIGINT UNIQUE,
  place_type VARCHAR(32) NOT NULL CHECK (place_type IN ('wilaya', 'commune', 'hub', 'naftal_station', 'poi')),
  wilaya_code INTEGER NOT NULL CHECK (wilaya_code BETWEEN 1 AND 58),
  name_fr VARCHAR(160) NOT NULL,
  name_ar VARCHAR(160) NOT NULL,
  name_ber VARCHAR(160),
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN 18.5 AND 37.6),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -9.0 AND 12.5),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_algeria_geo_places_wilaya ON algeria_geo_places(wilaya_code);
CREATE INDEX IF NOT EXISTS idx_algeria_geo_places_name_fr ON algeria_geo_places(LOWER(name_fr));
CREATE INDEX IF NOT EXISTS idx_algeria_geo_places_name_ar ON algeria_geo_places(name_ar);
CREATE INDEX IF NOT EXISTS idx_algeria_geo_places_coords ON algeria_geo_places(latitude, longitude);

INSERT INTO algeria_geo_places (osm_id, place_type, wilaya_code, name_fr, name_ar, latitude, longitude, metadata) VALUES
  (1001, 'wilaya', 1, 'Adrar', 'أدرار', 27.8742, -0.2939, '{"zone":"SAHARA"}'),
  (1002, 'wilaya', 2, 'Chlef', 'الشلف', 36.1653, 1.3345, '{"zone":"TELL"}'),
  (1003, 'wilaya', 3, 'Laghouat', 'الأغواط', 33.8000, 2.8651, '{"zone":"STEPPES"}'),
  (1004, 'wilaya', 4, 'Oum El Bouaghi', 'أم البواقي', 35.8754, 7.1135, '{"zone":"STEPPES"}'),
  (1005, 'wilaya', 5, 'Batna', 'باتنة', 35.5559, 6.1741, '{"zone":"STEPPES"}'),
  (1006, 'wilaya', 6, 'Béjaïa', 'بجاية', 36.7509, 5.0567, '{"zone":"TELL"}'),
  (1007, 'wilaya', 7, 'Biskra', 'بسكرة', 34.8481, 5.7280, '{"zone":"SAHARA"}'),
  (1008, 'wilaya', 8, 'Béchar', 'بشار', 31.6167, -2.2167, '{"zone":"SAHARA"}'),
  (1009, 'wilaya', 9, 'Blida', 'البليدة', 36.4702, 2.8288, '{"zone":"TELL"}'),
  (1010, 'wilaya', 10, 'Bouira', 'البويرة', 36.3749, 3.9019, '{"zone":"STEPPES"}'),
  (1011, 'wilaya', 11, 'Tamanrasset', 'تمنراست', 22.7850, 5.5228, '{"zone":"SAHARA"}'),
  (1012, 'wilaya', 12, 'Tébessa', 'تبسة', 35.4042, 8.1242, '{"zone":"STEPPES"}'),
  (1013, 'wilaya', 13, 'Tlemcen', 'تلمسان', 34.8783, -1.3150, '{"zone":"TELL"}'),
  (1014, 'wilaya', 14, 'Tiaret', 'تيارت', 35.3710, 1.3170, '{"zone":"STEPPES"}'),
  (1015, 'wilaya', 15, 'Tizi Ouzou', 'تيزي وزو', 36.7118, 4.0459, '{"zone":"TELL"}'),
  (1016, 'wilaya', 16, 'Alger', 'الجزائر', 36.7538, 3.0588, '{"zone":"TELL"}'),
  (1017, 'wilaya', 17, 'Djelfa', 'الجلفة', 34.6728, 3.2514, '{"zone":"STEPPES"}'),
  (1018, 'wilaya', 18, 'Jijel', 'جيجل', 36.8205, 5.7667, '{"zone":"TELL"}'),
  (1019, 'wilaya', 19, 'Sétif', 'سطيف', 36.1911, 5.4137, '{"zone":"STEPPES"}'),
  (1020, 'wilaya', 20, 'Saïda', 'سعيدة', 34.8303, 0.1517, '{"zone":"STEPPES"}'),
  (1021, 'wilaya', 21, 'Skikda', 'سكيكدة', 36.8762, 6.9092, '{"zone":"TELL"}'),
  (1022, 'wilaya', 22, 'Sidi Bel Abbès', 'سيدي بلعباس', 35.1899, -0.6308, '{"zone":"TELL"}'),
  (1023, 'wilaya', 23, 'Annaba', 'عنابة', 36.9000, 7.7667, '{"zone":"TELL"}'),
  (1024, 'wilaya', 24, 'Guelma', 'قالمة', 36.4621, 7.4261, '{"zone":"TELL"}'),
  (1025, 'wilaya', 25, 'Constantine', 'قسنطينة', 36.3650, 6.6147, '{"zone":"TELL"}'),
  (1026, 'wilaya', 26, 'Médéa', 'المدية', 36.2642, 2.7525, '{"zone":"STEPPES"}'),
  (1027, 'wilaya', 27, 'Mostaganem', 'مستغانم', 35.9312, 0.0892, '{"zone":"TELL"}'),
  (1028, 'wilaya', 28, 'M''Sila', 'المسيلة', 35.7058, 4.5419, '{"zone":"STEPPES"}'),
  (1029, 'wilaya', 29, 'Mascara', 'معسكر', 35.3966, 0.1403, '{"zone":"TELL"}'),
  (1030, 'wilaya', 30, 'Ouargla', 'ورقلة', 31.9493, 5.3250, '{"zone":"SAHARA"}'),
  (1031, 'wilaya', 31, 'Oran', 'وهران', 35.6971, -0.6308, '{"zone":"TELL"}'),
  (1032, 'wilaya', 32, 'El Bayadh', 'البيض', 33.6832, 1.0193, '{"zone":"STEPPES"}'),
  (1033, 'wilaya', 33, 'Illizi', 'إيليزي', 26.4833, 8.4667, '{"zone":"SAHARA"}'),
  (1034, 'wilaya', 34, 'Bordj Bou Arréridj', 'برج بوعريريج', 36.0732, 4.7611, '{"zone":"STEPPES"}'),
  (1035, 'wilaya', 35, 'Boumerdès', 'بومرداس', 36.7664, 3.4772, '{"zone":"TELL"}'),
  (1036, 'wilaya', 36, 'El Tarf', 'الطارف', 36.7672, 8.3138, '{"zone":"TELL"}'),
  (1037, 'wilaya', 37, 'Tindouf', 'تندوف', 27.6711, -8.1474, '{"zone":"SAHARA"}'),
  (1038, 'wilaya', 38, 'Tissemsilt', 'تيسمسيلت', 35.6072, 1.8108, '{"zone":"STEPPES"}'),
  (1039, 'wilaya', 39, 'El Oued', 'الوادي', 33.3561, 6.8632, '{"zone":"SAHARA"}'),
  (1040, 'wilaya', 40, 'Khenchela', 'خنشلة', 35.4358, 7.1433, '{"zone":"STEPPES"}'),
  (1041, 'wilaya', 41, 'Souk Ahras', 'سوق أهراس', 36.2864, 7.9511, '{"zone":"STEPPES"}'),
  (1042, 'wilaya', 42, 'Tipaza', 'تيبازة', 36.5897, 2.4475, '{"zone":"TELL"}'),
  (1043, 'wilaya', 43, 'Mila', 'ميلة', 36.4503, 6.2644, '{"zone":"TELL"}'),
  (1044, 'wilaya', 44, 'Aïn Defla', 'عين الدفلى', 36.2640, 1.9679, '{"zone":"TELL"}'),
  (1045, 'wilaya', 45, 'Naâma', 'النعامة', 33.2667, -0.3167, '{"zone":"STEPPES"}'),
  (1046, 'wilaya', 46, 'Aïn Témouchent', 'عين تموشنت', 35.2975, -1.1404, '{"zone":"TELL"}'),
  (1047, 'wilaya', 47, 'Ghardaïa', 'غرداية', 32.4909, 3.6736, '{"zone":"SAHARA"}'),
  (1048, 'wilaya', 48, 'Relizane', 'غليزان', 35.7373, 0.5560, '{"zone":"TELL"}'),
  (1049, 'wilaya', 49, 'Timimoun', 'تيميمون', 29.2639, 0.2310, '{"zone":"SAHARA"}'),
  (1050, 'wilaya', 50, 'Bordj Badji Mokhtar', 'برج باجي مختار', 21.3275, 0.9461, '{"zone":"SAHARA"}'),
  (1051, 'wilaya', 51, 'Ouled Djellal', 'أولاد جلال', 34.4333, 5.0667, '{"zone":"SAHARA"}'),
  (1052, 'wilaya', 52, 'Béni Abbès', 'بني عباس', 30.1333, -2.1667, '{"zone":"SAHARA"}'),
  (1053, 'wilaya', 53, 'In Salah', 'عين صالح', 27.1935, 2.4607, '{"zone":"SAHARA"}'),
  (1054, 'wilaya', 54, 'In Guezzam', 'عين قزام', 19.5667, 5.7667, '{"zone":"SAHARA"}'),
  (1055, 'wilaya', 55, 'Touggourt', 'تقرت', 33.1053, 6.0580, '{"zone":"SAHARA"}'),
  (1056, 'wilaya', 56, 'Djanet', 'جانت', 24.5542, 9.4844, '{"zone":"SAHARA"}'),
  (1057, 'wilaya', 57, 'El M''Ghair', 'المغير', 33.9500, 5.9242, '{"zone":"SAHARA"}'),
  (1058, 'wilaya', 58, 'El Meniaa', 'المنيعة', 30.5792, 2.8792, '{"zone":"SAHARA"}'),
  (2001, 'hub', 30, 'Hassi Messaoud (Pôle Pétrolier)', 'حاسي مسعود', 31.6800, 6.0700, '{"sector":"HYDROCARBONS"}'),
  (2002, 'hub', 31, 'Arzew (Pôle GNL & Raffinerie)', 'أرزيو', 35.8500, -0.2800, '{"sector":"HYDROCARBONS"}'),
  (2003, 'hub', 37, 'Gara Djebilet (Pôle Minier)', 'غار جبيلات', 26.8800, -7.1500, '{"sector":"MINING"}'),
  (2004, 'hub', 3, 'Hassi R''Mel (Pôle Gazier)', 'حاسي الرمل', 32.9300, 3.2700, '{"sector":"HYDROCARBONS"}'),
  (2005, 'hub', 16, 'Zone Industrielle Rouïba', 'المنطقة الصناعية الرويبة', 36.7386, 3.2808, '{"sector":"LOGISTICS"}'),
  (2006, 'hub', 18, 'Port de Djen Djen', 'ميناء جن جن', 36.8147, 5.8878, '{"sector":"PORT"}')
ON CONFLICT (osm_id) DO NOTHING;

