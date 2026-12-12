"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, formatKcal, parseDateKey } from "@/lib/utils";
import type { FrequentFood } from "@/types/calorie";

interface Props {
  foods: FrequentFood[];
  loading: boolean;
  onPick: (food: FrequentFood) => void;
}

const shortDate = (key: string) => {
  const d = parseDateKey(key);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
};

/** Ranking of the foods entered most often (top 50). Tapping one fills the input form. */
export function FoodRanking({ foods, loading, onPick }: Props) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">食べたものランキング</CardTitle>
        <CardDescription>入力した回数の多い順（上位50品）。タップすると記録の入力欄に入ります。</CardDescription>
      </CardHeader>
      <CardContent>
        {foods.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">{loading ? "読み込み中..." : "まだ記録がありません"}</p>
        ) : (
          <ol className="divide-y">
            {foods.map((food, i) => (
              <li key={food.name}>
                <button
                  type="button"
                  onClick={() => onPick(food)}
                  className="w-full flex items-center gap-3 py-2 text-left hover:bg-muted/60 rounded-md px-1"
                >
                  <span
                    className={cn(
                      "w-7 shrink-0 text-center font-bold tabular-nums",
                      i < 3 ? "text-primary" : "text-muted-foreground"
                    )}
                  >
                    {i + 1}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block truncate">{food.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {formatKcal(food.calories)}・最後 {shortDate(food.lastDate)}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums font-semibold">{food.count}回</span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
