import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// `npm run dev` is also how the game gets played, and React's debug build makes every refresh about twice as slow.
// Set REACT_DEBUG=1 to get the debug build with its warnings and hot component reloads back.
if (!process.env.REACT_DEBUG && !process.env.VITEST) process.env.NODE_ENV = "production";

export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { port: 5210 },
  test: { include: ["src/**/*.test.ts"], testTimeout: 60000 },
});
