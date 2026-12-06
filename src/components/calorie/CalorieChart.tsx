"use client";

import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BASELINE_KCAL, formatDateLabel, formatFatGrams, formatFatKg, formatKcal } from "@/lib/utils";

export interface DailyPoint {
  date: string; // YYYY-MM-DD
  calories: number;
  fatGrams: number | null; // that day's estimated fat change; null = no record
  cumulativeFatGrams: number; // running total over the chart range
}

interface Props {
  data: DailyPoint[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
}

const FAT_COLOR = "#0ea5e9"; // sky-500: readable next to the orange bars in light and dark

const shortLabel = (key: string) => {
  const [, m, d] = key.split("-").map(Number);
  return `${m}/${d}`;
};

function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: DailyPoint }> }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border bg-background p-3 shadow-lg text-sm space-y-0.5">
      <p className="font-semibold">{formatDateLabel(point.date)}</p>
      <p className="text-primary">{point.calories > 0 ? formatKcal(point.calories) : "記録なし"}</p>
      {point.fatGrams !== null && <p className="text-muted-foreground">脂肪 {formatFatGrams(point.fatGrams)}</p>}
      <p style={{ color: FAT_COLOR }}>累計 {formatFatKg(point.cumulativeFatGrams)}</p>
    </div>
  );
}

export function CalorieChart({ data, selectedDate, onSelectDate }: Props) {
  // Grams for small swings, kg once the cumulative line moves a kilo or more.
  const inKg = data.some((d) => Math.abs(d.cumulativeFatGrams) >= 1000);
  const fatTick = (g: number) => (inKg ? `${(g / 1000).toFixed(1)}kg` : `${Math.round(g)}g`);

  return (
    <div>
      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart
          data={data}
          margin={{ top: 5, right: 0, left: 0, bottom: 5 }}
          className="cursor-pointer"
          onClick={(state) => {
            const index = Number((state as { activeTooltipIndex?: number | string }).activeTooltipIndex);
            const date = data[index]?.date;
            if (date) onSelectDate(date);
          }}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
          <XAxis
            dataKey="date"
            tickFormatter={shortLabel}
            tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
            minTickGap={12}
          />
          <YAxis
            yAxisId="kcal"
            width={44}
            domain={[0, (max: number) => Math.ceil((Math.max(max, BASELINE_KCAL) * 1.1) / 500) * 500]}
            tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
          />
          <YAxis
            yAxisId="fat"
            orientation="right"
            width={48}
            tickFormatter={fatTick}
            tick={{ fontSize: 11, fill: FAT_COLOR }}
          />
          <ReferenceLine
            yAxisId="kcal"
            y={BASELINE_KCAL}
            stroke="var(--color-muted-foreground)"
            strokeDasharray="4 4"
          />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--color-muted)" }} />
          <Bar yAxisId="kcal" dataKey="calories" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {data.map((d) => (
              <Cell key={d.date} fill="var(--color-primary)" fillOpacity={d.date === selectedDate ? 0.9 : 0.35} />
            ))}
          </Bar>
          <Line
            yAxisId="fat"
            type="linear"
            dataKey="cumulativeFatGrams"
            stroke={FAT_COLOR}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-primary/60" />
          摂取カロリー（左）
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-0 w-4 border-t border-dashed border-muted-foreground" />
          基準 {formatKcal(BASELINE_KCAL)}
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-0.5 w-4" style={{ backgroundColor: FAT_COLOR }} />
          脂肪の増減 累計（右）
        </span>
      </div>
    </div>
  );
}
