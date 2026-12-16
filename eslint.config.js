const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const eslintPluginPrettierRecommended = require("eslint-plugin-prettier/recommended");

module.exports = defineConfig([
  expoConfig,
  eslintPluginPrettierRecommended,
  {
    ignores: ["dist/*", "assets/map/leaflet.js"],
    rules: {
      "react/no-unescaped-entities": "off",
      // The app intentionally loads data in mount effects; keep this as a hint.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
]);
