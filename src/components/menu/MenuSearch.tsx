"use client";

interface MenuSearchProps {
  value: string;
  onChange: (value: string) => void;
}

export function MenuSearch({ value, onChange }: MenuSearchProps) {
  return (
    <div
      id="menu-search"
      className="mx-auto max-w-6xl px-4 py-4"
      style={{ scrollMarginTop: "calc(var(--site-header-height, 37px) + 4px)" }}
    >
      <input
        type="search"
        placeholder="Search name, options, or labels"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-900 placeholder:text-stone-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
      />
    </div>
  );
}
