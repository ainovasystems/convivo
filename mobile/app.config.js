/**
 * Configuración de la app. Los identificadores no se pueden cambiar después de
 * publicar en las tiendas. La dirección de la web sale de EXPO_PUBLIC_WEB_URL
 * (ver eas.json) y el proyecto de Expo, de EAS_PROJECT_ID.
 */
const webUrl = process.env.EXPO_PUBLIC_WEB_URL || "https://hommie.es";
const host = new URL(webUrl).host;
const projectId = process.env.EAS_PROJECT_ID;
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;

module.exports = {
  expo: {
    name: "Hommie",
    slug: "hommie",
    scheme: "hommie",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "light",
    ios: {
      bundleIdentifier: "es.hommie.app",
      supportsTablet: false,
      associatedDomains: [`applinks:${host}`],
      config: { usesNonExemptEncryption: false },
      infoPlist: {
        CFBundleDevelopmentRegion: "es",
        NSCameraUsageDescription: "Para hacer fotos de tu piso, de tu perfil o del inventario.",
        NSPhotoLibraryUsageDescription: "Para elegir las fotos que quieras subir a Hommie.",
        NSMicrophoneUsageDescription: "Solo se usa si grabas un vídeo al elegir un archivo.",
      },
    },
    android: {
      package: "es.hommie.app",
      adaptiveIcon: { backgroundColor: "#7b4b2a", foregroundImage: "./assets/adaptive-icon.png" },
      ...(googleServicesFile ? { googleServicesFile } : {}),
      intentFilters: [
        {
          action: "VIEW",
          autoVerify: true,
          data: ["/auth/", "/avisos", "/mensajes", "/anuncios", "/contratos", "/perfil"].map((pathPrefix) => ({ scheme: "https", host, pathPrefix })),
          category: ["BROWSABLE", "DEFAULT"],
        },
      ],
      blockedPermissions: ["android.permission.RECORD_AUDIO", "android.permission.SYSTEM_ALERT_WINDOW"],
    },
    plugins: [
      "expo-status-bar",
      "expo-sharing",
      "expo-web-browser",
      ["expo-splash-screen", { image: "./assets/splash.png", imageWidth: 160, backgroundColor: "#ffffff" }],
      ["expo-notifications", { icon: "./assets/notification.png", color: "#7b4b2a" }],
    ],
    extra: projectId ? { eas: { projectId } } : {},
  },
};
