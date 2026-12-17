/** Importing a font file gives the URL the bundler serves it from. */
declare module "*.woff2" {
  const url: string;
  export default url;
}
