"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { ChevronLeft, ChevronRight, Flame, Loader2, LogOut, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSupabaseClient } from "@/lib/supabase";
import { authedFetch } from "@/lib/api";
import {
  addDays,
  BASELINE_KCAL,
  cn,
  daysBetween,
  fatChangeGrams,
  formatDateLabel,
  formatFatGrams,
  formatFatKg,
  formatKcal,
  KCAL_PER_KG_FAT,
  toDateKey,
} from "@/lib/utils";
import type { CalorieEntry, FrequentFood } from "@/types/calorie";
import { FoodRanking } from "@/components/calorie/FoodRanking";
import { FoodNameInput } from "@/components/calorie/FoodNameInput";
import { DuplicateMerge } from "@/components/calorie/DuplicateMerge";
import type { DailyPoint } from "@/components/calorie/CalorieChart";
import { PhotoEstimate } from "@/components/calorie/PhotoEstimate";
import { formatGrams, formatMicrograms, NutrientEstimate } from "@/components/calorie/NutrientEstimate";

const CalorieChart = dynamic(
  () => import("@/components/calorie/CalorieChart").then((m) => m.CalorieChart),
  {
    ssr: false,
    loading: () => <div className="h-[280px] flex items-center justify-center text-muted-foreground">読み込み中...</div>,
  }
);

const RANGES = [30, 90, "all"] as const;
type Range = (typeof RANGES)[number];
const rangeLabel = (r: Range) => (r === "all" ? "全期間" : `${r}日`);

const DROPDOWN_COUNT = 20;

export default function Home() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [today, setToday] = useState(() => toDateKey(new Date()));
  const [selectedDate, setSelectedDate] = useState(today);
  const [range, setRange] = useState<Range>("all");
  const [firstDate, setFirstDate] = useState<string | null>(null);
  const [frequent, setFrequent] = useState<FrequentFood[]>([]);
  const [allFoods, setAllFoods] = useState<FrequentFood[]>([]);
  const [tab, setTab] = useState<"main" | "ranking">("main");

  const [dayEntries, setDayEntries] = useState<CalorieEntry[]>([]);
  const [rangeEntries, setRangeEntries] = useState<CalorieEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState<CalorieEntry | null>(null);
  const [name, setName] = useState("");
  const [calories, setCalories] = useState("");
  const [saving, setSaving] = useState(false);
  const [estimating, setEstimating] = useState(false);
  const [estimateNote, setEstimateNote] = useState("");

  useEffect(() => {
    getSupabaseClient()
      .auth.getUser()
      .then(({ data }) => {
        if (!data.user) router.replace("/login");
        else setAuthChecked(true);
      });
  }, [router]);

  // Keep "today" correct if the tab stays open past midnight.
  useEffect(() => {
    const id = setInterval(() => setToday(toDateKey(new Date())), 60_000);
    return () => clearInterval(id);
  }, []);

  // "all" starts at the first record (or today when there are none yet).
  const rangeDays =
    range === "all" ? Math.max(1, daysBetween(firstDate && firstDate < today ? firstDate : today, today) + 1) : range;
  const rangeStart = addDays(today, -(rangeDays - 1));

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    try {
      const [dayRes, rangeRes, statsRes] = await Promise.all([
        authedFetch(`/api/entries?from=${selectedDate}&to=${selectedDate}`),
        authedFetch(`/api/entries?from=${rangeStart}&to=${today}`),
        authedFetch("/api/stats"),
      ]);
      if (dayRes.status === 401 || rangeRes.status === 401) {
        router.replace("/login");
        return;
      }
      if (dayRes.ok) setDayEntries(await dayRes.json());
      if (rangeRes.ok) setRangeEntries(await rangeRes.json());
      if (statsRes.ok) {
        const stats = (await statsRes.json()) as {
          firstDate: string | null;
          frequent: FrequentFood[];
          foods?: FrequentFood[];
        };
        setFirstDate(stats.firstDate);
        setFrequent(stats.frequent);
        setAllFoods(stats.foods ?? stats.frequent);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, rangeStart, today, router]);

  useEffect(() => {
    if (authChecked) fetchEntries();
  }, [authChecked, fetchEntries]);

  // Daily totals plus the estimated fat change. Days without records are
  // skipped for fat (their intake is unknown), so the cumulative line stays flat.
  const chartData: DailyPoint[] = useMemo(() => {
    const totals = new Map<string, number>();
    for (const e of rangeEntries) totals.set(e.eaten_on, (totals.get(e.eaten_on) ?? 0) + e.calories);
    let cumulative = 0;
    return Array.from({ length: rangeDays }, (_, i) => {
      const date = addDays(rangeStart, i);
      const calories = totals.get(date) ?? 0;
      const fatGrams = calories > 0 ? fatChangeGrams(calories) : null;
      cumulative += fatGrams ?? 0;
      return { date, calories, fatGrams, cumulativeFatGrams: cumulative };
    });
  }, [rangeEntries, rangeDays, rangeStart]);
  const fatTotal = chartData.length ? chartData[chartData.length - 1].cumulativeFatGrams : 0;

  const dayTotal = dayEntries.reduce((s, e) => s + e.calories, 0);
  const dayFat = dayEntries.length > 0 ? fatChangeGrams(dayTotal) : null;
  const recordedDays = chartData.filter((d) => d.calories > 0);
  const average = recordedDays.length
    ? Math.round(recordedDays.reduce((s, d) => s + d.calories, 0) / recordedDays.length)
    : 0;

  const resetForm = () => {
    setEditing(null);
    setName("");
    setCalories("");
    setEstimateNote("");
  };

  // Ask Claude for this item's calories and put the result in the kcal field
  // (the user can still change it before saving).
  const estimateCalories = async () => {
    if (!name.trim()) return;
    setEstimating(true);
    setEstimateNote("");
    try {
      const res = await authedFetch("/api/calories", {
        method: "POST",
        body: JSON.stringify({ names: [name.trim()] }),
      });
      const json = await res.json().catch(() => ({}));
      const item = json.items?.[0];
      if (!res.ok || item?.calories == null) {
        setEstimateNote(json.error ?? "推定できませんでした");
        return;
      }
      setCalories(String(item.calories));
      setEstimateNote(`AI推定: ${item.portion ? `${item.portion}として ` : ""}${formatKcal(item.calories)}`);
    } catch (e) {
      console.error(e);
      setEstimateNote("推定できませんでした");
    } finally {
      setEstimating(false);
    }
  };

  const changeDate = (date: string) => {
    if (!date) return;
    setSelectedDate(date);
    resetForm();
  };

  const startEdit = (entry: CalorieEntry) => {
    setEditing(entry);
    setName(entry.name);
    setCalories(String(entry.calories));
    setEstimateNote("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = JSON.stringify({
        eaten_on: editing?.eaten_on ?? selectedDate,
        name,
        calories: Number(calories),
      });
      const res = editing
        ? await authedFetch(`/api/entries/${editing.id}`, { method: "PUT", body })
        : await authedFetch("/api/entries", { method: "POST", body });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(`保存に失敗しました: ${err.error ?? res.statusText}`);
        return;
      }
      resetForm();
      await fetchEntries();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entry: CalorieEntry) => {
    if (!confirm(`「${entry.name}」を削除しますか？`)) return;
    const res = await authedFetch(`/api/entries/${entry.id}`, { method: "DELETE" });
    if (!res.ok) {
      alert("削除に失敗しました");
      return;
    }
    if (editing?.id === entry.id) resetForm();
    await fetchEntries();
  };

  const handleLogout = async () => {
    await getSupabaseClient().auth.signOut();
    router.replace("/login");
  };

  if (!authChecked) return null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/20">
      <header className="border-b bg-background/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-primary flex items-center justify-center">
              <Flame className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight">カロリー記録</h1>
              <p className="text-xs text-muted-foreground">Calorie Tracker</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            <LogOut className="h-4 w-4 mr-1" />
            ログアウト
          </Button>
        </div>
        <nav className="max-w-3xl mx-auto px-4 flex gap-1" aria-label="画面の切り替え">
          {(
            [
              ["main", "記録"],
              ["ranking", "ランキング"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                "px-4 py-2 text-sm border-b-2 -mb-px",
                tab === key
                  ? "border-primary text-foreground font-medium"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {tab === "ranking" && (
        <main className="max-w-3xl mx-auto px-4 py-6 space-y-6">
          <FoodRanking
            foods={frequent}
            loading={loading}
            onPick={(food) => {
              setEditing(null);
              setName(food.name);
              setCalories(String(food.calories));
              setEstimateNote("");
              setTab("main");
              window.scrollTo({ top: 0 });
            }}
          />
          <DuplicateMerge onMerged={fetchEntries} />
        </main>
      )}

      <main className={cn("max-w-3xl mx-auto px-4 py-6 space-y-6", tab !== "main" && "hidden")}>
        {/* Day entries */}
        <Card>
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between gap-2">
              <Button variant="outline" size="icon" onClick={() => changeDate(addDays(selectedDate, -1))} aria-label="前の日">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="flex flex-col items-center gap-1 min-w-0">
                <CardTitle className="text-base">{formatDateLabel(selectedDate)}</CardTitle>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => changeDate(e.target.value)}
                    className="text-xs bg-transparent text-muted-foreground [color-scheme:light_dark]"
                    aria-label="日付を選択"
                  />
                  {selectedDate !== today && (
                    <button className="text-xs text-primary hover:underline" onClick={() => changeDate(today)}>
                      今日
                    </button>
                  )}
                </div>
              </div>
              <Button variant="outline" size="icon" onClick={() => changeDate(addDays(selectedDate, 1))} aria-label="次の日">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-muted px-4 py-3 flex items-baseline justify-between">
              <span className="text-sm text-muted-foreground">合計</span>
              <span className="text-2xl font-bold tabular-nums">{formatKcal(dayTotal)}</span>
            </div>

            {dayFat !== null && (
              <div className="flex items-center justify-between gap-2 px-4 -mt-2">
                <div className="min-w-0">
                  <p className="text-sm text-muted-foreground">脂肪の増減（推定）</p>
                  <p className="text-xs text-muted-foreground">
                    基準 {formatKcal(BASELINE_KCAL)} 比 {dayTotal - BASELINE_KCAL >= 0 ? "+" : "−"}
                    {formatKcal(Math.abs(dayTotal - BASELINE_KCAL))}
                  </p>
                </div>
                <span
                  className={cn(
                    "text-lg font-semibold tabular-nums whitespace-nowrap",
                    dayFat > 0 ? "text-orange-600 dark:text-orange-400" : "text-emerald-600 dark:text-emerald-400"
                  )}
                >
                  {formatFatGrams(dayFat)}
                </span>
              </div>
            )}

            <NutrientEstimate date={selectedDate} entries={dayEntries} onSaved={fetchEntries} />

            {dayEntries.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                {loading ? "読み込み中..." : "まだ記録がありません"}
              </p>
            ) : (
              <ul className="divide-y">
                {dayEntries.map((entry) => (
                  <li
                    key={entry.id}
                    className={cn("flex items-center gap-2 py-2", editing?.id === entry.id && "bg-muted/60 rounded-md px-2")}
                  >
                    <span className="flex-1 min-w-0 truncate">{entry.name}</span>
                    <span className="flex flex-col items-end leading-tight">
                      <span className="tabular-nums text-sm font-medium">{formatKcal(entry.calories)}</span>
                      {(entry.protein_g != null || entry.vitamin_d_ug != null) && (
                        <span className="tabular-nums text-xs text-muted-foreground">
                          {[
                            entry.protein_g != null && `P ${formatGrams(Number(entry.protein_g))}`,
                            entry.vitamin_d_ug != null && `D ${formatMicrograms(Number(entry.vitamin_d_ug))}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </span>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => startEdit(entry)} aria-label="編集">
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(entry)} aria-label="削除">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t pt-4">
              <PhotoEstimate date={selectedDate} onSaved={fetchEntries} />
            </div>

            <form onSubmit={handleSubmit} className="border-t pt-4 space-y-3">
              <p className="text-sm font-medium">{editing ? "記録を編集" : "記録を追加"}</p>
              {frequent.length > 0 && (
                <div className="space-y-1.5">
                  <Label htmlFor="frequent">よく食べるもの</Label>
                  <select
                    id="frequent"
                    value=""
                    onChange={(e) => {
                      const food = frequent[Number(e.target.value)];
                      if (!food) return;
                      setName(food.name);
                      setCalories(String(food.calories));
                      setEstimateNote("");
                    }}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">選ぶと下に入力されます</option>
                    {frequent.slice(0, DROPDOWN_COUNT).map((food, i) => (
                      <option key={food.name} value={i}>
                        {food.name}（{formatKcal(food.calories)}・{food.count}回）
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="name">食べたもの</Label>
                  <FoodNameInput
                    id="name"
                    value={name}
                    onChange={(value) => {
                      setName(value);
                      setEstimateNote("");
                    }}
                    onPick={(food) => {
                      setName(food.name);
                      setCalories(String(food.calories));
                      setEstimateNote("");
                    }}
                    foods={allFoods}
                    placeholder="例: 牛丼 並盛"
                  />
                </div>
                <div className="sm:w-48 space-y-1.5">
                  <Label htmlFor="calories">カロリー (kcal)</Label>
                  <div className="flex gap-2">
                    <Input
                      id="calories"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100000}
                      step={1}
                      value={calories}
                      onChange={(e) => setCalories(e.target.value)}
                      required
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="shrink-0 px-3"
                      onClick={estimateCalories}
                      disabled={!name.trim() || estimating}
                      title="品名からカロリーを AI で推定"
                    >
                      {estimating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                      <span className="ml-1">推定</span>
                    </Button>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={saving} className="flex-1 sm:flex-none">
                    {editing ? (
                      "更新"
                    ) : (
                      <>
                        <Plus className="h-4 w-4 mr-1" />
                        追加
                      </>
                    )}
                  </Button>
                  {editing && (
                    <Button type="button" variant="outline" size="icon" onClick={resetForm} aria-label="編集をやめる">
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
              {estimateNote && <p className="text-xs text-muted-foreground">{estimateNote}</p>}
            </form>
          </CardContent>
        </Card>

        {/* Chart */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">カロリーと脂肪の増減</CardTitle>
              <div className="flex shrink-0 rounded-md border p-0.5">
                {RANGES.map((r) => (
                  <button
                    key={r}
                    onClick={() => setRange(r)}
                    className={cn(
                      "px-2.5 py-1 text-xs rounded whitespace-nowrap",
                      range === r ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
                    )}
                  >
                    {rangeLabel(r)}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <div className="rounded-md bg-muted px-3 py-2">
                <p className="text-xs text-muted-foreground">記録日の平均</p>
                <p className="font-semibold tabular-nums">{formatKcal(average)}</p>
              </div>
              <div className="rounded-md bg-muted px-3 py-2">
                <p className="text-xs text-muted-foreground">{range === "all" ? "全期間" : `直近${range}日`}の脂肪（推定）</p>
                <p
                  className={cn(
                    "font-semibold tabular-nums",
                    fatTotal > 0 ? "text-orange-600 dark:text-orange-400" : "text-emerald-600 dark:text-emerald-400"
                  )}
                >
                  {formatFatKg(fatTotal)}
                </p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <CalorieChart data={chartData} selectedDate={selectedDate} onSelectDate={changeDate} />
            <CardDescription className="text-xs">
              タップでその日を表示。脂肪は1日 {formatKcal(BASELINE_KCAL)} を基準に、脂肪1kg ={" "}
              {formatKcal(KCAL_PER_KG_FAT)} で換算（記録のない日は含めない）。
            </CardDescription>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
