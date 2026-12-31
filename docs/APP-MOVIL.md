# App móvil (Google Play y App Store)

La app (`mobile/`, Expo) muestra la web de Hommie en un navegador interno y añade lo que la web no puede: avisos al
móvil, enlaces que abren la app, PDF y descargas, «sin conexión» y el botón «atrás» de Android. No tiene pantallas ni
reglas de negocio propias: se cambian en la web y llegan solas. Identificador en las dos tiendas: `es.hommie.app`
(no se puede cambiar después de publicar).

## Piezas

| Dónde | Qué |
|---|---|
| `mobile/App.tsx`, `mobile/src/` | la app. `links.ts` decide qué se abre dentro; `bridge.ts`, lo que se inyecta en la web |
| `mobile/app.config.js`, `mobile/eas.json` | nombre, permisos, dirección de la web (`EXPO_PUBLIC_WEB_URL`) y compilaciones |
| `supabase/migrations/20270120000100_push_devices.sql` | móviles de cada persona (RPC `register_push_device`, `unregister_push_device`) |
| `src/app/api/push/device` | alta y baja del móvil, con la sesión de la web |
| `src/app/api/push/send` | la llama Supabase al crear un aviso o un mensaje (usa service_role) |
| `src/app/.well-known/…` | permiten que los enlaces de Hommie abran la app |
| `/soporte`, `/eliminar-cuenta` | páginas que piden las tiendas |
| `tests/unit/mobile-app.test.ts`, `tests/db/push-devices.test.ts` | pruebas |

La app se identifica como `HommieApp/1.0` en el navegador. Un cobro debe hacerse por redirección en la misma ventana
(Stripe Checkout ya está admitido); no vender destacados de anuncios (Apple exigiría su compra integrada).

## Compilar y publicar (sin Mac, con la cuenta de Expo)

```bash
cd mobile && npm ci
npx eas-cli login && npx eas-cli init            # crea el proyecto; anota el projectId
export EAS_PROJECT_ID=<id>                       # también como variable en expo.dev
npx eas-cli build --profile preview  -p android  # APK de prueba (web de pruebas)
npx eas-cli build --profile production -p all    # versiones para las tiendas (https://hommie.es)
npx eas-cli submit --profile production -p android|ios
```

## Activar los avisos

1. Variable `PUSH_WEBHOOK_SECRET` (valor largo aleatorio) en Vercel.
2. Supabase → Database → Webhooks: dos, al insertar en `public.notifications` y en `public.messages`, `POST` a
   `https://<web>/api/push/send` con la cabecera `Authorization: Bearer <el mismo secreto>`.
3. `EAS_PROJECT_ID` (sin él la app no pide permiso de avisos).
4. Android: proyecto de Firebase; `google-services.json` como variable de fichero `GOOGLE_SERVICES_JSON` en Expo y la
   clave de FCM V1 en «Credentials» de Expo. El iPhone lo configura EAS al compilar.

## Enlaces que abren la app

Variables en Vercel: `APPLE_TEAM_ID` y `ANDROID_CERT_SHA256` (huella de la firma que muestra Play Console; admite
varias separadas por comas).

## Sin probar

Ni en un teléfono real ni en iPhone (falta la cuenta de Apple). Antes de enviar: entrar y salir, subir fotos,
«Descargar o imprimir», «Descargar mis datos», avisos, enlaces de email, teclado en el chat y botón «atrás».
