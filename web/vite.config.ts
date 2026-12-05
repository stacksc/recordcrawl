import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The server fills the __PLACEHOLDERS__ in index.html per request; in `npm run dev` fill them with defaults.
const devPlaceholders = {
  name: "dev-placeholders",
  apply: "serve" as const,
  transformIndexHtml: (h: string) =>
    h.replaceAll("__TITLE__", "RecordCrawl (dev)").replaceAll("__DESC__", "RecordCrawl dev server").replaceAll("__URL__", "http://localhost:5173/").replaceAll("__SITE__", ""),
};

export default defineConfig({
  plugins: [react(), tailwindcss(), devPlaceholders],
  server: { proxy: { "/api": "http://localhost:8000" } },
});
