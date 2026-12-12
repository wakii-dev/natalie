// With images.disableStaticImages (next.config.ts), Next stops declaring image
// module types; declare .jpg imports as string URLs to match Vite behavior.
declare module '*.jpg' {
  const src: string;
  export default src;
}
