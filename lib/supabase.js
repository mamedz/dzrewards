
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Preview builds intentionally use a non-production endpoint and cannot authenticate.
export const isPreviewAuthDisabled = !supabaseUrl || supabaseUrl.includes("preview.invalid") || !supabaseKey || supabaseKey === "PREVIEW_DISABLED_NO_PRODUCTION_ACCESS";

export const supabase = createClient(
  supabaseUrl,
  supabaseKey
);
