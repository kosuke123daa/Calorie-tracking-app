import { NextRequest, NextResponse } from "next/server";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { getRequestUser } from "@/lib/supabase";
import {
  anthropicErrorResponse,
  CLAUDE_MODEL,
  FALLBACK_OPTIONS,
  getAnthropicClient,
  missingKeyResponse,
} from "@/lib/anthropic";

export const maxDuration = 60;

const CaloriesSchema = z.object({
  items: z.array(
    z.object({
      index: z.number().describe("入力で渡された項目の番号"),
      portion: z.string().describe("前提にした量（例: 茶碗1杯 約150g）"),
      calories: z.number().describe("推定カロリー（kcal、整数）"),
    })
  ),
});

const SYSTEM_PROMPT = `あなたは管理栄養士です。食べたものの名前から、カロリーを推定します。

- 名前に量や大きさ（大盛り、2個、500ml など）が書かれていればそれに従い、なければ日本で一般的な1人前を前提にしてください。
- 前提にした量を portion に簡潔に書き、calories にその量の推定 kcal を整数で入れてください。
- 入力のすべての番号について、1件ずつ結果を返してください。`;

// POST /api/calories { names: string[] } -> { items: [{ name, portion, calories }] }
// Estimates calories from food names. Nothing is saved.
export async function POST(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const noKey = missingKeyResponse();
  if (noKey) return noKey;

  const body = (await request.json().catch(() => null)) as { names?: unknown } | null;
  const names = Array.isArray(body?.names)
    ? body.names.filter((n): n is string => typeof n === "string").map((n) => n.trim())
    : [];
  if (names.length === 0 || names.length > 30 || names.some((n) => !n || n.length > 200)) {
    return NextResponse.json({ error: "品名を1〜30件指定してください" }, { status: 400 });
  }

  const list = names.map((n, i) => `${i + 1}. ${n}`).join("\n");

  try {
    const response = await getAnthropicClient().beta.messages.parse({
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      output_config: {
        effort: "low",
        format: betaZodOutputFormat(CaloriesSchema),
      },
      ...FALLBACK_OPTIONS,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: `食べたもの:\n${list}` }],
    });

    if (response.stop_reason === "refusal") {
      return NextResponse.json({ error: "推定できませんでした" }, { status: 422 });
    }
    if (!response.parsed_output) {
      return NextResponse.json({ error: "推定結果を読み取れませんでした" }, { status: 502 });
    }

    const byIndex = new Map(response.parsed_output.items.map((i) => [i.index, i]));
    const items = names.map((name, i) => {
      const hit = byIndex.get(i + 1);
      return hit
        ? { name, portion: hit.portion.trim(), calories: Math.max(0, Math.min(100000, Math.round(hit.calories))) }
        : { name, portion: "", calories: null };
    });

    return NextResponse.json({ items });
  } catch (error) {
    return anthropicErrorResponse(error, "カロリーの推定に失敗しました");
  }
}
