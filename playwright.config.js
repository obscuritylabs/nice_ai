import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173/nice_ai/";

export default defineConfig({
  testDir: "./tests",
  use: { baseURL },
  webServer: {
    command: "npm run preview -- --base /nice_ai/ --host 127.0.0.1 --port 4173 --strictPort",
    url: baseURL,
  },
});
