"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn, formatKcal } from "@/lib/utils";
import type { FrequentFood } from "@/types/calorie";

interface Props {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Called when a past food is chosen from the suggestions. */
  onPick: (food: FrequentFood) => void;
  foods: FrequentFood[]; // all past foods, most frequent first
  placeholder?: string;
}

const MAX_SUGGESTIONS = 8;

/** Loose form for matching: full/half width, case, kana type and spaces are ignored. */
function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60)) // hiragana -> katakana
    .replace(/\s+/g, "");
}

/** Food name input that suggests matching names from past records while typing. */
export function FoodNameInput({ id, value, onChange, onPick, foods, placeholder }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const indexed = useMemo(() => foods.map((f) => ({ food: f, key: normalize(f.name) })), [foods]);

  const suggestions = useMemo(() => {
    const q = normalize(value);
    if (!q) return [];
    const matches = indexed.filter((f) => f.key.includes(q) && f.food.name !== value);
    // Names that start with the query first, then the rest; each keeps the most-frequent order.
    return [...matches.filter((f) => f.key.startsWith(q)), ...matches.filter((f) => !f.key.startsWith(q))]
      .slice(0, MAX_SUGGESTIONS)
      .map((f) => f.food);
  }, [indexed, value]);

  const show = open && suggestions.length > 0;

  const pick = (food: FrequentFood) => {
    onPick(food);
    setOpen(false);
    setActive(-1);
  };

  return (
    <div className="relative">
      <Input
        id={id}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        // Delay so a tap on a suggestion lands before the list closes.
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => (a + 1) % suggestions.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a <= 0 ? suggestions.length - 1 : a - 1));
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            pick(suggestions[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        placeholder={placeholder}
        maxLength={200}
        required
        autoComplete="off"
        role="combobox"
        aria-expanded={show}
        aria-controls={`${id}-suggestions`}
        aria-autocomplete="list"
      />
      {show && (
        <ul
          id={`${id}-suggestions`}
          role="listbox"
          className="absolute z-20 mt-1 w-full max-h-72 overflow-auto rounded-md border bg-background shadow-lg py-1"
        >
          {suggestions.map((food, i) => (
            <li key={food.name} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()} // keep focus in the input
                onClick={() => pick(food)}
                className={cn(
                  "w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted",
                  i === active && "bg-muted"
                )}
              >
                <span className="truncate">{food.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {formatKcal(food.calories)}・{food.count}回
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
