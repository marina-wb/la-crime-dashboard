import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base is the repo name so the build works on GitHub Pages (user.github.io/la-crime-dashboard/)
export default defineConfig({
  base: process.env.VITE_BASE ?? "/la-crime-dashboard/",
  plugins: [react()],
});
