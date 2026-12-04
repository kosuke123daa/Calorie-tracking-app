"use client";

import { useState } from "react";
import { Beef, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authedFetch } from "@/lib/api";
import type { CalorieEntry } from "@/types/calorie";

interface Props {
  date: string;
  entries: CalorieEntry[];
  onSaved: () => Promise<void> | void;
}

export const formatGrams = (g: number) => `${g.toFixed(1)} g`;
export const formatMicrograms = (ug: number) => `${ug.toFixed(1)} µg`;

const isEstimated = (e: CalorieEntry) => e.protein_g != null && e.vitamin_d_ug != null;
const sum = (entries: CalorieEntry[], key: "protein_g" | "vitamin_d_ug") =>
  entries.reduce((s, e) => s + (e[key] != null ? Number(e[key]) : 0), 0);

/**
 * Day totals of the estimated nutrients (saved in the DB), plus a button that
 * asks Claude to fill in entries that haven't been estimated yet.
 */
export function NutrientEstimate({ date, entries, onSaved }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const missing = entries.filter((e) => !isEstimated(e)).length;
  const anyEstimated = entries.some((e) => e.protein_g != null || e.vitamin_d_ug != null);

  const estimate = async (all: boolean) => {
    setLoading(true);
    setError("");
    try {
      const res = await authedFetch("/api/nutrients", { method: "POST", body: JSON.stringify({ date, all }) });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json.error ?? "推定に失敗しました");
        return;
      }
      await onSaved();
    } catch (e) {
      console.error(e);
      setError("推定に失敗しました");
    } finally {
      setLoading(false);
    }
  };

  if (entries.length === 0) return null;

  return (
    <div className="space-y-2">
      {anyEstimated && (
        <div className="rounded-lg border px-4 py-2 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              AI推定
              {missing > 0 && <span className="ml-1">※{missing}品は未推定</span>}
            </span>
            {missing === 0 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => estimate(true)}
                disabled={loading}
                aria-label="すべて再推定"
                title="すべて再推定"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              </Button>
            )}
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">たんぱく質</span>
            <span className="text-xl font-bold tabular-nums">{formatGrams(sum(entries, "protein_g"))}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">ビタミンD</span>
            <span className="text-xl font-bold tabular-nums">{formatMicrograms(sum(entries, "vitamin_d_ug"))}</span>
          </div>
        </div>
      )}
      {missing > 0 && (
        <Button type="button" variant="outline" className="w-full" onClick={() => estimate(false)} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Beef className="h-4 w-4 mr-2" />}
          {loading
            ? "推定中..."
            : missing === entries.length
              ? "たんぱく質・ビタミンDを推定"
              : `未推定の${missing}品を推定`}
        </Button>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
