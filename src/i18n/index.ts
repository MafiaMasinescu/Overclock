import { enAll, roAll, type AnyKey } from "./strings";

export type Lang = "en" | "ro";
let lang: Lang = "en";

export function setLang(l: Lang) { lang = l; document.documentElement.lang = l; }
export function getLang(): Lang { return lang; }

let era = "";
/** Texts that differ from one era to the next are kept under key@era. */
export function setEraText(id: string) { era = "@" + id; }

/** The wording of one particular era, whichever is being played. */
export function tOf(id: string, key: string): string {
  const now = era;
  era = "@" + id;
  const s = t(key);
  era = now;
  return s;
}

export function t(key: AnyKey | string, params?: Record<string, string | number>): string {
  const table = (lang === "ro" ? roAll : enAll) as Record<string, string>;
  let s = table[key + era] ?? (era && era !== "@tube" ? table[key + "@later"] : undefined) ?? table[key] ?? (enAll as Record<string, string>)[key] ?? key;
  if (params) for (const k in params) s = s.split("{" + k + "}").join(String(params[k]));
  return s;
}

/** Content names: modules, tasks, research. */
export const modName = (id: string) => t("mod." + id);
export const taskName = (id: string) => t("task." + id);
export const resName = (id: string) => t("rs." + id);
export const has = (key: string) => key in enAll;
