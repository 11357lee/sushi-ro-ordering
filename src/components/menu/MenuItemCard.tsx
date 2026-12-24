"use client";

import { useState } from "react";
import type { MenuItem, SelectedOption } from "@/types";
import { LABEL_COLORS } from "@/types";
import { buildCartItemFromMenu, useCartStore } from "@/lib/cart-store";
import {
  formatChoicePriceLabel,
  isMultiMax2Option,
  isRawOption,
  isRequiredChoiceOption,
  SWEET_ROLL_REQUIRED_FLAVOUR_COUNT,
} from "@/lib/data/menu-option-groups";
import {
  formatPrice,
  isBentoMeatOptionName,
  isBentoSideOptionName,
  toCustomerItemName,
} from "@/lib/utils";

interface MenuItemCardProps {
  item: MenuItem;
  featured?: boolean;
  soldOut?: boolean;
}

const BENTO_SIDE_NAMES = new Set(
  [
    "Maki (3 California and 3 BBQ Salmon)",
    "Tempura (3 vegetables and 1 Shrimp)",
    "Vegetable Gyoza",
    "Vegetable Spring Roll",
  ].map((name) => name.toLowerCase())
);

const VEGGIE_BENTO_SIDE_NAMES = new Set(
  [
    "Maki (6 cucumber-avocado)",
    "Vegetable Tempura",
    "Vegetable Gyoza",
    "Vegetable Spring Roll",
  ].map((name) => name.toLowerCase())
);

function optionNameKey(name: string): string {
  return name.trim().toLowerCase();
}

const CHOICE_BOX_CLASS =
  "mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 rounded-lg px-1.5 py-1";
const CHOICE_LABEL_CLASS =
  "inline-flex max-w-full cursor-pointer items-start gap-1.5 text-xs leading-snug sm:text-sm";
const CHOICE_LABEL_WIDE_CLASS =
  "flex min-w-0 max-w-full flex-[1_1_calc(50%-0.4rem)] cursor-pointer items-start gap-1.5 text-xs leading-snug sm:text-sm";

function choiceLabelClass(options: { name: string }[]): string {
  return options.some((option) => option.name.length > 22)
    ? CHOICE_LABEL_WIDE_CLASS
    : CHOICE_LABEL_CLASS;
}
const CHOICE_RADIO_CLASS = "mt-0.5 shrink-0";
const ITEM_LABEL_CLASS =
  "ml-0.5 inline-block whitespace-nowrap rounded-full px-1 py-0.5 align-middle text-[10px] font-medium leading-none";

export function MenuItemCard({ item, featured, soldOut }: MenuItemCardProps) {
  const addItem = useCartStore((s) => s.addItem);
  const [quantity, setQuantity] = useState(1);
  const [selectedOptions, setSelectedOptions] = useState<SelectedOption[]>([]);
  const [selectedRequiredOption, setSelectedRequiredOption] = useState<SelectedOption | null>(null);
  const [selectedChoice, setSelectedChoice] = useState<SelectedOption | null>(null);
  const [selectedBentoMeat, setSelectedBentoMeat] = useState<SelectedOption | null>(null);
  const [selectedBentoSide, setSelectedBentoSide] = useState<SelectedOption | null>(null);
  const [flavorCounts, setFlavorCounts] = useState<Record<string, number>>({});
  const [specialRequest, setSpecialRequest] = useState("");
  const [added, setAdded] = useState(false);
  const [optionError, setOptionError] = useState("");

  const isGlutenFree = item.section?.slug === "gluten-free";
  const isBento =
    Boolean(item.category?.slug?.includes("bento")) ||
    Boolean(item.category?.name?.toLowerCase().includes("bento"));
  const isVeggieBento = item.name.toLowerCase().includes("veggie bento");
  const isSushiPizza = item.name.toLowerCase() === "sushi pizza";
  const isNigiriSashimi = Boolean(item.category?.slug?.includes("nigiri-sashimi"));
  const accentColor = isGlutenFree ? "#7e22ce" : item.section?.accent_color ?? "#1a1a1a";
  const fallbackBentoSides: SelectedOption[] = [
    { id: "bento-side-maki", name: "Maki (3 California and 3 BBQ Salmon)", price_modifier: 0 },
    { id: "bento-side-tempura", name: "Tempura (3 vegetables and 1 Shrimp)", price_modifier: 0 },
    { id: "bento-side-veggie-gyoza", name: "Vegetable Gyoza", price_modifier: 0 },
    { id: "bento-side-spring-roll", name: "Vegetable Spring Roll", price_modifier: 0 },
  ];
  const fallbackVeggieBentoSides: SelectedOption[] = [
    { id: "33333333-3333-3333-3333-333333333605", name: "Maki (6 cucumber-avocado)", price_modifier: 0 },
    { id: "33333333-3333-3333-3333-333333333606", name: "Vegetable Tempura", price_modifier: 0 },
    { id: "33333333-3333-3333-3333-333333333603", name: "Vegetable Gyoza", price_modifier: 0 },
    { id: "33333333-3333-3333-3333-333333333604", name: "Vegetable Spring Roll", price_modifier: 0 },
  ];
  const optionChoices = item.options ?? [];
  const bentoMeats = optionChoices.filter((option) => isBentoMeatOptionName(option.name));
  const regularBentoSidesFromOptions = optionChoices.filter((option) =>
    BENTO_SIDE_NAMES.has(optionNameKey(option.name))
  );
  const veggieBentoSidesFromOptions = optionChoices.filter((option) =>
    VEGGIE_BENTO_SIDE_NAMES.has(optionNameKey(option.name))
  );
  const bentoSides = isVeggieBento
    ? veggieBentoSidesFromOptions.length === 4
      ? veggieBentoSidesFromOptions
      : fallbackVeggieBentoSides
    : regularBentoSidesFromOptions.length > 0
      ? regularBentoSidesFromOptions
      : fallbackBentoSides;
  const isBentoBuilder =
    isBento &&
    !isVeggieBento &&
    !isSushiPizza &&
    (item.name.toLowerCase() === "bento box" || bentoMeats.length > 0);
  // Same choose-one side flow as regular bento (veggie has sides only, no meat).
  const needsBentoSide = isBentoBuilder || isVeggieBento;
  const nigiriSashimiOptions = isNigiriSashimi ? optionChoices : [];
  const requiredChoices = optionChoices.filter((option) => isRequiredChoiceOption(option));
  const multiMax2Options = optionChoices.filter((option) => isMultiMax2Option(option));
  const optionalOptions = optionChoices.filter(
    (option) =>
      !isBentoMeatOptionName(option.name) &&
      !isBentoSideOptionName(option.name) &&
      !isRequiredChoiceOption(option) &&
      !isMultiMax2Option(option) &&
      !(isNigiriSashimi && ["2 pcs Nigiri", "3 pcs Sashimi"].includes(option.name))
  );

  const toggleOption = (option: SelectedOption) => {
    setSelectedOptions((prev) => {
      const exists = prev.find((o) => o.id === option.id);
      if (exists) return prev.filter((o) => o.id !== option.id);
      return [...prev, option];
    });
  };

  const flavorTotal = multiMax2Options.reduce(
    (sum, option) => sum + (flavorCounts[option.id] ?? 0),
    0
  );

  const adjustFlavorCount = (optionId: string, delta: number) => {
    setFlavorCounts((prev) => {
      const currentTotal = Object.values(prev).reduce((sum, n) => sum + n, 0);
      const current = prev[optionId] ?? 0;
      const next = Math.max(0, current + delta);
      if (delta > 0 && currentTotal >= SWEET_ROLL_REQUIRED_FLAVOUR_COUNT) return prev;
      if (next === current) return prev;
      const updated = { ...prev, [optionId]: next };
      if (next === 0) delete updated[optionId];
      return updated;
    });
    setOptionError("");
  };

  const selectedFlavorOptions: SelectedOption[] = [];
  for (const option of multiMax2Options) {
    const count = flavorCounts[option.id] ?? 0;
    for (let i = 0; i < count; i += 1) {
      selectedFlavorOptions.push(
        i === 0
          ? option
          : { ...option, id: `${option.id}-slot-${i + 1}`, name: `${option.name} (${i + 1})` }
      );
    }
  }

  const handleAdd = () => {
    if (soldOut) return;
    if (isBentoBuilder && !selectedBentoMeat) {
      setOptionError("Please choose one bento meat.");
      return;
    }
    if (needsBentoSide && !selectedBentoSide) {
      setOptionError("Please choose one bento side.");
      return;
    }
    if (isNigiriSashimi && nigiriSashimiOptions.length > 0 && !selectedRequiredOption) {
      setOptionError("Please choose nigiri or sashimi.");
      return;
    }
    if (requiredChoices.length > 0 && !selectedChoice) {
      setOptionError("Please choose one option.");
      return;
    }
    if (multiMax2Options.length > 0 && flavorTotal !== SWEET_ROLL_REQUIRED_FLAVOUR_COUNT) {
      setOptionError(`Please choose exactly ${SWEET_ROLL_REQUIRED_FLAVOUR_COUNT} flavours.`);
      return;
    }
    const finalOptions = [
      ...selectedOptions,
      ...(selectedRequiredOption ? [selectedRequiredOption] : []),
      ...(selectedChoice ? [selectedChoice] : []),
      ...selectedFlavorOptions,
      ...(selectedBentoMeat ? [selectedBentoMeat] : []),
      ...(selectedBentoSide ? [selectedBentoSide] : []),
    ];
    addItem(
      buildCartItemFromMenu(
        item.id,
        item.name,
        item.price,
        quantity,
        item.section?.slug ?? "menu",
        item.section?.name ?? "Menu",
        accentColor,
        finalOptions,
        specialRequest,
        item.labels ?? []
      )
    );
    setSelectedOptions([]);
    setSelectedRequiredOption(null);
    setSelectedChoice(null);
    setSelectedBentoMeat(null);
    setSelectedBentoSide(null);
    setFlavorCounts({});
    setSpecialRequest("");
    setQuantity(1);
    setOptionError("");
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  };

  const selectedChoiceOptions = [
    ...selectedOptions,
    ...(selectedRequiredOption ? [selectedRequiredOption] : []),
    ...(selectedChoice ? [selectedChoice] : []),
    ...selectedFlavorOptions,
    ...(selectedBentoMeat ? [selectedBentoMeat] : []),
    ...(selectedBentoSide ? [selectedBentoSide] : []),
  ];
  const optionTotal = selectedChoiceOptions.reduce((s, o) => s + o.price_modifier, 0);
  const lineTotal = (item.price + optionTotal) * quantity;
  const choiceFromPrices =
    requiredChoices.length > 0
      ? Math.min(...requiredChoices.map((option) => item.price + option.price_modifier))
      : null;
  const displayPrice =
    isBentoBuilder && bentoMeats.length > 0
      ? `From ${formatPrice(Math.min(...bentoMeats.map((option) => option.price_modifier)))}`
      : isSushiPizza && requiredChoices.length > 0
        ? `From ${formatPrice(Math.min(...requiredChoices.map((o) => o.price_modifier)))}`
        : choiceFromPrices != null && requiredChoices.some((o) => o.price_modifier !== 0)
          ? `From ${formatPrice(choiceFromPrices)}`
          : formatPrice(item.price);
  const addButtonLabel =
    isBentoBuilder && !selectedBentoMeat
      ? "Choose meat"
      : needsBentoSide && !selectedBentoSide
        ? "Choose side"
        : isNigiriSashimi && nigiriSashimiOptions.length > 0 && !selectedRequiredOption
          ? "Choose option"
          : requiredChoices.length > 0 && !selectedChoice
            ? "Choose option"
            : multiMax2Options.length > 0 && flavorTotal !== SWEET_ROLL_REQUIRED_FLAVOUR_COUNT
              ? `Choose ${SWEET_ROLL_REQUIRED_FLAVOUR_COUNT} flavours`
              : `Add · ${formatPrice(lineTotal)}`;
  const isMoriawaseTray =
    item.category?.slug === "moriawase-tray" ||
    Boolean(item.category?.name?.toLowerCase().includes("moriawase"));
  const isTrayItem =
    item.name.toLowerCase().includes("maki tray") ||
    item.name.toLowerCase().includes("veggie tray");
  const isDrinksOrDessert =
    Boolean(item.category?.slug?.includes("drinks-extra")) ||
    item.category?.slug === "dessert";
  const showSpecialRequest = !isNigiriSashimi && !isTrayItem && !isDrinksOrDessert;
  const selectedMakiSide = Boolean(selectedBentoSide?.name?.toLowerCase().includes("maki"));
  const specialRequestPlaceholder =
    isMoriawaseTray || selectedMakiSide
      ? "No changes · price may differ"
      : "Price may differ";

  return (
    <article
      className={`flex flex-col rounded-xl border bg-white p-2 shadow-sm transition-shadow hover:shadow-md sm:p-2.5 ${
        isGlutenFree ? "border-purple-300 bg-purple-50/50" : "border-stone-200"
      } ${featured ? "ring-1 ring-stone-100" : ""}`}
      style={isGlutenFree ? { borderLeftWidth: 4, borderLeftColor: accentColor } : undefined}
    >
      <div className="flex items-start justify-between gap-1.5">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold leading-snug text-stone-900 sm:text-base">
            <span>{toCustomerItemName(item.name)}</span>
            {isNigiriSashimi && item.description && (
              <span className="ml-1.5 text-xs font-normal text-stone-600 sm:text-sm">
                {item.description}
              </span>
            )}
            {item.labels?.map((label) => (
              <span
                key={label.id}
                className={`${ITEM_LABEL_CLASS} ${LABEL_COLORS[label.slug] ?? "bg-stone-100 text-stone-700"}`}
              >
                {label.name}
              </span>
            ))}
            {isGlutenFree && (
              <span className="ml-0.5 whitespace-nowrap text-[11px] font-medium text-purple-800">
                Gluten free
              </span>
            )}
            {soldOut && (
              <span className={`${ITEM_LABEL_CLASS} bg-red-100 text-red-700`}>Sold out</span>
            )}
          </h3>
        </div>
        <span className="shrink-0 text-sm font-semibold text-stone-900 sm:text-base">
          {displayPrice}
        </span>
      </div>

      {!isNigiriSashimi && item.description && (
        <p className="mt-0.5 text-xs leading-snug text-stone-600">{item.description}</p>
      )}

      {requiredChoices.length > 0 && (
        <div className={`${CHOICE_BOX_CLASS} border border-teal-200 bg-teal-50/60`}>
          <p className="w-full text-[11px] font-semibold text-teal-950">Choose one *</p>
          {requiredChoices.map((option) => {
            const priceLabel = formatChoicePriceLabel(option, item.price);
            return (
              <label key={option.id} className={choiceLabelClass(requiredChoices)}>
                <input
                  type="radio"
                  name={`choice-${item.id}`}
                  checked={selectedChoice?.id === option.id}
                  onChange={() => {
                    setSelectedChoice(option);
                    setOptionError("");
                  }}
                  className={`${CHOICE_RADIO_CLASS} border-stone-300 text-teal-600 focus:ring-teal-500`}
                />
                <span className="min-w-0 break-words">
                  {option.name}
                  {priceLabel ? ` ${priceLabel}` : ""}
                  {isRawOption(option.id) && (
                    <span
                      className={`ml-1 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-medium ${LABEL_COLORS.raw}`}
                    >
                      Raw
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      )}

      {multiMax2Options.length > 0 && (
        <div className="mt-1 space-y-1 rounded-lg border border-pink-200 bg-pink-50/50 px-1.5 py-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-pink-950">
              Flavours — choose exactly {SWEET_ROLL_REQUIRED_FLAVOUR_COUNT} (duplicates OK) *
            </p>
            <span className="text-[11px] font-medium text-pink-900">
              {flavorTotal}/{SWEET_ROLL_REQUIRED_FLAVOUR_COUNT}
            </span>
          </div>
          {multiMax2Options.map((option) => {
            const count = flavorCounts[option.id] ?? 0;
            const canAdd = flavorTotal < SWEET_ROLL_REQUIRED_FLAVOUR_COUNT;
            return (
              <div
                key={option.id}
                className="flex items-center justify-between gap-2 text-xs sm:text-sm"
              >
                <span className="min-w-0 font-medium text-stone-800">{option.name}</span>
                <div className="flex w-[4.5rem] shrink-0 items-center justify-between rounded-md border border-stone-200 bg-white">
                  <button
                    type="button"
                    aria-label={`Fewer ${option.name}`}
                    disabled={count === 0}
                    onClick={() => adjustFlavorCount(option.id, -1)}
                    className="px-2 py-1 text-stone-700 disabled:text-stone-300"
                  >
                    −
                  </button>
                  <span className="text-sm font-semibold tabular-nums text-stone-900">{count}</span>
                  <button
                    type="button"
                    aria-label={`More ${option.name}`}
                    disabled={!canAdd}
                    onClick={() => adjustFlavorCount(option.id, 1)}
                    className="px-2 py-1 text-stone-700 disabled:text-stone-300"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {optionalOptions.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5">
          <p className="w-full text-[11px] font-medium text-stone-500">Options</p>
          {optionalOptions.map((opt) => (
            <label key={opt.id} className={CHOICE_LABEL_CLASS}>
              <input
                type="checkbox"
                checked={selectedOptions.some((o) => o.id === opt.id)}
                onChange={() =>
                  toggleOption({
                    id: opt.id,
                    name: opt.name,
                    price_modifier: opt.price_modifier,
                  })
                }
                className={`${CHOICE_RADIO_CLASS} rounded border-stone-300 text-teal-600 focus:ring-teal-500`}
              />
              <span className="min-w-0 break-words">
                {opt.name} (+{formatPrice(opt.price_modifier)})
              </span>
            </label>
          ))}
        </div>
      )}

      {isNigiriSashimi && nigiriSashimiOptions.length > 0 && (
        <div className={`${CHOICE_BOX_CLASS} border border-stone-200 bg-stone-50`}>
          <p className="w-full text-[11px] font-semibold text-stone-900">Choose one *</p>
          {nigiriSashimiOptions.map((option) => {
            const priceLabel = formatChoicePriceLabel(option, item.price);
            return (
              <label key={option.id} className={CHOICE_LABEL_CLASS}>
                <input
                  type="radio"
                  name={`nigiri-sashimi-${item.id}`}
                  checked={selectedRequiredOption?.id === option.id}
                  onChange={() => {
                    setSelectedRequiredOption(option);
                    setOptionError("");
                  }}
                  className={`${CHOICE_RADIO_CLASS} border-stone-300 text-teal-600 focus:ring-teal-500`}
                />
                <span className="min-w-0 break-words">
                  {option.name}
                  {priceLabel ? ` ${priceLabel}` : ""}
                </span>
              </label>
            );
          })}
        </div>
      )}

      {isBentoBuilder && (
        <div className={`${CHOICE_BOX_CLASS} border border-amber-200 bg-amber-50`}>
          <p className="w-full text-[11px] font-semibold text-amber-900">Choose one meat *</p>
          {bentoMeats.map((meat) => (
            <label key={meat.id} className={choiceLabelClass(bentoMeats)}>
              <input
                type="radio"
                name={`bento-meat-${item.id}`}
                checked={selectedBentoMeat?.id === meat.id}
                onChange={() => {
                  setSelectedBentoMeat(meat);
                  setOptionError("");
                }}
                className={`${CHOICE_RADIO_CLASS} border-stone-300 text-amber-600 focus:ring-amber-500`}
              />
              <span className="min-w-0 break-words">
                {meat.name} ({formatPrice(meat.price_modifier)})
              </span>
            </label>
          ))}
        </div>
      )}

      {needsBentoSide && (
        <div className={`${CHOICE_BOX_CLASS} border border-amber-200 bg-amber-50`}>
          <p className="w-full text-[11px] font-semibold text-amber-900">Choose one side *</p>
          {bentoSides.map((side) => (
            <label key={side.id} className={choiceLabelClass(bentoSides)}>
              <input
                type="radio"
                name={`bento-side-${item.id}`}
                checked={selectedBentoSide?.id === side.id}
                onChange={() => {
                  setSelectedBentoSide(side);
                  setOptionError("");
                }}
                className={`${CHOICE_RADIO_CLASS} border-stone-300 text-amber-600 focus:ring-amber-500`}
              />
              <span className="min-w-0 break-words">{side.name}</span>
            </label>
          ))}
        </div>
      )}

      {optionError && <p className="mt-1 text-xs font-medium text-red-600">{optionError}</p>}

      {showSpecialRequest && (
        <input
          type="text"
          placeholder={specialRequestPlaceholder}
          value={specialRequest}
          onChange={(e) => setSpecialRequest(e.target.value)}
          className="mt-1 w-full rounded-md border border-stone-200 px-2 py-1 text-xs placeholder:text-stone-400 focus:border-teal-500 focus:outline-none sm:text-sm"
        />
      )}

      <div className="mt-1 flex flex-col gap-1.5 sm:flex-row sm:flex-nowrap sm:items-center sm:gap-2">
        <div className="flex min-h-10 w-full items-center justify-between rounded-md border border-stone-200 sm:min-h-0 sm:w-[4.5rem] sm:shrink-0">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            className="px-3 py-2 text-stone-600 hover:bg-stone-50 sm:px-1.5 sm:py-1.5"
          >
            −
          </button>
          <span className="min-w-[1rem] text-center text-sm font-medium">{quantity}</span>
          <button
            type="button"
            onClick={() => setQuantity((q) => q + 1)}
            className="px-3 py-2 text-stone-600 hover:bg-stone-50 sm:px-1.5 sm:py-1.5"
          >
            +
          </button>
        </div>
        <button
          type="button"
          onClick={handleAdd}
          disabled={soldOut}
          className={`min-h-10 w-full whitespace-nowrap rounded-md px-2 py-2 text-xs font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:min-w-0 sm:flex-[1.6] sm:py-1.5 sm:text-sm ${
            added
              ? "bg-emerald-600"
              : soldOut
                ? "bg-stone-400"
                : isGlutenFree
                  ? "bg-purple-700 hover:bg-purple-800"
                  : "bg-stone-900 hover:bg-stone-800"
          }`}
        >
          {soldOut ? "Sold out" : added ? "Added!" : addButtonLabel}
        </button>
      </div>
    </article>
  );
}
