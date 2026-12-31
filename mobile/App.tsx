import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, BackHandler, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import { BEFORE_LOAD_SCRIPT, deviceScript, parseBridgeMessage } from "./src/bridge";
import { sharePdf, shareTextFile } from "./src/files";
import { linkTarget, urlFromDeepLink, urlFromPath } from "./src/links";
import { getPushToken } from "./src/push";

const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || "https://hommie.es").replace(/\/$/, "");

void SplashScreen.preventAutoHideAsync();

export default function App() {
  const webview = useRef<WebView<object>>(null);
  const canGoBack = useRef(false);
  const pushToken = useRef<string | null>(null);
  const registered = useRef(false);
  const [uri, setUri] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const open = useCallback((url: string | null) => {
    if (!url) return;
    setFailed(false);
    setUri(url);
    webview.current?.injectJavaScript(`location.assign(${JSON.stringify(url)}); true;`);
  }, []);

  // Con qué pantalla se arranca: un aviso tocado, un enlace o la portada.
  useEffect(() => {
    void (async () => {
      const response = await Notifications.getLastNotificationResponseAsync().catch(() => null);
      const fromPush = urlFromPath(response?.notification.request.content.data?.url, WEB_URL);
      const fromLink = urlFromDeepLink(await Linking.getInitialURL(), WEB_URL);
      setUri(fromPush ?? fromLink ?? WEB_URL);
    })();
    const link = Linking.addEventListener("url", ({ url }) => open(urlFromDeepLink(url, WEB_URL)));
    const tap = Notifications.addNotificationResponseReceivedListener((response) =>
      open(urlFromPath(response.notification.request.content.data?.url, WEB_URL)),
    );
    return () => {
      link.remove();
      tap.remove();
    };
  }, [open]);

  // Botón «atrás» de Android: vuelve en la web antes de salir de la app.
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!canGoBack.current) return false;
      webview.current?.goBack();
      return true;
    });
    return () => back.remove();
  }, []);

  const outside = useCallback((url: string) => {
    if (linkTarget(url, WEB_URL) === "browser") void WebBrowser.openBrowserAsync(url);
    else void Linking.openURL(url).catch(() => {});
  }, []);

  const onSession = useCallback(async (loggedIn: boolean) => {
    const platform = Platform.OS === "ios" ? "ios" : "android";
    if (loggedIn && !registered.current) {
      registered.current = true;
      pushToken.current = await getPushToken();
      if (pushToken.current) webview.current?.injectJavaScript(deviceScript("POST", pushToken.current, platform));
    } else if (!loggedIn && registered.current) {
      registered.current = false;
      if (pushToken.current) webview.current?.injectJavaScript(deviceScript("DELETE", pushToken.current, platform));
    }
  }, []);

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      // Solo se hace caso a la web de Hommie (no a una página de pago externa).
      if (urlFromDeepLink(event.nativeEvent.url, WEB_URL) === null) return;
      const message = parseBridgeMessage(event.nativeEvent.data);
      if (!message) return;
      const fail = () => Alert.alert("No se ha podido", "Inténtalo de nuevo.");
      if (message.type === "print") void sharePdf(message.html).catch(fail);
      else if (message.type === "download") void shareTextFile(message.name, message.content).catch(fail);
      else if (message.type === "download-failed") fail();
      else void onSession(message.loggedIn);
    },
    [onSession],
  );

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen}>
        <StatusBar style="dark" />
        {uri ? (
          <WebView<object>
            ref={webview}
            source={{ uri }}
            applicationNameForUserAgent="HommieApp/1.0"
            injectedJavaScriptBeforeContentLoaded={BEFORE_LOAD_SCRIPT}
            onMessage={onMessage}
            originWhitelist={["*"]}
            onShouldStartLoadWithRequest={(request) => {
              // Los marcos internos (p. ej. la verificación del banco) se dejan cargar.
              if (request.isTopFrame === false || linkTarget(request.url, WEB_URL) === "app") return true;
              outside(request.url);
              return false;
            }}
            onOpenWindow={({ nativeEvent }) => {
              const url = nativeEvent.targetUrl;
              if (linkTarget(url, WEB_URL) === "app") open(url);
              else outside(url);
            }}
            onNavigationStateChange={(state) => {
              canGoBack.current = state.canGoBack;
            }}
            onLoadEnd={() => void SplashScreen.hideAsync()}
            onError={() => setFailed(true)}
            onContentProcessDidTerminate={() => webview.current?.reload()}
            onRenderProcessGone={() => webview.current?.reload()}
            allowsBackForwardNavigationGestures
            pullToRefreshEnabled
            decelerationRate="normal"
            style={styles.web}
          />
        ) : null}
        {failed ? (
          <View style={styles.offline}>
            <Text style={styles.title}>Sin conexión</Text>
            <Text style={styles.text}>Comprueba tu internet y vuelve a intentarlo.</Text>
            <Pressable
              accessibilityRole="button"
              style={styles.button}
              onPress={() => {
                setFailed(false);
                webview.current?.reload();
              }}
            >
              <Text style={styles.buttonText}>Reintentar</Text>
            </Pressable>
          </View>
        ) : null}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#ffffff" },
  web: { flex: 1 },
  offline: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", padding: 32, gap: 12, backgroundColor: "#ffffff" },
  title: { fontSize: 22, fontWeight: "800", color: "#2b1d13" },
  text: { fontSize: 16, textAlign: "center", color: "#6b5d52" },
  button: { marginTop: 8, borderRadius: 999, backgroundColor: "#7b4b2a", paddingHorizontal: 28, paddingVertical: 14 },
  buttonText: { color: "#ffffff", fontSize: 16, fontWeight: "700" },
});
