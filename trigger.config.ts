import { ffmpeg } from "@trigger.dev/build/extensions/core";
import { defineConfig } from "@trigger.dev/sdk";

export default defineConfig({
  project: "proj_qazfniqlmbbprkubfrfi",
  dirs: ["./src/trigger"],
  // Max compute time per run, in seconds.
  maxDuration: 3600,
  // `join-film` cuts films together with it. In development it is the one on
  // your own machine.
  build: { extensions: [ffmpeg()] },
  retries: {
    enabledInDev: false,
    default: {
      maxAttempts: 3,
      minTimeoutInMs: 1000,
      maxTimeoutInMs: 10000,
      factor: 2,
      randomize: true,
    },
  },
});
