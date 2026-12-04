import { createClient, SupabaseClient, User } from "@supabase/supabase-js";

export const ENTRIES_TABLE = "calorie_app_entries";

export const BASE_COLUMNS = ["id", "eaten_on", "name", "calories", "created_at", "updated_at"];
/** Estimated nutrients, added by later migrations (002: protein_g, 003: vitamin_d_ug). */
export const NUTRIENT_COLUMNS = ["protein_g", "vitamin_d_ug"] as const;
export type NutrientColumn = (typeof NUTRIENT_COLUMNS)[number];

/** The nutrient column a failed query complained about, if its migration hasn't been run yet. */
export function missingNutrientColumn(error: { message: string } | null): NutrientColumn | null {
  if (!error) return null;
  return NUTRIENT_COLUMNS.find((c) => error.message.includes(c)) ?? null;
}

/**
 * Runs a query that uses the nutrient columns. If the database rejects one
 * because its migration hasn't been applied, that column is dropped and the
 * query retried, so the rest of the app keeps working.
 */
export async function withNutrientColumns<T>(
  run: (columns: NutrientColumn[]) => PromiseLike<{ data: T; error: { message: string } | null }>
) {
  const columns: NutrientColumn[] = [...NUTRIENT_COLUMNS];
  for (;;) {
    const result = await run(columns);
    const missing = missingNutrientColumn(result.error);
    if (!missing || !columns.includes(missing)) return result;
    columns.splice(columns.indexOf(missing), 1);
  }
}

let client: SupabaseClient | null = null;
let serviceClient: SupabaseClient | null = null;

/** Browser client (anon key) — used only for Supabase Auth. */
export function getSupabaseClient() {
  if (client) return client;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase environment variables are not set");
  }

  client = createClient(supabaseUrl, supabaseAnonKey);
  return client;
}

/** Server-side only: bypasses RLS using the service role key */
export function getSupabaseServiceClient() {
  if (serviceClient) return serviceClient;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase service role environment variables are not set");
  }

  serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return serviceClient;
}

/** Server-side: resolves the signed-in user from the request's Bearer token. */
export async function getRequestUser(request: Request): Promise<User | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;

  const { data, error } = await getSupabaseServiceClient().auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}
