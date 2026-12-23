import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";

const isGitHubPages = process.env.GITHUB_PAGES === "1";

export default defineConfig({
  base: process.env.VITE_BASE || "/",
  plugins: isGitHubPages
    ? [react(), tailwindcss()]
    : [react(), tailwindcss(), cloudflare()],
});
