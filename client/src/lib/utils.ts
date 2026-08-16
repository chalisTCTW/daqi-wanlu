import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * 格式化數字為K格式（小數點一位）
 * 例：13500 → "13.5K"，500 → "0.5K"，100 → "0.1K"
 * 小於100的數字保持原樣
 */
export function formatK(num: number): string {
  if (num < 100) return Math.floor(num).toString();
  const k = num / 1000;
  return `${k.toFixed(1)}K`;
}

/** 讓自動存檔在觸發當下取用 ref 所指向的最新遊戲快照。 */
export function serializeLatestGameSnapshot(state: unknown): string {
  return JSON.stringify(state);
}
