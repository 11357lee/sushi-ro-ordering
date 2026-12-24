"use client";

import type { Category, MenuSection } from "@/types";
import { toDisplayName } from "@/lib/utils";

interface SectionTabsProps {
  sections: MenuSection[];
  activeSection: string;
  onChange: (slug: string) => void;
}

export function SectionTabs({ sections, activeSection, onChange }: SectionTabsProps) {
  return (
    <div className="mx-auto flex max-w-6xl flex-wrap gap-1 px-3 pb-1 sm:px-4">
      {sections.map((section) => (
        <button
          key={section.id}
          type="button"
          onClick={() => onChange(section.slug)}
          className={`rounded-full px-3 py-1 text-sm font-semibold transition-colors sm:px-3.5 ${
            activeSection === section.slug
              ? section.slug === "gluten-free"
                ? "bg-purple-700 text-white"
                : "bg-stone-900 text-white"
              : section.slug === "gluten-free"
                ? "bg-purple-100 text-purple-900 hover:bg-purple-200"
                : "bg-stone-100 text-stone-700 hover:bg-stone-200"
          }`}
        >
          {toDisplayName(section.name)}
        </button>
      ))}
    </div>
  );
}

interface CategoryNavProps {
  categories: Category[];
  activeCategory: string | null;
  variant?: "default" | "gluten-free";
  onChange: (slug: string | null) => void;
}

export function CategoryNav({
  categories,
  activeCategory,
  variant = "default",
  onChange,
}: CategoryNavProps) {
  const activeClass =
    variant === "gluten-free"
      ? "bg-purple-100 text-purple-900 ring-1 ring-purple-300"
      : "bg-teal-50 text-teal-800 ring-1 ring-teal-200";

  return (
    <div
      className={`sticky z-40 border-b ${
        variant === "gluten-free"
          ? "border-purple-200 bg-purple-50/95"
          : "border-stone-200 bg-white"
      }`}
      style={{ top: "var(--site-header-height, 37px)" }}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap gap-x-0.5 gap-y-0 px-3 py-0.5 sm:px-4">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onChange(activeCategory === cat.slug ? null : cat.slug)}
            className={`rounded px-1.5 py-0.5 text-sm font-medium leading-none ${
              activeCategory === cat.slug ? activeClass : "text-stone-600 hover:bg-stone-100"
            }`}
          >
            {toDisplayName(cat.name)}
          </button>
        ))}
      </div>
    </div>
  );
}
