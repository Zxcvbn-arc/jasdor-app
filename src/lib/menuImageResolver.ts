import manifestData from "@/data/menuImageManifest.json";

type ImageManifest = Record<string, Record<string, string>>;

const manifest = manifestData as ImageManifest;

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Resolves a menu image URL, preferring local images extracted from
 * `public/menus-images/` and falling back to the remote API URL.
 */
export function resolveMenuImage(
  brandId: string,
  productName: string,
  apiImage?: string | null
): string | null {
  const brandMap = manifest[brandId];
  if (brandMap) {
    const norm = normalizeName(productName);
    if (brandMap[norm]) return brandMap[norm];

    // Strip common prefixes/suffixes like "(Iced)", "(Hot)", "Regular", etc.
    const cleaned = normalizeName(
      productName.replace(/\([^)]*\)/g, "").replace(/\b(iced|hot|large|regular|promo|paket)\b/gi, "")
    );
    if (cleaned && brandMap[cleaned]) return brandMap[cleaned];

    // Substring match for close naming variations
    if (norm.length >= 4) {
      const entries = Object.entries(brandMap);
      const exactSub = entries.find(
        ([key]) => key === norm || key.includes(norm) || (key.length >= 5 && norm.includes(key))
      );
      if (exactSub) return exactSub[1];
    }
  }

  return apiImage ?? null;
}

export function getBrandImageCount(brandId: string): number {
  return Object.keys(manifest[brandId] ?? {}).length;
}
