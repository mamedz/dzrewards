import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "dzrewards",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-27",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      NEXT_PUBLIC_SUPABASE_URL: bindings.text("https://gihqteuezcehflcvjwaf.supabase.co"),
      SUPABASE_SERVICE_ROLE_KEY: bindings.secret(),
      OFFERWALL_SECRET_KEY: bindings.secret(),
    },
  }),
});
