export type StaticAssetImport = string | { src: string };

export function assetUrl(asset: StaticAssetImport | null | undefined): string {
  if (!asset) return '';
  return typeof asset === 'string' ? asset : asset.src || '';
}
