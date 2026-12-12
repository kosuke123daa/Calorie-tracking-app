import { NextRequest, NextResponse } from "next/server";
import { ENTRIES_TABLE, getRequestUser, getSupabaseServiceClient } from "@/lib/supabase";

const PAGE_SIZE = 1000; // PostgREST returns at most 1000 rows per request by default
const TOP_COUNT = 50; // ranking tab shows 50; the input dropdown uses the top 20

interface Row {
  name: string;
  calories: number;
  eaten_on: string;
}

// GET /api/stats -> { firstDate, frequent: [{ name, calories, count, lastDate }] }
// firstDate: the user's earliest record (for the "all time" chart range).
// frequent: the foods entered most often, with the calories used the last time.
export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = getSupabaseServiceClient();
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(ENTRIES_TABLE)
      .select("name, calories, eaten_on")
      .eq("user_id", user.id)
      .order("eaten_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }

  // Rows are newest first, so the first row seen for a name holds its latest calories.
  const byName = new Map<string, { name: string; calories: number; count: number; lastDate: string }>();
  for (const row of rows) {
    const key = row.name.trim();
    const hit = byName.get(key);
    if (hit) hit.count += 1;
    else byName.set(key, { name: key, calories: row.calories, count: 1, lastDate: row.eaten_on });
  }

  const frequent = [...byName.values()]
    .sort((a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate))
    .slice(0, TOP_COUNT)
    .map(({ name, calories, count, lastDate }) => ({ name, calories, count, lastDate }));

  return NextResponse.json({
    firstDate: rows.length ? rows[rows.length - 1].eaten_on : null,
    frequent,
  });
}
