-- Estimated vitamin D (µg) per entry, filled in together with protein_g by the
-- nutrient estimate button. NULL = not estimated yet (reset when name/calories change).
ALTER TABLE calorie_app_entries
  ADD COLUMN IF NOT EXISTS vitamin_d_ug NUMERIC(6, 1) CHECK (vitamin_d_ug >= 0);
