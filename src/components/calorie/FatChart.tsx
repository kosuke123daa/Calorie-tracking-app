"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDateLabel, formatFatGrams, formatFatKg } from "@/lib/utils";

export interface FatPoint {
  date: string; // YYYY-MM-DD
  dayGrams: number | null; // that day's change; null = no record
  cumulativeGrams: number;
}

interface Props {
  data: FatPoint[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
}

const shortLabel = (key: string) => {
  const [, m, d] = key.split("-").map(Number);
  return `${m}/${d}`;
};

function FatTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: FatPoint }> }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border bg-background p-3 shadow-lg text-sm">
      <p className="font-semibold">{formatDateLabel(point.date)}</p>
      <p>累計: {formatFatKg(point.cumulativeGrams)}</p>
      <p className="text-muted-foreground">
        この日: {point.dayGrams === null ? "記録なし" : formatFatGrams(point.dayGrams)}
      </p>
    </div>
  );
}

export function FatChart({ data, selectedDate, onSelectDate }: Props) {
  // Grams for small swings, kg once the line moves a kilo or more.
  const inKg = data.some((d) => Math.abs(d.cumulativeGrams) >= 1000);
  const tick = (g: number) => (inKg ? `${(g / 1000).toFixed(1)}kg` : `${Math.round(g)}g`);

  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart
        data={data}
        margin={{ top: 5, right: 5, left: 0, bottom: 5 }}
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
          width={48}
          tickFormatter={tick}
          tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
        />
        <ReferenceLine y={0} stroke="var(--color-muted-foreground)" />
        {selectedDate && <ReferenceLine x={selectedDate} stroke="var(--color-primary)" strokeOpacity={0.4} />}
        <Tooltip content={<FatTooltip />} />
        <Line
          type="linear"
          dataKey="cumulativeGrams"
          stroke="var(--color-primary)"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
