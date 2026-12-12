import { NextRequest, NextResponse } from "next/server";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { getRequestUser } from "@/lib/supabase";
import { summarizeFoodNames } from "@/lib/foodNames";
import {
  anthropicErrorResponse,
  CLAUDE_MODEL,
  FALLBACK_OPTIONS,
  getAnthropicClient,
  missingKeyResponse,
} from "@/lib/anthropic";

export const maxDuration = 60;

const MAX_NAMES = 1000;

const GroupsSchema = z.object({
  groups: z.array(
    z.object({
      ids: z.array(z.number()).describe("同じ食べ物だと思われる品名の番号（2つ以上）"),
      suggested_name: z.string().describe("統合後の名前の候補（一般的で分かりやすい表記）"),
    })
  ),
});

const SYSTEM_PROMPT = `あなたは食事記録の整理を手伝います。品名の一覧から、表記ゆれで「同じ食べ物・同じ量」を指していると思われるものをグループにまとめます。

- まとめる例: 「牛丼並盛」と「牛丼 並盛」と「牛丼（並）」、「ゆでたまご」と「ゆで卵」、「コーヒー」と「珈琲」
- まとめない例: 「牛丼 並盛」と「牛丼 大盛」（量が違う）、「おにぎり 鮭」と「おにぎり 梅」（中身が違う）、「ラーメン」と「味噌ラーメン」（種類が違う可能性がある）
- 迷うものはまとめないでください。確信が持てるものだけにしてください。
- 1つのグループには2つ以上の番号を入れ、同じ番号を複数のグループに入れないでください。
- suggested_name には、グループ内の表記から一番分かりやすいものを選ぶか、整えた表記を入れてください。
- 該当がなければ groups は空にしてください。`;

// POST /api/duplicates -> { groups: [{ suggestedName, foods: [{ name, count, calories }] }] }
// Asks Claude which of the user's food names look like the same food. Nothing is changed.
export async function POST(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const noKey = missingKeyResponse();
  if (noKey) return noKey;

  const summary = await summarizeFoodNames(user.id);
  if ("error" in summary) return NextResponse.json({ error: summary.error }, { status: 500 });

  // Most frequent names first, so the cap (if ever hit) drops rare one-offs.
  const foods = summary.foods.slice(0, MAX_NAMES);
  if (foods.length < 2) return NextResponse.json({ groups: [] });

  const list = foods.map((f, i) => `${i + 1}. ${f.name}（${f.calories} kcal）`).join("\n");

  try {
    const response = await getAnthropicClient().beta.messages.parse({
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      output_config: {
        effort: "medium",
        format: betaZodOutputFormat(GroupsSchema),
      },
      ...FALLBACK_OPTIONS,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: `品名の一覧:\n${list}` }],
    });

    if (response.stop_reason === "refusal") {
      return NextResponse.json({ error: "候補を探せませんでした" }, { status: 422 });
    }
    if (!response.parsed_output) {
      return NextResponse.json({ error: "結果を読み取れませんでした" }, { status: 502 });
    }

    // Keep only valid, non-overlapping groups of 2+ known names.
    const used = new Set<number>();
    const groups = [];
    for (const g of response.parsed_output.groups) {
      const ids = [...new Set(g.ids)].filter((id) => id >= 1 && id <= foods.length && !used.has(id));
      if (ids.length < 2) continue;
      ids.forEach((id) => used.add(id));
      const members = ids.map((id) => foods[id - 1]).sort((a, b) => b.count - a.count);
      groups.push({
        suggestedName: g.suggested_name.trim().slice(0, 200) || members[0].name,
        foods: members.map(({ name, count, calories }) => ({ name, count, calories })),
      });
    }

    return NextResponse.json({ groups });
  } catch (error) {
    return anthropicErrorResponse(error, "候補の検索に失敗しました");
  }
}
