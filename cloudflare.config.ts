import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig(({ isPreview }) => ({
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
      // Preview builds must never point at the production Supabase project.
      NEXT_PUBLIC_SUPABASE_URL: bindings.text(
        isPreview
          ? "https://preview.invalid"
          : "https://bdjoazifaibfgzxyvwva.supabase.co",
      ),
      // Keep privileged integrations disabled in previews until isolated
      // test credentials and a separate test database are provisioned.
      ...(isPreview
        ? {}
        : {
            SUPABASE_SERVICE_ROLE_KEY: bindings.secret(),
            OFFERWALL_SECRET_KEY: bindings.secret(),
          }),
    },
  }),
}));
