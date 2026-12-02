-- ============================================================================
-- Seed Data Awal Tabel `pengepul` dari Data QGIS (public/data/pengepul.geojson)
-- Jalankan file ini di SQL Editor Supabase SETELAH menjalankan schema.sql
-- ============================================================================

TRUNCATE TABLE public.pengepul RESTART IDENTITY;

INSERT INTO public.pengepul (nama, jenis, kecamatan, alamat, kapasitas_ton_bln, harga_per_kg, kontak, lat, lng)
VALUES
  ('PT.Surya Kecana Kakao Makmur', 'Pengepul Besar', 'Teluk Pandan', '-', 25.00, 51000, '-', -5.497073, 105.249346),
  ('Agen Kakao Ohim', 'Pengepul Besar', 'Kedondong', '-', 25.00, 51000, '-', -5.525495, 105.026086),
  ('Agen Kakao Usup', 'Pengepul Besar', 'Kedondong', '-', 25.00, 51000, '-', -5.524883, 105.026763),
  ('GUDANG KAKAO/COKLAT PAK.USIN', 'Pengepul Besar', 'Way Ratai', '-', 25.00, 51000, '-', -5.614642, 105.072638),
  ('Wandi kakao', 'Pengepul Besar', 'Way Ratai', '-', 25.00, 51000, '-', -5.559022, 105.071687),
  ('Jual beli kakao/coklat', 'Pengepul Besar', 'Kedondong', '-', 25.00, 51000, '-', -5.520809, 105.006322),
  ('Gudang coklat yani', 'Pengepul Besar', 'Way Khilau', '-', 25.00, 51000, '-', -5.496936, 104.959600),
  ('Gudang coklat iwan', 'Pengepul Besar', 'Kedondong', '-', 25.00, 51000, '-', -5.495327, 105.014314),
  ('Pembibitan kakao pak surono', 'Pengepul Besar', 'Way Ratai', '-', 25.00, 51000, '-', -5.561778, 105.055295),
  ('Coklat/kakao', 'Pengepul Besar', 'Tegineneng', '-', 25.00, 51000, '-', -5.196237, 105.086547);
