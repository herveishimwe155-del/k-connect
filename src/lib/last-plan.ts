"use client";
// The trip planner page the rider was last on (with its destination and time), so leaving the live map
// on a phone goes straight back to it. Kept for this visit only.
const KEY = "k-connect-last-plan";

export function rememberPlan(href: string) {
  try {
    sessionStorage.setItem(KEY, href);
  } catch {}
}

export function lastPlan(): string {
  try {
    const v = sessionStorage.getItem(KEY);
    return v && v.startsWith("/go") ? v : "/go";
  } catch {
    return "/go";
  }
}
