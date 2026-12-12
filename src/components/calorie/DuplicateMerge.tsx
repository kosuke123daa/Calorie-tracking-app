"use client";

import { useState } from "react";
import { Combine, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { authedFetch } from "@/lib/api";
import { cn, formatKcal } from "@/lib/utils";

interface Props {
  onMerged: () => Promise<void> | void;
}

interface Group {
  key: number;
  foods: { name: string; count: number; calories: number }[];
  selected: string[]; // names to merge
  target: string; // name after merging
}

let nextKey = 1;

/** Finds food names that look like the same food (via Claude) and merges them into one name. */
export function DuplicateMerge({ onMerged }: Props) {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [mergingKey, setMergingKey] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const search = async () => {
    setSearching(true);
    setError("");
    setMessage("");
    try {
      const res = await authedFetch("/api/duplicates", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? "候補を探せませんでした");
        return;
      }
      setGroups(
        (json.groups as { suggestedName: string; foods: Group["foods"] }[]).map((g) => ({
          key: nextKey++,
          foods: g.foods,
          selected: g.foods.map((f) => f.name),
          target: g.suggestedName,
        }))
      );
    } catch (e) {
      console.error(e);
      setError("候補を探せませんでした");
    } finally {
      setSearching(false);
    }
  };

  const update = (key: number, patch: Partial<Group>) =>
    setGroups((gs) => gs?.map((g) => (g.key === key ? { ...g, ...patch } : g)) ?? null);

  const toggle = (group: Group, name: string) =>
    update(group.key, {
      selected: group.selected.includes(name) ? group.selected.filter((n) => n !== name) : [...group.selected, name],
    });

  const merge = async (group: Group) => {
    const target = group.target.trim();
    // Entries already named `target` don't change, so leave them out of the count.
    const changing = group.foods.filter((f) => group.selected.includes(f.name) && f.name !== target);
    const count = changing.reduce((s, f) => s + f.count, 0);
    if (!confirm(`${changing.map((f) => `「${f.name}」`).join("")}の記録 ${count}件の名前を「${target}」に変えます。よろしいですか？`)) return;

    setMergingKey(group.key);
    setError("");
    setMessage("");
    try {
      const res = await authedFetch("/api/merge", {
        method: "POST",
        body: JSON.stringify({ names: group.selected, to: target }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error ?? "統合に失敗しました");
        return;
      }
      setGroups((gs) => gs?.filter((g) => g.key !== group.key) ?? null);
      setMessage(`${json.updated}件を「${target}」に統合しました`);
      await onMerged();
    } catch (e) {
      console.error(e);
      setError("統合に失敗しました");
    } finally {
      setMergingKey(null);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">似た名前の統合</CardTitle>
        <CardDescription>
          表記ゆれ（「牛丼並盛」と「牛丼 並盛」など）を AI が探します。統合すると記録の品名がそろい、ランキングの回数もまとまります。kcal は各記録のまま変わりません。
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button type="button" variant="outline" className="w-full" onClick={search} disabled={searching}>
          {searching ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />}
          {searching ? "探しています..." : groups ? "もう一度探す" : "AI で候補を探す"}
        </Button>

        {message && <p className="text-sm text-emerald-600 dark:text-emerald-400">{message}</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}
        {groups && groups.length === 0 && !searching && (
          <p className="text-sm text-muted-foreground text-center">統合できそうな候補はありませんでした</p>
        )}

        {groups?.map((group) => {
          const canMerge = group.selected.length >= 1 && group.target.trim().length > 0 &&
            // Nothing to do if the only selected name already equals the target.
            !(group.selected.length === 1 && group.selected[0] === group.target.trim());
          return (
            <div key={group.key} className="rounded-lg border p-3 space-y-3">
              <ul className="space-y-1.5">
                {group.foods.map((food) => (
                  <li key={food.name} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={group.selected.includes(food.name)}
                      onChange={() => toggle(group, food.name)}
                      className="h-4 w-4 accent-[var(--color-primary)]"
                      aria-label={`${food.name}を統合に含める`}
                    />
                    <button
                      type="button"
                      onClick={() => update(group.key, { target: food.name })}
                      className={cn(
                        "flex-1 min-w-0 truncate text-left hover:underline",
                        group.target.trim() === food.name && "font-semibold text-primary"
                      )}
                      title="この名前にそろえる"
                    >
                      {food.name}
                    </button>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {food.count}回・{formatKcal(food.calories)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground" htmlFor={`target-${group.key}`}>
                  統合後の名前（上の名前をタップしても選べます）
                </label>
                <div className="flex gap-2">
                  <Input
                    id={`target-${group.key}`}
                    value={group.target}
                    onChange={(e) => update(group.key, { target: e.target.value })}
                    maxLength={200}
                  />
                  <Button
                    type="button"
                    onClick={() => merge(group)}
                    disabled={!canMerge || mergingKey !== null}
                    className="shrink-0"
                  >
                    {mergingKey === group.key ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Combine className="h-4 w-4 mr-1" />
                    )}
                    統合
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
