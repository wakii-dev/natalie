// Next.js Turbopack returns { src, width, height, ... } while Vite/Vitest returns string URLs.
declare module '*.jpg' {
  const asset: string | { src: string };
  export default asset;
}
declare module '*.jpeg' {
  const asset: string | { src: string };
  export default asset;
}
declare module '*.png' {
  const asset: string | { src: string };
  export default asset;
}
declare module '*.webp' {
  const asset: string | { src: string };
  export default asset;
}
