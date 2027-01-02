declare module "*.css";
declare interface ImportMeta { readonly env: { readonly BASE_URL: string } }
declare module "node:fs" { export function existsSync(path: string): boolean }
