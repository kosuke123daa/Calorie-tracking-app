import { ENTRIES_TABLE, getSupabaseServiceClient } from "@/lib/supabase";

const PAGE_SIZE = 1000; // PostgREST returns at most 1000 rows per request by default

export interface FoodNameSummary {
  name: string;
  calories: number; // calories used the last time it was entered
  count: number;
  lastDate: string; // YYYY-MM-DD
}

/**
 * Every distinct food name the user has entered, with how often and what was
 * entered last time. Also returns the user's first record date.
 * Server-side only.
 */
export async function summarizeFoodNames(
  userId: string
): Promise<{ foods: FoodNameSummary[]; firstDate: string | null } | { error: string }> {
  const supabase = getSupabaseServiceClient();
  const rows: { name: string; calories: number; eaten_on: string }[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(ENTRIES_TABLE)
      .select("name, calories, eaten_on")
      .eq("user_id", userId)
      .order("eaten_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (error) return { error: error.message };
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }

  // Rows are newest first, so the first row seen for a name holds its latest calories.
  const byName = new Map<string, FoodNameSummary>();
  for (const row of rows) {
    const key = row.name.trim();
    const hit = byName.get(key);
    if (hit) hit.count += 1;
    else byName.set(key, { name: key, calories: row.calories, count: 1, lastDate: row.eaten_on });
  }

  return {
    foods: [...byName.values()].sort((a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate)),
    firstDate: rows.length ? rows[rows.length - 1].eaten_on : null,
  };
}
