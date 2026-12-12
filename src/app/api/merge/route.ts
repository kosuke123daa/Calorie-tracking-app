import { NextRequest, NextResponse } from "next/server";
import { ENTRIES_TABLE, getRequestUser, getSupabaseServiceClient } from "@/lib/supabase";

// POST /api/merge { names: string[], to: string } -> { updated }
// Renames every one of the user's entries named any of `names` to `to`.
// Calories and nutrient estimates of each entry are kept as they are.
export async function POST(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { names?: unknown; to?: unknown } | null;
  const names = Array.isArray(body?.names)
    ? [...new Set(body.names.filter((n): n is string => typeof n === "string").map((n) => n.trim()))].filter(Boolean)
    : [];
  const to = typeof body?.to === "string" ? body.to.trim() : "";

  if (names.length === 0 || names.length > 50) {
    return NextResponse.json({ error: "統合する品名を指定してください" }, { status: 400 });
  }
  if (!to || to.length > 200) {
    return NextResponse.json({ error: "統合後の名前は1〜200文字で指定してください" }, { status: 400 });
  }

  const { data, error } = await getSupabaseServiceClient()
    .from(ENTRIES_TABLE)
    .update({ name: to, updated_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .in("name", names)
    .select("id");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ updated: data.length });
}
