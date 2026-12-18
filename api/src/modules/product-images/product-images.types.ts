export type ProductImage = {
  data: Uint8Array;
  contentType: string;
};

export type ImageSize = "full" | "thumb";

/** invalid = bad id or no database. missing = well-formed id, no such photo. */
export type ProductImageLookup = { kind: "invalid" } | { kind: "missing" } | { kind: "found"; image: ProductImage };
