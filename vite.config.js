import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [vue()],

  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },

  server: {
    port: 5174,
  },

  // Tests de montage : un build qui réussit ne garantit pas que l'application
  // s'affiche. jsdom permet de le vérifier sans navigateur.
  test: {
    environment: "jsdom",
    include: ["test/**/*.test.js"],
    restoreMocks: true,
    // Les fichiers de `public/` sont servis tels quels en vrai ; en test, il
    // faut les pointer explicitement.
    alias: {
      "/logo.svg": fileURLToPath(new URL("./public/logo.svg", import.meta.url)),
      "/screen.png": fileURLToPath(new URL("./public/screen.png", import.meta.url)),
    },
  },

  build: {
    // Deux pages : l'administration et le lecteur. Le lecteur ne charge ainsi
    // ni Bulma, ni l'éditeur de texte, ni les vues d'administration.
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL("./index.html", import.meta.url)),
        visionner: fileURLToPath(new URL("./visionner.html", import.meta.url)),
      },
      output: {
        // Le hash est dans le NOM : une URL ne change jamais de contenu, donc le
        // cache d'un an est sûr, y compris pour les imports entre morceaux (un
        // `?v=` sur la page ne s'applique pas à ces imports).
        entryFileNames: "assets/[name]-[hash].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash].[ext]",
        // Sans cela, le morceau partagé hérite du nom d'un module quelconque
        // qu'il contient (« realtime.js » pour le moteur de Vue…).
        manualChunks(id) {
          if (id.includes("node_modules/quill")) return "quill";
          if (id.includes("node_modules/bulma")) return "bulma";
          if (id.includes("node_modules")) return "vendor";
          return null;
        },
      },
    },
  },
});
