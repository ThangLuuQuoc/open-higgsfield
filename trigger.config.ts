import { additionalFiles, ffmpeg } from "@trigger.dev/build/extensions/core";
import { defineConfig } from "@trigger.dev/sdk";

export default defineConfig({
  project: "proj_iwvcjtdmaozrtcotcwtt",
  dirs: ["./src/trigger"],
  // Max compute time per run, in seconds.
  maxDuration: 3600,
  build: {
    // Cuts films together and lays sound under videos. In development it is
    // the one on your own machine. The fonts are for captions, the pictures
    // for the ready-made people.
    extensions: [
      ffmpeg(),
      additionalFiles({
        files: ["./assets/fonts/**", "./public/art/cast/**"],
      }),
    ],
    // Has a part for each system, which cannot be put into a bundle.
    external: ["sharp"],
  },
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
