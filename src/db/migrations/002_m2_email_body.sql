-- 002_m2_email_body.sql — kolom teks bersih hasil noise stripper (M2.2)
-- Dipakai fitur "Ringkas AI" (T27-T28) secara offline tanpa re-fetch Outlook. Maks 4.000 karakter (dijaga di lapisan aplikasi).

ALTER TABLE email_digests ADD COLUMN cleaned_body TEXT;
