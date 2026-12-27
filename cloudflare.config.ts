// Cloudflare Workers production deployment is built and deployed with Vinext.
// The Workers Builds deploy command invokes the Vinext build pipeline.
import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig(({ isPreview }) => ({
  worker: defineWorker({
    name: "dzrewards",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-26",
    workers_dev: false,
    assets: {
      binding: "ASSETS",
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      NEXT_PUBLIC_SUPABASE_URL: bindings.text(
        isPreview
          ? "https://preview.invalid"
          : "https://bdjoazifaibfgzxyvwva.supabase.co",
      ),
      OFFERWALL_PUBLIC_KEY: bindings.text("1c684dc0c6d5576aab3067140ff3fe07"),
      ...(isPreview
        ? {}
        : {
            SUPABASE_SERVICE_ROLE_KEY: bindings.secret(),
            OFFERWALL_SECRET_KEY: bindings.secret(),
          }),
    },
  }),
}));
