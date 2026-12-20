import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/supabase";
import { summarizeFoodNames } from "@/lib/foodNames";

const TOP_COUNT = 50; // ranking tab shows 50; the input dropdown uses the top 20

// GET /api/stats -> { firstDate, frequent: [{ name, calories, count, lastDate }], foods: [...same, all names] }
// firstDate: the user's earliest record (for the "all time" chart range).
// frequent: the foods entered most often, with the calories used the last time.
export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const summary = await summarizeFoodNames(user.id);
  if ("error" in summary) return NextResponse.json({ error: summary.error }, { status: 500 });

  return NextResponse.json({
    firstDate: summary.firstDate,
    frequent: summary.foods.slice(0, TOP_COUNT),
    // Every distinct food name (most frequent first), for search-as-you-type in the input form.
    foods: summary.foods,
  });
}
