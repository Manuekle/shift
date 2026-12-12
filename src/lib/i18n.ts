import { zhCN } from "@/lib/zh-cn";

export type Lang = "en" | "zh-CN";
export type Params = Record<string, string | number | undefined>;

/** English by default; Chinese comes from the dictionary, and a string without an entry stays in English.
    A {name} in the text is replaced by params[name], in both languages. */
export function translate(text: string, lang: Lang, params?: Params): string {
  const template = lang === "zh-CN" ? zhCN[text] ?? text : text;
  return params ? template.replace(/\{(\w+)\}/g, (whole, key: string) => key in params ? String(params[key]) : whole) : template;
}
