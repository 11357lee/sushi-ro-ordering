/** Nearly clear section tints so categories stay distinct with very little colour. */
const CATEGORY_BACKGROUNDS: Record<string, string> = {
  appetizer: "bg-amber-50/15",
  salad: "bg-lime-50/15",
  "nigiri-sashimi": "bg-sky-50/15",
  "traditional-roll": "bg-teal-50/15",
  "vegetable-roll": "bg-emerald-50/15",
  "fusion-roll": "bg-orange-50/15",
  "moriawase-tray": "bg-rose-50/15",
  "sushi-pizza-bento-box": "bg-yellow-50/15",
  ramen: "bg-red-50/15",
  dessert: "bg-pink-50/15",
  "drinks-extra": "bg-cyan-50/15",
  "gf-nigiri-sashimi": "bg-violet-50/15",
  "gf-traditional-roll": "bg-purple-50/15",
  "gf-vegetable-roll": "bg-fuchsia-50/15",
  "gf-appetizer": "bg-indigo-50/15",
  "gf-appetizer-salad": "bg-indigo-50/15",
  "gf-fusion-roll": "bg-purple-50/20",
  "gf-moriawase": "bg-violet-50/20",
  "gf-drinks-extra": "bg-indigo-50/20",
};

const FALLBACK_BACKGROUNDS = [
  "bg-stone-50/20",
  "bg-amber-50/15",
  "bg-sky-50/15",
  "bg-emerald-50/15",
  "bg-rose-50/15",
  "bg-indigo-50/15",
] as const;

function fallbackIndex(slug: string): number {
  let hash = 0;
  for (let i = 0; i < slug.length; i += 1) {
    hash = (hash + slug.charCodeAt(i) * (i + 1)) % FALLBACK_BACKGROUNDS.length;
  }
  return hash;
}

export function categoryBackgroundClass(slug?: string | null): string {
  if (!slug) return "bg-white/40";
  return CATEGORY_BACKGROUNDS[slug] ?? FALLBACK_BACKGROUNDS[fallbackIndex(slug)];
}
