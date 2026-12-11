// Presentation only: which accent color each category is drawn with.
import type { Category, TrackedCategory } from "./types";

export const CATEGORY_COLOR: Record<Category, string> = {
  CAREER_BUILDING: "var(--career)",
  SAVINGS: "var(--savings)",
  HEALTHY_LIFE: "var(--health)",
  FAMILY_TIME: "var(--family)",
  UNCATEGORIZED: "var(--ink-3)",
};

export const CATEGORY_SHORT: Record<TrackedCategory, string> = {
  CAREER_BUILDING: "Career",
  SAVINGS: "Savings",
  HEALTHY_LIFE: "Health",
  FAMILY_TIME: "Family",
};

export const TRACKED: TrackedCategory[] = ["CAREER_BUILDING", "SAVINGS", "HEALTHY_LIFE", "FAMILY_TIME"];

export const tint = (color: string, pct: number) => `color-mix(in oklab, ${color} ${pct}%, transparent)`;
