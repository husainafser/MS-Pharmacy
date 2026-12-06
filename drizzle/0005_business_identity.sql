-- MS Pharma Impex is a brand of Royal Falcon Exports (IndiaMART TrustSEAL-verified seller).
-- Only placeholder/empty values are replaced; anything entered in Admin → Settings is kept.
UPDATE "business_settings" SET
  "legal_name" = CASE WHEN "legal_name" IN ('MS Pharma Impex', 'TODO: registered legal name') OR "legal_name" LIKE 'TODO%' THEN 'Royal Falcon Exports' ELSE "legal_name" END,
  "gstin" = COALESCE(NULLIF("gstin", ''), '27AQTPH0265M3ZA');
