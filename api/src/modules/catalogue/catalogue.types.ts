/** Parsed, safe lookup request. Never throws: bad values are dropped, like the old Next route. */
export type CatalogueLookupQuery = {
  /** Search text, trimmed and cut to 80 characters. Undefined when empty. */
  q: string | undefined;
  /** Valid ids only, at most 50. */
  ids: string[];
};

export type CatalogueLookupItem = {
  id: string;
  slug: string;
  productName: string;
  strength: string | null;
  packSize: string | null;
  dosageForm: string | null;
  manufacturer: string | null;
  unitPrice: string | null;
  currency: string | null;
  photoId: string | null;
  imageUrl: string | null;
  prescriptionRequired: boolean;
};
