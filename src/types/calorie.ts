export interface CalorieEntry {
  id: number;
  eaten_on: string; // YYYY-MM-DD
  name: string;
  calories: number;
  protein_g?: number | null; // estimated protein (g); null = not estimated
  vitamin_d_ug?: number | null; // estimated vitamin D (µg); null = not estimated
  created_at?: string;
  updated_at?: string;
}

export type CalorieEntryInput = Pick<CalorieEntry, "eaten_on" | "name" | "calories">;

/** A food from the "most often eaten" ranking (/api/stats). */
export interface FrequentFood {
  name: string;
  calories: number; // calories used the last time it was entered
  count: number;
  lastDate: string; // YYYY-MM-DD
}
