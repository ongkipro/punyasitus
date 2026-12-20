import cloudflare from "@astrojs/cloudflare";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

/**
 * Mounts isolated TASK-032 design fixtures strictly in `astro dev` so
 * production builds (`astro build`) never emit or bundle fixture routes.
 */
function devDesignFixturesIntegration() {
  return {
    name: "punyasitus-dev-design-fixtures",
    hooks: {
      "astro:config:setup": ({ command, injectRoute }) => {
        if (command === "dev") {
          injectRoute({
            pattern: "/_dev/design-fixtures",
            entrypoint: "./src/dev/design-fixtures/index.astro",
          });
          injectRoute({
            pattern: "/_dev/design-fixtures/[surface]",
            entrypoint: "./src/dev/design-fixtures/[surface].astro",
          });
        }
      },
    },
  };
}

export default defineConfig({
  output: "server",
  session: false,
  devToolbar: {
    enabled:
      process.env.CI !== "true" &&
      process.env.PUNYASITUS_DISABLE_DEV_TOOLBAR !== "1",
  },
  adapter: cloudflare({
    imageService: "cloudflare-binding",
    imagesBindingName: "IMAGES",
    configPath: "./wrangler.jsonc",
    remoteBindings: false,
    persistState: {
      path: "./.wrangler/state",
    },
  }),
  integrations: [react(), devDesignFixturesIntegration()],
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      dedupe: ["react", "react-dom"],
    },
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "lucide-react",
        "@base-ui/react/alert-dialog",
        "@base-ui/react/avatar",
        "@base-ui/react/button",
        "@base-ui/react/checkbox",
        "@base-ui/react/collapsible",
        "@base-ui/react/dialog",
        "@base-ui/react/menu",
        "@base-ui/react/popover",
        "@base-ui/react/select",
        "@base-ui/react/separator",
        "@base-ui/react/tabs",
        "@base-ui/react/tooltip",
        "@base-ui/react/input",
        "@base-ui/react/merge-props",
        "@base-ui/react/switch",
        "@base-ui/react/use-render",
        "@tiptap/extension-image",
        "@tiptap/extension-link",
        "@tiptap/extension-table",
        "@tiptap/react",
        "@tiptap/starter-kit",
        "class-variance-authority",
        "clsx",
        "@punyasitus/core > pdf-lib",
        "tailwind-merge",
        "@punyasitus/core > zod",
      ],
    },
    // Pre-bundle server-only deps for the workerd SSR environment up front. Lazy discovery
    // reloads the dev server mid-request and renders with a second React copy
    // ("Cannot read properties of null (reading 'useState')").
    environments: {
      ssr: {
        optimizeDeps: {
          include: [
            "@astrojs/cloudflare/handler",
            "@base-ui/react/alert-dialog",
            "@base-ui/react/avatar",
            "@base-ui/react/button",
            "@base-ui/react/checkbox",
            "@base-ui/react/collapsible",
            "@base-ui/react/dialog",
            "@base-ui/react/input",
            "@base-ui/react/menu",
            "@base-ui/react/merge-props",
            "@base-ui/react/popover",
            "@base-ui/react/select",
            "@base-ui/react/separator",
            "@base-ui/react/switch",
            "@base-ui/react/tabs",
            "@base-ui/react/tooltip",
            "@base-ui/react/use-render",
            "@punyasitus/auth > better-auth",
            "@punyasitus/auth > better-auth/adapters/drizzle",
            "@punyasitus/auth > better-auth/api",
            "@punyasitus/auth > better-auth/crypto",
            "@punyasitus/auth > better-auth/plugins/access",
            "@punyasitus/auth > better-auth/plugins/organization",
            "@punyasitus/auth > better-auth/plugins/organization/access",
            "@punyasitus/auth > better-auth/plugins/two-factor",
            "drizzle-orm",
            "drizzle-orm/d1",
            "drizzle-orm/sqlite-core",
          ],
        },
      },
    },
    server: {
      allowedHosts:
        process.env.PUNYASITUS_ALLOW_DEV_HOSTS === "1"
          ? true
          : ["punyasitus.com", ".punyasitus.com", ".situsku.click"],
    },
  },
});
