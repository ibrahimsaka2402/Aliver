// app.json'u okur; yayın (APK) sürümünde Google Maps anahtarını ortam değişkeninden (.env) ekler.
// Anahtar koda yazılmaz; .env dosyasından okunur.
const fs = require("fs");
const path = require("path");

function readEnvKey(name) {
  if (process.env[name]) return process.env[name].trim();
  try {
    const envPath = path.join(__dirname, ".env");
    const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+)\s*$/);
      if (m && m[1] === name) return m[2].trim().replace(/^["']|["']$/g, "");
    }
  } catch {
    // .env yoksa geç
  }
  return "";
}

module.exports = ({ config }) => {
  const key = readEnvKey("GOOGLE_MAPS_API_KEY");
  if (!key) return config;
  return {
    ...config,
    android: {
      ...config.android,
      config: { ...(config.android && config.android.config), googleMaps: { apiKey: key } },
    },
  };
};
