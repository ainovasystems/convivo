# Hommie — guía para Claude Code

> El nombre del producto es **Hommie** (dominio hommie.es). «Convivo» era provisional y solo sobrevive en nombres internos (ver decisión 73).

## Cómo trabajamos (leer primero)

- Se trabaja **por bloques**. El bloque actual lo marca `docs/HOJA-DE-RUTA.md` («SIGUIENTE») o el ENCARGO que pegue el usuario. **No hagas trabajo fuera del encargo:** lo que surja va a «Ideas aparcadas» de la hoja de ruta.
- Si aparece una decisión de producto, pregunta; no la inventes. No reabras las decisiones ya tomadas.
- **Al cerrar cada bloque**, siempre:
  1. pasa las comprobaciones y sube los cambios;
  2. aplica las migraciones solo a «Convivo pruebas»;
  3. actualiza este fichero, `docs/HOJA-DE-RUTA.md` y `docs/CONTEXTO-PROYECTO.md`;
  4. responde con el **PARTE DE CIERRE** de `docs/COMO-TRABAJAMOS.md`.
- El usuario no es técnico: respuestas en castellano claro y breve.

## Producto

Plataforma web en español (España) para la oferta y la demanda de vivienda compartida, un "LinkedIn de la vivienda compartida".

- **Tres tipos de anuncio** (`listings.kind`): `room` (habitación en piso compartido), `flat` (piso entero en alquiler) y `seeking` (busco compañero o piso).
- **Perfiles** de usuario al estilo LinkedIn: bio, ciudad, ocupación, hábitos de convivencia, verificaciones y reputación.
- **Reseñas bidireccionales**: inquilino → inmueble, inquilino → propietario, propietario → inquilino y compañero ↔ compañero.

### Regla de negocio central (no negociable)

Una reseña **solo** se puede escribir tras una **estancia (`stay`) confirmada por ambas partes**, y el autor tiene que formar parte de esa estancia (host, guest o compañero registrado). Además:

1. **Doble ciego**: una reseña no la ven terceros hasta que la contraparte también ha reseñado o han pasado 14 días desde que se abrió la ventana. El autor siempre ve la suya.
2. **Inmutables**: una reseña publicada no se puede editar, y **nadie la borra por su cuenta**: quien la escribió puede *solicitar su retirada* con un motivo y solo la retira un admin (decisión 84). Queda constancia (motivo y fecha, sin el texto).
3. Estas reglas las impone **la base de datos** (RLS, constraints, funciones), no solo la app.

## Stack

- Next.js 15 (App Router, TypeScript estricto, `src/`, alias `@/*`)
- Tailwind CSS v4 (los tokens van en `src/app/globals.css` con `@theme`, porque v4 no usa `tailwind.config`)
- Supabase: Postgres, Auth, Storage y RLS, mediante `@supabase/ssr` y `@supabase/supabase-js`
- Zod v4 para validar
- Vitest (unitarios, `tests/unit/`) y Playwright (e2e, `tests/e2e/`)
- Despliegue en Vercel

## Estructura

```
src/
  app/                    rutas (App Router)
  components/             componentes de UI compartidos
  lib/env.ts              variables de entorno validadas con Zod
  lib/supabase/
    client.ts             cliente de navegador (Client Components)
    server.ts             cliente de servidor (RSC, Server Actions, Route Handlers)
    middleware.ts         refresco de sesión y protección de rutas
    admin.ts              cliente service_role (SOLO servidor, se salta RLS)
  middleware.ts           engancha updateSession en cada petición
  types/database.types.ts tipos generados (npm run typegen)
supabase/
  config.toml
  migrations/             migraciones SQL (orden por timestamp)
  seed.sql                datos de ejemplo SOLO para desarrollo
tests/
  unit/                   Vitest puro
  db/                     Vitest + PGlite: migraciones, RLS y reglas de negocio
    supabase-shim.sql     roles/auth/storage mínimos de Supabase para los tests
  e2e/                    Playwright
```

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | servidor de desarrollo |
| `npm run build` / `npm start` | build y servidor de producción |
| `npm run lint` / `npm run typecheck` | ESLint y `tsc --noEmit` |
| `npm test` | Vitest (unitarios + tests de base de datos) |
| `npm run test:db` | solo los tests de base de datos (PGlite, sin Docker) |
| `npm run test:e2e` | Playwright (hace falta `npm run build` antes; levanta `next start`) |
| `npm run typegen` | genera los tipos desde el proyecto remoto (necesita `SUPABASE_PROJECT_REF` y `supabase login` o `SUPABASE_ACCESS_TOKEN`) |
| `npm run typegen:local` | lo mismo contra el Supabase local (necesita Docker) |
| `npm run typegen:db` | lo mismo contra cualquier Postgres con las migraciones aplicadas (`SUPABASE_DB_URL`, añade `?sslmode=disable` si es local) |
| `npm run db:bundle` | regenera `supabase/instalar-base-de-datos.sql` (todas las migraciones en un fichero) |
| `npm run db:push` | aplica las migraciones al proyecto enlazado (`supabase link --project-ref …` antes) |

Antes de cada commit: `npm run lint && npm run typecheck && npm test && npm run build`.

## Auth y perfiles

- **Rutas públicas de SEO:** `/habitaciones/[ciudad]`, `/pisos/[ciudad]`, `/robots.txt`, `/sitemap.xml` y `/og/…` (tarjetas para compartir). Ver «SEO técnico e indexación».
- **Rutas:** `/cuenta` (descargar mis datos y borrar la cuenta), `/registro`, `/entrar` (contraseña o magic link), `/recuperar` y `/recuperar/nueva` (recuperar la contraseña), `/auth/callback` (destino de los enlaces de email: acepta `?code=` en PKCE y `?token_hash=&type=`), `/perfil` (redirige al tuyo), `/perfil/[id]` (público) y `/perfil/editar`.
- **Server Actions:** `src/app/(auth)/actions.ts` y `src/app/perfil/editar/actions.ts`. Siempre: validar con Zod y devolver un `FormState` (`src/lib/forms.ts`) con errores por campo.
- **Validación doble:** los esquemas de `src/lib/validation/*` se usan en cliente (`useClientValidation`, para dar respuesta inmediata) y en servidor (la que manda).
- **Identidad en servidor:** `getCurrentUser()` (`src/lib/auth.ts`, usa `getClaims()` y se cachea por petición).
- **Redirecciones:** `next` siempre pasa por `safeNextPath()` (evita redirecciones abiertas). Si un usuario con sesión entra en `/entrar` o `/registro`, el middleware lo redirige.
- **Errores de auth genéricos** ("Email o contraseña incorrectos"; el magic link responde igual exista o no la cuenta) para no permitir enumerar usuarios.
- **El registro responde siempre lo mismo** (auditoría I10): `signUp` devuelve `SIGN_UP_SENT_MESSAGE` (`src/lib/validation/auth.ts`) con un email nuevo, con uno que ya tiene cuenta (con «Confirm email» activado Supabase devuelve un usuario falso sin error y no envía nada; sin él, `user_already_exists`, que tampoco se enseña) y si salta el límite de envío de emails. El formulario añade debajo la salida para quien ya tenía cuenta (enlaces a `/entrar` y `/recuperar`). **Nunca vuelvas a mostrar «ya existe una cuenta».** Solo con la confirmación desactivada (local y CI) un email nuevo entra directamente. Tests: `tests/unit/audit-block3.test.ts` (la acción con Supabase simulado, los cuatro casos dan el mismo resultado) y `tests/e2e/audit-block3.spec.ts`.
- **Recuperar la contraseña** (auditoría I12; `src/lib/account/password-recovery.ts` tiene rutas, textos y funciones puras):
  - `/entrar` → «¿Olvidaste tu contraseña?» → `/recuperar` (acción `requestPasswordReset` → `resetPasswordForEmail`). **Respuesta única** (`RECOVERY_SENT_MESSAGE`) exista o no la cuenta, y también si Supabase no envía (p. ej. por pedirlo dos veces seguidas). Límite propio `password_reset`: 5 por email y 60 por IP a la hora.
  - El email («Cambio de contraseña», apartado 3 de `docs/EMAILS-DE-ACCESO.md`) enlaza **directo a Hommie**: `{{ .SiteURL }}/auth/callback?token_hash=…&type=recovery&next=/recuperar/nueva` (no `{{ .ConfirmationURL }}`): así funciona aunque se abra en otro dispositivo o navegador (con PKCE, el `?code=` solo vale en el navegador que lo pidió). Depende de que la **Site URL** de Supabase sea la de la web. La misma plantilla está en `supabase/templates/recovery.html` (la usa el Supabase local por `config.toml`) y un test comprueba que coincide con el documento: **si cambias una, cambia la otra**. El código también funciona con la plantilla antigua (`redirectTo` con `next`).
  - `/auth/callback` verifica el enlace y redirige a `/recuperar/nueva` (`next` por `safeNextPath`, como siempre). Si falla un enlace de recuperación (`isRecoveryLink`), va a `/recuperar?error=enlace` («Pide otro enlace», con el formulario); el resto sigue yendo a `/entrar?error=enlace`.
  - `/recuperar/nueva` y la acción `setNewPassword` **solo valen con la sesión que abre un enlace del email** en los últimos 30 minutos: `getRecoveryUser()` mira el `amr` del token (`cameFromEmailLink`: métodos `otp`, `recovery` o `magiclink`; `password` no vale). Con cualquier otra sesión se redirige a pedir otro enlace: **no es una pantalla de «cambiar contraseña» para quien ya ha entrado**. Contraseña dos veces (`newPasswordSchema`, mismas reglas que el registro). Al guardar: sesión iniciada, mensaje «Contraseña cambiada» y `signOut({ scope: "others" })` (cierra las demás sesiones).
  - Vale igual para quien nunca tuvo contraseña (solo enlace mágico). Las dos rutas no son privadas ni «solo visitantes» en el middleware.
  - Tests: `tests/unit/password-recovery.test.ts`, `tests/db/auth-rate-limits.test.ts` y `tests/e2e/password-recovery.spec.ts` (recorrido completo con Mailpit; se salta sin `MAILPIT_URL`).
- **No hay cambio de contraseña ni de email en `/cuenta`** (decisión 81).
- **Detalles del 4A:** tras un error del registro, `signUp` devuelve `isAdult` y `acceptTerms` en `values` y las casillas vuelven marcadas (menor 1); `initialsOf()` (`avatar.tsx`) solo toma letras (menor 2); hábitos con redacción neutra «Tema: valor» (`habitChips`, menor 3); una cuenta borrada **sin reseñas recibidas** enseña «Perfil no disponible» (menor 4).
- **Perfil con un solo botón** (auditoría I3 e I7): la foto va dentro del formulario (`AvatarField`) y `updateProfile` guarda datos y foto; con una foto no válida no se guarda nada. El formulario se envía «a mano» (`startTransition(() => action(formData))`, no con `action=`) para que React no lo vacíe: si la sesión ha caducado se ve `SESSION_EXPIRED_MESSAGE` y lo escrito sigue ahí. **El middleware no redirige las Server Actions** (cabecera `next-action`): redirigirlas rompía el envío con «Algo se ha torcido»; cada acción comprueba la sesión.
- **Avatares:** se suben por Server Action. Zod comprueba tamaño (≤ 2 MB) y tipo declarado, y además se mira el tipo real por *magic bytes* (`sniffImageType`). El bucket `avatars` vuelve a imponer 2 MB y el tipo MIME. En BD se guarda `avatar_path` (ruta dentro del bucket, atada por CHECK a la carpeta del usuario), nunca una URL libre.
- **Verificación:** email verificado se sincroniza desde Auth con un trigger. **Teléfono: TODO**, el campo `phone_verified` existe pero no hay flujo, y el número irá en una tabla privada aparte. **Nunca se pide ni se guarda el DNI.**
- **Configuración de Auth en producción** (panel de Supabase → Authentication): activar "Confirm email", Site URL = dominio real, Redirect URLs = `https://<dominio>/auth/callback`, y SMTP propio (el de Supabase tiene un límite muy bajo). En local, `supabase/config.toml` lleva las confirmaciones desactivadas.

## Anuncios

- **Rutas:** `/publicar` (paso 1: tipo; crea el borrador), `/publicar/[id]?paso=datos|fotos|revision` (asistente; sirve también para editar), `/anuncios` (búsqueda), `/anuncios/[id]` (ficha) y `/mis-anuncios` (editar, pausar, reactivar, cerrar, duplicar y borrar borradores).
- **Esquemas** en `src/lib/listings/schema.ts`: `listingDraftSchema` (todo opcional, para el autoguardado) y `publishErrors()` (lo obligatorio para publicar según el tipo, igual que el CHECK de la BD). `toListingRow()` pone a `null` los campos que no aplican al tipo.
- **Paso 1 sin borradores dobles** (4A, menor 8): `KindPicker` (`src/components/listings/kind-picker.tsx`) descarta el segundo envío y desactiva los botones; además `createDraft` reutiliza un borrador vacío del mismo tipo creado en los últimos 15 s (doble envío sin JavaScript).
- **Avisos en vivo del asistente** (4A): `liveTextErrors()` junta en el mismo campo discriminación y datos personales (se ven a la vez, menor 9) y `dateErrors()` marca en su campo las fechas: en un anuncio **nuevo** (borrador) «Disponible desde» no puede ser pasada (menor 11; `publishListing` lo vuelve a comprobar con `{ newListing: true }`; un publicado conserva su fecha) y el fin del periodo dice con qué fecha choca (menor 12). El aviso de discriminación cita el texto **tal como se escribió** (`findDiscriminatoryFragments`, con ñ y tildes; menor 10).
- **Revisión** (4A, menor 13): enseña descripción, fianza y fotos (cuántas y enlace al paso). En un borrador, `rental_term = 'indefinite'` de la BD se trata como «sin elegir» (`rentalTerm: ""` en el asistente): la revisión dice «Sin elegir: se publicará sin fecha de fin». Las fotos viven en el estado del asistente (`PhotoManager` avisa con `onChange`). Al editar un publicado, «Guardar cambios» está en todos los pasos y sabe si hay cambios sin guardar (menor 15). Textos de las fotos en `src/lib/images/photo-texts.ts` (plural y fotos que no caben, también en el inventario).
- **Autoguardado** solo en borradores (1 s después de dejar de escribir). **Un campo no válido no impide guardar el resto** (auditoría I8): `salvageDraft()` aparta solo lo que está mal y `saveListing` responde «Guardado, salvo el campo marcado». Un anuncio publicado o pausado se guarda a mano y exige los datos completos.
- **Fotos:** se comprimen en el navegador (lado mayor ≤ 1600 px, WebP, sin EXIF/GPS) y se suben directamente a Storage con el cliente del navegador. RLS limita la escritura a `{user_id}/…` y la ruta usada es `{user_id}/{listing_id}/{uuid}.webp`. El orden se guarda con `updatePhotos()`, que comprueba que cada ruta pertenezca a ese anuncio y borra del bucket las fotos quitadas. Máximo 8.
- **Ciudad → provincia** (`src/lib/listings/cities.ts`): lista de municipios conocidos (capitales, ciudades universitarias y grandes, con nombres alternativos como «La Coruña» u «Orense»). Si la ciudad está en la lista, la provincia se rellena sola y no se puede cambiar, y `toListingRow()` guarda el nombre oficial y su provincia. Si no está, el usuario elige la provincia.
- **Periodo de alquiler** (`rental_term` + `available_until`): `indefinite` (sin fecha de fin), `academic_year` (curso: `academicYearFor(fecha de entrada)` propone el 30 de junio del curso EN MARCHA; entrando en diciembre de 2026, junio de 2027; en julio y agosto, el del curso siguiente) o `fixed` (fechas concretas). Si no es indefinido, hace falta la fecha de fin para publicar y debe ser posterior a la entrada (CHECK en la BD y `publishErrors()`). Vale para los tres tipos.
- **Filtros en la URL** (`src/lib/listings/filters.ts`): `tipo, provincia, ciudad, precio_min, precio_max, desde, periodo (curso|fechas|indefinido), amueblado, gastos, mascotas, fumadores, orden, pagina`. Una ciudad conocida corrige una provincia incoherente. `parseFilters` ignora los valores inválidos (nunca rompe), `serializeFilters` genera la URL canónica y `applyListingFilters` construye la consulta (con tests unitarios sobre un builder falso). El formulario es un `<form method="get">` dentro de un `<details>` **plegado por defecto** (`FiltersPanel`): la cabecera resume lo aplicado y debajo van chips (`filterChips()`) que quitan cada filtro con un enlace; funciona sin JavaScript. Con `tipo=seeking`, el precio filtra y ordena por `max_budget`. Paginación por páginas de 12, con desempate por `id`. **Precio al revés** (mínimo > máximo, 4A, menor 5): `parseFilters` no filtra por precio y `invertedPriceRange()` deja a la página avisar y ofrecer la búsqueda al derecho. Una ciudad conocida pasa a su nombre oficial y, con su propia provincia, da **un solo chip** (menor 6). La portada solo enseña las ciudades con anuncios activos (`getActiveCountsByCity` + `homeCityLinks`, menor 7). **Una página que no existe no es un error** (auditoría I4): `searchListings` devuelve la última que sí y la página lo dice. **`/anuncios` no tiene `loading.tsx`** (decisión 74): con él, los enlaces que cambian solo los parámetros (chips «Quitar filtro» y paginación) dejaban el router de Next sin completar la navegación; no lo vuelvas a añadir sin repetir la prueba de los chips ~20 veces con el build real.
- **Ficha** (`/anuncios/[id]`): tras «Datos clave» se **repite** la llamada a contactar solo en móvil (`lg:hidden`; es un enlace a `#contactar`, no un segundo formulario, para no duplicar el campo; **sin barra pegajosa**). La ubicación no repite la provincia si es igual que la ciudad. El alt de las fotos es descriptivo («Habitación en Centro, Lugo (foto 1 de 4)»).
- **Peso de las fotos en móvil:** las tarjetas piden `sizes` de 276 px en móvil (el optimizador elige 828 px y no 1.200). La galería de la ficha (`gallery.tsx`, cliente) descarga **solo la primera foto** (con prioridad) y el resto al deslizar, enfocar o pulsar una tecla; sin JavaScript, un `<noscript>` las carga. El perfil público ya **no tiene `loading.tsx`** (el esqueleto causaba el CLS 0,37).
- **Dirección exacta:** la pide `/anuncios/[id]` sin más; RLS solo devuelve la fila al dueño y a los interesados aceptados. Los demás ven barrio, ciudad y provincia.
- **Archivar** (decisión 87): en `/mis-anuncios`, un cerrado tiene «Archivar» (`archiveListing`) y sale de la lista; `getMyListingsWithArchive()` los separa y la página los enseña plegados en «Archivados», con «Devolver a la lista» (`unarchiveListing`). RLS: solo el dueño y solo de un anuncio suyo cerrado. Mis datos lo incluye (`archive` en cada anuncio).
- **Estados:** `draft → active|paused`, `active ↔ paused`, `active|paused → closed` (definitivo; se puede duplicar). Solo se borran borradores. Lo impone `private.listings_guard` en la BD: un publicado no vuelve a borrador (evita borrarlo y arrastrar conversaciones ajenas) y un cerrado ya no se modifica.
- **Rutas de fotos atadas a su carpeta:** CHECK `listings_photos_own_folder` (`{owner_id}/{listing_id}/…`), para que nadie enlace fotos de otro ni URLs externas.
- **Duplicar** copia los datos, la dirección y las fotos (copia física en Storage) a un borrador nuevo.

## Interés, mensajes y estancias

- **Flujo:** «Me interesa» en la ficha (mensaje de 20 a 500 caracteres) → conversación en `/mensajes/[id]` → el anunciante acepta o rechaza (aceptar desbloquea la dirección por RLS) → cualquiera de los dos propone la estancia → la otra parte la confirma → `active`. En habitaciones, host o guest pueden añadir compañeros (pegando el enlace a su perfil), que confirman en `/mis-estancias`.
- **Máquinas de estados** (la BD manda; `src/lib/conversations/state.ts` es un espejo solo para decidir qué botones mostrar):
  - interest: `pending → accepted | declined` (anunciante), `pending | accepted → withdrawn` (interesado). Trigger `private.interests_before_update`.
  - stay: `proposed → active` (cuando confirman ambos, `confirm_stay`), `proposed → cancelled` (`cancel_stay`, cualquiera), `active → ended` (`end_stay`). Sin UPDATE directo.
- **Denunciar y bloquear en el chat** (auditoría 4B, menor 17; `src/components/conversations/safety-actions.tsx`, al final de cada conversación):
  - **«Denunciar»** (`reportFromChat`): la denuncia interna de siempre (`reports` con `target_user_id`), con motivo de `CHAT_REPORT_REASONS` y explicación obligatoria; sale en `/admin`. **Moderación no lee las conversaciones**: el contexto («[Desde el chat sobre «…»]») va en el propio texto. Una abierta por persona denunciada (lo comprueba la acción) y el límite de 10 al día. A la persona denunciada no se le avisa.
  - **«Bloquear»** (`blockFromChat` → tabla `blocks`): **unilateral y silencioso**. La BD cierra la conversación en las dos direcciones (`private.messages_before_insert`: «Esta conversación está cerrada», **el mismo texto** que una cerrada por otro motivo) e impide mostrar interés en los anuncios de quien bloquea («Ahora mismo no puedes escribir sobre este anuncio»). **Ningún texto que vea la persona bloqueada menciona el bloqueo** (hay test). `conversation_closed(interés)` dice a las dos partes si está cerrada, sin decir quién bloqueó; `blockedByMe` sale de la propia lista (RLS). Con la conversación cerrada no se ofrece proponer estancia ni preparar contrato.
  - **Deshacer:** `/cuenta` → «Personas bloqueadas» (`BlockedList`, acción `unblockUser`); la conversación vuelve a abrirse.
  - **Lo que ya existe no se toca** (decisión 90): contratos firmados, inventario, fianza y estancias siguen igual, y **un bloqueo ya no impide reseñar una estancia confirmada** (antes sí: habría servido para librarse de una reseña). Sí quedan paradas, mientras dure, las cosas nuevas: confirmar una estancia propuesta, firmar un contrato pendiente o añadir compañeros.
  - Ojo: `dbErrorMessage` cambia cualquier error `42501` por «No tienes permiso para hacer esto»; un trigger cuyo mensaje deba verse usa `check_violation`.
- **Rechazo definitivo** (duda 1): se mantiene (`declined` no tiene salida). Antes de rechazar, `DECLINE_HINT` y el diálogo `DECLINE_CONFIRM_TEXT` («No podrás deshacerlo»); quien es rechazado ve `DECLINED_GUEST_TEXT` en la conversación y en la ficha. Textos en `src/lib/conversations/schema.ts`.
- **Fechas pasadas** (dudas 2 y 3; `src/lib/stays/past-dates.ts`, `PastDatesNotice`): al proponer o confirmar una estancia y al preparar, enviar o firmar un contrato sale un aviso si la fecha de inicio ya pasó, **más fuerte (rojo) si todo el periodo ya pasó**. La BD marca la estancia como `registered_late` (trigger `stays_registered_late`; el cliente no puede enviar la columna): inicio anterior al día en que se propone o, si la crea la firma de un contrato, al día en que el casero lo envió. Ver «Reglas de reseñas». **Es aparte de la regla de las llaves** (decisión 77): no las mezcles.
- **Estancias que acabaron** (menor 18): `isStayOverdue()` (activa con `end_date` pasada) → etiqueta «Terminó · sin cerrar» en la conversación y en `/mis-estancias`, con «Cerrar estancia» (`CloseStayButton`). **No se cierra sola.** `end_stay(id)` sin fecha usa la de fin prevista si ya pasó (antes ponía la de hoy). Aviso `stay_to_close` en «Te toca» (ver «Avisos»).
- **Enter en el chat** (decisión 88): `shouldSendOnEnter()` (`src/lib/conversations/keys.ts`); la pista «Enter para enviar» solo se ve con puntero fino (`pointer-fine:`). No se envía otro mensaje mientras sale el anterior.
- **No leídos:** tabla `conversation_reads` + RPC `mark_conversation_read` y `my_unread_counts`. Quien envía un mensaje lo marca como leído (trigger). Contador en la cabecera.
- **Anti-spam en BD:** 60 mensajes y 15 intereses por usuario y hora (trigger `private.enforce_rate_limit`, código `P0429`).
- **Realtime:** `messages` e `interests` están en la publicación `supabase_realtime`, y Realtime aplica RLS a cada suscriptor. **Importante:** en el navegador hay que llamar a `supabase.realtime.setAuth(token)` antes de suscribirse; si no, el canal se une como anónimo y no llega nada (ver `chat-thread.tsx`).
- **Emails** (`src/lib/email/`): interfaz `Mailer` con `ResendMailer` (`RESEND_API_KEY` + `EMAIL_FROM`), `MailpitMailer` (`MAILPIT_URL`, en local y en los e2e) y `ConsoleMailer` (sin configurar). Plantillas en español con HTML escapado: nuevo interés, interés aceptado y estancia propuesta. `emailUser()` nunca lanza: un fallo de email no deshace la acción.
- **Uso de service_role (1 de 3; los otros son la tarea de avisos de reseña y los plazos de la fianza):** `src/lib/email/notify.ts` lee el email del destinatario con `auth.admin.getUserById`, porque los emails viven en `auth.users`, que ningún usuario puede leer. No se devuelve nunca al cliente.

## Contratos (fase 1: contrato y firma)

- **Rutas:** `/contratos` (mis contratos) y `/contratos/[id]` (editor del borrador para el casero, lectura y firma, registro de firmas, «Descargar o imprimir (PDF)» con `window.print()`; al imprimir se ocultan cabecera, pie y barra inferior). En la conversación, con el interés aceptado, el casero tiene «Preparar contrato» (**habitaciones: solo en Galicia**; fuera sale un aviso, decisión 61) (acción `createContractDraft`, que rellena el borrador desde el anuncio y su dirección con `buildDraftFromInterest`).
- **Registro de firmas** (auditoría, menor 20): la BD guarda lo tecleado (`*_signature`) y el nombre tal como figura en el contrato (`*_signed_name`); se enseña con `signatureLabel()` (`src/lib/contracts/signature.ts`). Los contratos firmados antes tienen `*_signed_name` nulo y se usa el nombre de `terms`.
- **Acciones definitivas con confirmación previa** (menor 24): «Enviar para firmar», «Confirmar la entrega de llaves» y confirmar el inventario abren un `window.confirm` que explica que no hay vuelta atrás. En los e2e hay que aceptar el diálogo (`page.on("dialog", …)`; Playwright lo cancela por defecto).
- **Cancelado** (4A, menor 22): la página dice quién lo canceló y cuándo (`cancelled_by`, `cancelled_at`) y el aviso `contract_cancelled` lleva el título del anuncio, quién y la fecha (`cancel_contract` redefinida en `20261123000100_audit_block4a.sql`). Tras firmar sale una sola frase (la acción ya no devuelve «Has firmado…», menor 21). Renta y fianza: el mensaje dice el máximo (`CONTRACT_MONEY_MAX`, 20.000 €; ojo, en Zod v4 los `min`/`max` sin mensaje propio heredan el del tipo, menor 19).
- **Textos libres que solo ven las partes** (decisión 89): pista `PRIVATE_TEXT_HINT` en cláusulas adicionales, concepto de la partida y notas del inventario.
- **Tabla `contracts`** (`20261110000100_contracts.sql`) con la máquina de estados `draft → sent → signed`, o `draft|sent → cancelled`:
  - solo el dueño del anuncio lo crea, para un interés **aceptado** y con quien mostró el interés (trigger); un contrato vivo por conversación;
  - en borrador el casero edita `kind` y `terms` (permisos por columna);
  - `send_contract(id, texto)` guarda el texto exacto y su SHA-256. Desde ahí el texto es inmutable, y firmado es inmutable el contrato entero, para cualquier rol, también service_role. Las RPC usan la variable de sesión `convivo.contract_rpc`;
  - `sign_contract(id, nombre, hash)` exige el hash del texto leído y el nombre tal como figura en el contrato (sin distinguir mayúsculas ni espacios). Cuando firman los dos, crea la estancia, o confirma la propuesta del chat, con las dos confirmaciones: **firmar el contrato abre las reseñas verificadas**;
  - `cancel_contract(id)` lo cancela cualquiera de las partes antes de la firma final. Avisos in-app `contract_to_sign`, `contract_signed` y `contract_cancelled`, y emails `contractToSignEmail` y `contractSignedEmail`.
- **Plantillas** (`src/lib/contracts/templates.ts`, **BORRADOR pendiente de revisión legal**, con el aviso dentro del propio texto): habitación en vivienda compartida (Código Civil), vivienda habitual (LAU, título II) y temporada (LAU, título III; exige motivo y fecha de fin). El texto lo genera el servidor al enviar (`renderContract` → `contractToText`, determinista). **Si cambias el texto, cambia `TEMPLATE_VERSION`.** Condiciones con Zod en `src/lib/contracts/schema.ts`, con avisos si la fianza supera la legal.
- **Sin DNI:** las partes se identifican por nombre completo y su identificador de Hommie. Cada contrato lleva, para cada parte, una línea «DNI/NIE» **en blanco** para rellenar a mano al presentar el trámite de la fianza, con una nota de que lo completa cada parte y que Hommie no lo recoge ni lo guarda. Hommie sigue sin pedir ni guardar el DNI (pendiente de validar con el abogado, pregunta (g)).
- **Firma electrónica simple** (eIDAS): quién, cuándo y huella del texto. Una firma avanzada con proveedor (Signaturit, DocuSign…) queda para una fase posterior.
- **Borrado de cuenta:** los contratos firmados se conservan (documento entre las partes; el anuncio y la conversación quedan a `null`), los borradores se borran y los pendientes se cancelan.

## Contratos (fase 2: inventario y fianza)

- **Inventario con fotos** (`20261111000100_contract_inventories.sql`, rutas `/contratos/[id]/inventario/entrada|salida`): con el contrato **firmado**, cualquiera de las dos partes lo abre y añade elementos (zona, elemento, estado `new|good|worn|damaged`, notas y hasta 6 fotos). Tablas `contract_inventories` (una por contrato y etapa) e `inventory_items`.
  - Las dos partes lo confirman con `confirm_inventory(id, revisión)`. **Cualquier cambio anula las confirmaciones y sube `contract_inventories.revision`** (trigger). **Solo se confirma lo que se ha visto** (auditoría B1): quien confirma envía la revisión que tenía delante y, si ya no es la actual, la BD rechaza con el código `P0409` y no guarda nada. La acción `confirmInventory` devuelve `stale` y el editor (`inventory-editor.tsx`) avisa, hace `router.refresh()` y marca lo añadido, lo corregido y lo quitado (`inventoryChanges`). La función de un solo argumento ya no existe: **no vuelvas a crear una forma de confirmar sin revisión**. Confirmado por los dos queda **bloqueado** (`locked_at`): inmutable para cualquier rol, también service_role, y ya no se suben ni se borran sus fotos.
  - **Corregir un elemento** (auditoría I5): botón «Corregir» → `updateInventoryItem` cambia estado, notas y fotos (`inventoryItemEditSchema`); **la zona y el nombre no se tocan**, porque son lo que une la salida con la entrada. Las fotos quitadas se borran del bucket.
  - La salida solo se abre con la entrada bloqueada. «Copiar los elementos del inventario de entrada» (`copyEntryItems`) y la comparación marcan solo los **daños nuevos**: el desgaste por el uso normal no se descuenta de la fianza (`compareWithEntry`).
  - **Fotos en un bucket PRIVADO** `inventory-photos` (5 MB, solo webp), con la ruta `{contract_id}/{inventory_id}/{uuid}.webp`. Se comprimen en el navegador (sin GPS) y se suben con el cliente del navegador. RLS de Storage (`private.inventory_photo_access`) deja leerlas solo a las partes y subirlas o borrarlas solo con el inventario abierto. Se muestran con URL firmada de 1 h. Las fotos que se suben y no se guardan se borran (`discardInventoryPhotos`).
  - Avisos `inventory_to_confirm` e `inventory_confirmed`, y email `inventoryToConfirmEmail`. Al borrar la cuenta de una parte, el inventario se conserva, como el contrato firmado.
- **Guía de la fianza** (`src/lib/contracts/deposits.ts`, componente `deposit-guide.tsx`): **solo dos versiones**, Galicia y «resto de España» (`depositGuideFor(provincia)`). Ya no hay tabla por comunidad autónoma.
  - **Galicia** (Decreto 42/2011, IGVS): se deposita en el Instituto Galego da Vivenda e Solo, gratis y sin intereses, y el arrendador entrega al inquilino copia del justificante en un mes. El texto dice que el **plazo de un mes para depositar** (fuentes secundarias) y que la obligación **alcance a las habitaciones** NO están confirmados.
  - **Resto de España:** texto genérico (se deposita en el organismo de vivienda de tu comunidad; en algunas no es obligatorio; consúltalo allí).
  - Las dos llevan siempre el aviso «orientativa, consulta el organismo de vivienda (en Galicia, el IGVS)» y el plazo de devolución (un mes desde la entrega de llaves, art. 36.4 LAU).
  - **Solo la ve el casero** y plegada, tras el botón «¿Ayuda con la fianza?» (`<details>`, sin JS), en el contrato enviado y en el firmado. El inquilino no la ve por ahora.
- **Mis datos** incluye los contratos, los inventarios y sus elementos (y, desde la fase 3, el seguimiento de la fianza).

## Contratos (fase 3: seguimiento de la fianza, 1 de 2, ajustado en el 2 de 2)

- **Qué es:** apartado «Fianza» en `/contratos/[id]` (contrato firmado y con fianza > 0; `src/components/contracts/deposit-section.tsx`) con cuatro pasos y un reloj. **Sin tocar dinero**: Hommie solo deja constancia. «Depositada» es un estado interno del contrato, **no** una señal en el perfil del casero.
- **Migración** `20261116000100_deposit_tracking.sql`: tablas `contract_deposits` (una por contrato, se crea con la primera acción) y `contract_deposit_events` (cronología **append-only**, también para service_role), `private.today_es()` (fecha de España para los plazos) y bucket PRIVADO `deposit-receipts`. Nadie escribe directamente: todo por RPC.
- **Flujo y RPC** (la BD manda; `src/lib/contracts/deposit-tracking.ts` es el espejo para la interfaz):
  1. `record_deposit(contrato, fecha, nº de resguardo, ruta?)` y `attach_deposit_receipt` (solo el casero; estado `pending → deposited`). Fecha no futura. El resguardo se sube **una sola vez**.
  2. `declare_keys_handover(contrato, fecha)` (solo el inquilino, con la estancia terminada o `end_date` pasada; fecha entre el inicio del contrato y hoy; puede corregirla mientras no esté confirmada) y `confirm_keys_handover` (casero). **Hommie NUNCA da la fecha por confirmada** (decisión 68): la entrega de llaves solo queda confirmada si la confirma el casero. Mientras no lo haga, consta como «declarada por el inquilino, sin confirmar» (`KEYS_UNCONFIRMED_LABEL`) con la fecha y la hora de registro (`keys_declared_at`), visible para las dos partes, y el casero recibe **recordatorios** en la app y por email (tarea diaria, a los 3, 7, 14, 21, 28, 35, 42 y 56 días desde cada declaración; evento `keys_reminder`). La BD ni siquiera admite ya `keys_confirmation = 'auto'`.
  - **Margen de 7 días** (auditoría I6, `KEYS_CONFIRM_GRACE_DAYS`): hasta 7 días después de **registrar** la declaración (`keys_declared_at`, no la fecha declarada) el reloj está en `unconfirmed_pending`: las dos partes ven «Pendiente de confirmar», no se dice «el casero no la ha confirmado» y no hay paquete de pruebas. La tarea diaria aplica el mismo margen al aviso `keys_unconfirmed_due`. Corregir la fecha vuelve a registrar la declaración y reinicia el margen. El texto de ese estado no menciona plazos, para que no suene a confirmación automática (decisión 68).
  3. **Plazo:** con la fecha confirmada, `return_due_on = fecha de llaves + 1 mes` (art. 36.4 LAU), fijado al confirmar e inmutable; avisos in-app y por email **7 días antes** y **al vencer** (una vez cada uno; no se avisa si el casero ya marcó la devolución y espera al inquilino). **Sin confirmar** no hay reloj oficial (`depositClock` → `unconfirmed`): pasado un mes desde la fecha declarada (`addOneMonth`, como Postgres) se avisa a las dos partes (`keys_unconfirmed_due`, una vez) y el inquilino puede descargar el paquete de pruebas.
  4. `mark_deposit_returned(contrato, fecha, importe?)` (casero; el **importe devuelto** es opcional, informativo y no puede superar la fianza; columna `returned_amount`) y `respond_deposit_return(contrato, recibida)` (inquilino): `returned` (definitivo, todo el registro inmutable) o `claimed` («no recibida»; el casero puede volver a marcarla).
- **Quien lo lee** (4A, menor 23): al casero o la casera se le habla en segunda persona (`clockSentence(clock, { viewer: "landlord", otherName })`: «no la has confirmado», «Confirmada por ti») y el inquilino sale por su nombre; nada en tercera persona ni con género.
- **Inmutable una vez anotado o confirmado** (trigger `contract_deposits_guard`, para cualquier rol): depósito (fecha y número), resguardo, llaves confirmadas y plazo, devolución confirmada.
- **El resguardo no lo ve el inquilino:** permisos de columna (`receipt_path` no se concede; `has_receipt` sí), RLS de Storage solo para el casero (`private.deposit_receipt_access`) y `deposit_receipt_path()` solo devuelve la ruta al casero. La subida va por Server Action (`recordDeposit`): antes, `prepareReceipt()` (`src/lib/contracts/receipt-upload.ts`) **reduce la foto en el navegador** y comprueba el tamaño del PDF (auditoría I2: una foto de móvil pasaba del límite del cuerpo y salía «Algo se ha torcido»). PDF o imagen, ≤ 2,5 MB, tipo real por *magic bytes* (`sniffReceiptType`). Las dos partes ven solo estado, fecha y número.
- **Paquete de pruebas** (`/contratos/[id]/fianza/pruebas`, solo el inquilino y solo con el plazo vencido y sin devolver, **con la fecha confirmada o, si no lo está, pasado un mes desde la declarada**): datos del contrato y su huella, fechas clave, inventarios de entrada y salida con fotos (URL firmadas), cronología. **Con la fecha sin confirmar, lleva un cuadro rojo arriba y «NO CONFIRMADA» en las fechas** («la fecha de entrega de llaves NO fue confirmada por el casero»). Se guarda como PDF con «Descargar o imprimir» (`window.print()`, como el contrato). **No** es una carta de requerimiento ni una reclamación.
- **Importes** (auditoría B2): **siempre `formatMoney()` de `src/lib/money.ts`** en la fianza, la liquidación, el resumen, el paquete y la cronología: exacto, con coma decimal y céntimos solo si los hay («12,50 €», «900 €»). **No uses ahí `formatEuros`** (redondea a euros; vale para precios de anuncios). Los avisos de la BD usan `private.format_eur()`, con el mismo criterio: si cambias uno, cambia el otro (hay tests de los dos).
- **Cronología** (`src/components/contracts/deposit-timeline.tsx`, usada en las cuatro pantallas): `eventLabel()` dice la fecha y el importe de cada devolución marcada y `eventDetails()` enseña, en la reapertura de la liquidación, las partidas y respuestas que había.
- **Tarea diaria:** `runDepositTimers()` (`src/lib/contracts/deposit-timers.ts`; recordatorios de llaves, aviso del mes y plazos de devolución) se llama desde `GET /api/cron/review-windows` (mismo monitor y cron) y ejecuta `deposit_timers_run()` (solo service_role; **tercer uso acotado de service_role**, junto a los avisos de reseña). Si falla, lanza para que el monitor lo marque.
- **Avisos:** in-app `deposit_*` (ver CHECK `notifications_kind`) y un email por aviso con `depositEmail()`. Los textos legales llevan «orientativo / borrador pendiente de revisión legal». Habitaciones: «si tu comunidad lo exige», sin afirmar que la obligación de depositar alcance a las habitaciones; Galicia: solo «consulta al IGVS», **ningún plazo para depositar**.
- **Borrar la cuenta** conserva el seguimiento de los contratos firmados (igual que el contrato y el inventario). **Mis datos** lo incluye (sin la ruta del resguardo).
- **Migración de los arreglos de la auditoría 1:** `20261119000100_audit_fixes_inventory_deposit.sql` (revisión del inventario, `private.format_eur`, margen de 7 días en la tarea diaria y nombre de la firma).
- **Tests:** `tests/db/deposits.test.ts` (reglas, RLS, Storage, recordatorios, fecha sin confirmar, importe devuelto, plazos, inmutabilidad, borrado de cuenta), `tests/unit/deposit-tracking.test.ts` y `tests/unit/deposit-section.test.ts` (qué ve cada parte en cada estado; `vitest.config.mts` usa `oxc.jsx automatic` para renderizar componentes). **No hay e2e de este bloque**: no se pudo levantar Supabase local (sin Docker en la sesión).

## Contratos (fase 3: liquidación de salida, 2 de 2)

- **Qué es:** paso 5 del apartado «Fianza» y página `/contratos/[id]/fianza/liquidacion` (+ `/resumen` imprimible). **Hommie solo documenta**: no media, no propone cifras, no decide quién tiene razón y no toca dinero (decisión 69). Los textos llevan «informativa, sin valor de sentencia ni de arbitraje, borrador pendiente de revisión legal» y avisan de que, si no hay acuerdo, **el resumen sirve como constancia** (`src/lib/contracts/settlement.ts`: `SETTLEMENT_NOTICE`, `SETTLEMENT_DISPUTE_NOTICE`, `WEAR_NOTICE`, `CONFIRM_NOTICE`).
- **Migración** `20261117000100_deposit_settlement.sql`: tablas `contract_settlements` (una por contrato) y `settlement_items`, enum `settlement_status` (`draft` en preparación, `sent` enviada, `agreed` de acuerdo, `disputed` con discrepancias), más los cambios de llaves e importe devuelto (ver arriba). Todo por RPC (sin permisos de escritura): `open_settlement`, `save_settlement_item`, `delete_settlement_item`, `send_settlement`, `respond_settlement`, `reopen_settlement`, `confirm_settlement`.
- **Flujo:** el casero abre la liquidación **solo con el inventario de salida bloqueado** (y la devolución sin confirmar) → anota partidas (concepto, importe y, si procede, el elemento del inventario) → la envía (queda fija y con huella `sent_hash`; sin partidas pasa directamente a «de acuerdo») → el inquilino responde **a todas** las partidas (acepto / no acepto; **el comentario es obligatorio si no acepta**) y el estado pasa a `agreed` o `disputed` → **las dos partes confirman** (confirmar no es aceptar lo rechazado: deja cerrado el registro) → **bloqueada** (`locked_at`, `final_hash`), inmutable para cualquier rol, también service_role. Si el inquilino cambia sus respuestas, se anulan las confirmaciones. El casero puede **reabrirla** (vuelve a `draft`, se borran las respuestas) hasta que esté cerrada: lo que había queda copiado en el evento `settlement_reopened` de la cronología.
- **Solo daños nuevos son descontables:** `private.is_new_damage()` (y su espejo `classifyExit()` / `compareWithEntry`): el elemento de salida (misma zona y nombre que en la entrada, el último anotado) estaba sin daños a la entrada y está «dañado» a la salida. Un trigger rechaza vincular a una partida cualquier otro elemento (desgaste, ya dañado, sin equivalente en la entrada, de otro contrato o del inventario de entrada). El **desgaste por uso normal** se avisa como no descontable. Una partida **sin elemento** (suministros…) es libre. **El total puede superar la fianza**: solo se señala, no se bloquea. Máximo 50 partidas.
- **Reutiliza el inventario:** las partidas con elemento muestran estado y fotos de entrada y salida (`ElementCompare`, URL firmadas del bucket privado existente; no hay fotos nuevas).
- **Discrepancias:** se hablan en la conversación que ya existe; la liquidación enlaza a `/mensajes/[interest_id]` («Hablarlo en la conversación»). No hay chat nuevo ni canal externo.
- **Cronología append-only existente** (`contract_deposit_events`): `settlement_opened`, `settlement_sent`, `settlement_answered`, `settlement_reopened`, `settlement_confirmed` (con la parte) y `settlement_locked` (con la huella). Avisos in-app `settlement_*` y emails con `depositEmail()` (`settlement_sent`, `settlement_answered`, `settlement_reopened`, `settlement_to_confirm`, `settlement_locked`).
- **Resumen imprimible a PDF** (`window.print()`, como el contrato): estado, fechas, importes (fianza, total, aceptado, no aceptado, importe devuelto), partidas con fotos y respuestas, cronología y huella.
- **Borrar la cuenta** conserva la liquidación (igual que el contrato y el inventario). **Mis datos** la incluye.
- **Tests:** `tests/db/settlements.test.ts` (apertura, solo daños nuevos, envío, respuestas, confirmación y bloqueo, reabrir, RLS, borrado de cuenta) y `tests/unit/settlement.test.ts`. **No hay e2e de este bloque** (sin Docker en la sesión): ver «Ideas aparcadas».

## Avisos (auditoría I1)

- **Pantalla `/avisos`** (`src/app/avisos/page.tsx`): «Te toca» (avisos que piden hacer algo y aún no se ha hecho), «Novedades» (sin leer) y «Anteriores». Cada aviso lleva fecha y enlaza a `/avisos/[id]` (route handler: lo marca como leído y redirige a su pantalla; enlace normal, sin precarga). Arriba, accesos directos a Contratos, Reseñas, Estancias y Mis anuncios.
- **Contador** (`getNotificationCount()` → RPC `my_notification_count`): en la cabecera («Avisos») y en la barra inferior. **La pestaña «Reseñas» del móvil pasó a ser «Avisos»** (decisión 78); en escritorio hay además «Contratos» y, desde `lg`, «Reseñas».
- **La base de datos decide qué está atendido** (`20261120000100_notifications_inbox.sql`, columna `notifications.resolved_at`; el usuario solo puede escribir `read_at`):
  - `private.notification_needs_action(kind)` es la única lista de avisos que piden acción (firmar, confirmar inventario, llaves, devolución, liquidación). El resto son novedades: dejan de contar al leerlas.
  - Triggers `*_resolve_notifications` en `contracts`, `contract_inventories`, `contract_deposits` y `contract_settlements` marcan el aviso como atendido cuando ocurre lo que pedía. **Si añades un aviso que pida acción, añádelo a esa lista y a su trigger**, o se quedará pendiente para siempre.
  - `private.notifications_before_insert`: un aviso nuevo sustituye a los vigentes iguales o del mismo asunto (mismo usuario y misma URL): no se acumulan repetidos. **La URL del aviso es su «asunto»**: los triggers buscan por ella.
  - `my_notifications()` devuelve `needs_action` y `pending`; `groupNotifications()` (`src/lib/notifications/group.ts`) los reparte.
- **Aviso `stay_to_close`** (4B): pide acción; lo crea `private.sync_stay_end_notices(usuario)`, que llaman `my_notifications()` y `my_notification_count()` antes de responder (por eso son `volatile`): **no depende de la tarea diaria** y se crea una sola vez por estancia y persona (anfitrión e inquilino). Lo da por atendido el trigger `stays_resolve_notifications` cuando la estancia deja de estar activa. URL: `/mis-estancias?cerrar={estancia}`. `review_hidden` y `review_restored` son novedades.
- Los avisos anteriores a este cambio se archivaron (no se migran). Los de reseñas (`review_window_*`) son novedades con URL `/mis-resenas`.
- Tests: `tests/db/notifications.test.ts`, `tests/unit/audit-block2.test.ts` y el e2e de contratos (contador, enlace y atendido al firmar).

## Reseñas (interfaz y moderación)

- **Rutas:** `/mis-resenas` (pendientes con fecha límite y enviadas con su estado; los avisos se fueron a `/avisos`), `/resenas/nueva?estancia=…&sujeto=…` (formulario según la relación) y `/admin` (solo admins; a los demás les devuelve 404).
- **Qué puede reseñar cada uno:** `reviewTargets()` en `src/lib/reviews/targets.ts`, espejo del trigger. `getMyReviewTasks()` lo cruza con `get_review_window` y con las reseñas ya escritas.
- **Formulario:** criterios de 1 a 5 según la relación (`CRITERIA_BY_RELATIONSHIP`, iguales que en la BD), valoración general y texto de 50 a 1500 caracteres. El mismo esquema Zod se usa en cliente y servidor. Tras enviar: «Se publicará cuando la otra parte opine o el [fecha]», o «ya es pública» si la contraparte ya había reseñado.
- **Respuesta pública:** tabla `review_responses`, una por reseña y sin UPDATE ni DELETE. Responde el reseñado (o el propietario si la reseña es del inmueble), y solo sobre reseñas publicadas.
- **Denuncias:** botón en cada reseña. El motivo `personal_data` **oculta la reseña cautelarmente** (RLS + `private.review_is_hidden`, que también la saca de las medias) hasta que un admin la revisa. El resto de motivos no ocultan nada. Hay un límite de 10 denuncias al día por usuario y una denuncia abierta por persona y reseña.
- **El autor de una reseña oculta se entera** (auditoría 4B, duda 5; migración `20261124000100_audit_block4b.sql`): al entrar la primera denuncia `personal_data`, el trigger `reports_after_insert_notify` le pone el aviso `review_hidden` (motivo y vía para responder: el canal de reclamaciones de las condiciones; **no dice quién la denunció**) y `reportReview` le envía `reviewHiddenEmail` (por `emailUser`, el uso 1 de service_role; lee la reseña **antes** de denunciar, porque después quien denuncia ya no puede verla). El autor ve su estado real: `my_hidden_reviews()` → «Oculta mientras la revisamos» en `/mis-resenas` y en la tarjeta (`hiddenReviewIds`). Si un admin descarta la denuncia, aviso `review_restored` («Tu reseña vuelve a verse»).
- **Moderación (`/admin`):** descartar la denuncia, o eliminar la reseña (`delete_review`, **solo admins**: queda la constancia con motivo y fecha, sin el texto) y cerrar sus denuncias. También muestra las señales de posible autorreseña.
- **Solicitar la retirada de una reseña propia** (auditoría I11, migración `20261122000100_review_withdrawal_requests.sql`):
  - Botón «Solicitar retirada» (`WithdrawalRequestForm`, en `review-interactions.tsx`) en «Reseñas que he escrito» y en la tarjeta de la reseña cuando la mira quien la escribió. Motivo obligatorio (10 a 1000 caracteres, `withdrawalRequestSchema`). **Pulsarlo no borra ni oculta nada.**
  - **No es un sistema nuevo:** es una fila de `reports` con el motivo `author_withdrawal` (`WITHDRAWAL_REASON`; no está en `REPORT_REASONS`, así que nadie lo puede elegir al denunciar). El trigger `private.reports_before_insert` exige que la reseña sea de quien lo pide, que no esté eliminada y que haya motivo. Valen los límites de siempre: 10 denuncias al día y una abierta por persona y reseña. Rechazada una, se puede volver a pedir.
  - **`delete_review` ya solo sirve a un admin**: al autor le responde «Las reseñas no se pueden borrar. Puedes solicitar su retirada…». No vuelvas a crear una forma de que el autor borre su reseña.
  - En `/admin` sale en «Denuncias abiertas» con su etiqueta y los botones «Rechazar solicitud» / «Retirar reseña» (las mismas acciones `dismissReport` y `removeReview`). Al retirarla desde la solicitud, el motivo guardado es «Retirada a petición de quien la escribió: …»; si se elimina por la denuncia de otra persona o por una notificación del canal público, es «Moderación: …» y la solicitud abierta se cierra igualmente (el autor recibe un solo aviso).
  - **Decisión al autor:** aviso in-app `report_decision` con URL `/mis-resenas?retirada={reseña}` (una por reseña, para que no se pisen; «No hemos retirado tu reseña» / «Hemos retirado tu reseña»; migración `20261122000200_review_withdrawal_notice_texts.sql`), que pone el trigger `private.reports_after_update_log`, y email `withdrawalDecisionEmail` (por `emailUser`, el uso 1 de service_role). El autor **no** recibe además el aviso «eliminada por moderación» (`private.reviews_after_update_log` lo omite si hay una solicitud suya abierta). `/mis-resenas` enseña «Retirada solicitada el…» o, si se rechazó, el motivo.
  - Tests: `tests/db/review-withdrawal.test.ts`, `tests/unit/audit-block3.test.ts` y `tests/e2e/audit-block3.spec.ts` (de principio a fin: pedir, rechazar, volver a pedir y retirar).
- **Señales anti-abuso:** HMAC-SHA256 de la IP y del navegador (`SIGNAL_SECRET`), nunca en claro. Se registran al entrar, al registrarse y al reseñar (`record_signal`). `admin_review_flags()` lista las reseñas en las que autor y sujeto comparten IP o navegador. Es un indicio, no una prueba: puede tratarse de compañeros que comparten wifi.
- **Avisos de ventana:** `GET /api/cron/review-windows` (Vercel Cron, diario a las 08:17 UTC, en `vercel.json`, protegido con `Authorization: Bearer CRON_SECRET`). Avisa por email y en la app cuando se abre la ventana y 3 días antes de que se cierre. Es idempotente gracias a `review_window_notices`. **Segundo uso acotado de service_role.** La misma tarea lleva los plazos de la fianza (ver «Contratos (fase 3)»).
- **Patrón de UI tras Server Actions en la misma página:** devolver el resultado y hacer `router.refresh()` en el cliente, mostrando ya lo confirmado por el servidor (respuesta publicada, cambio de estado recibido por Realtime). Revalidar la propia página desde la acción podía dejar el formulario «pendiente» para siempre.

## SEO técnico e indexación (fase 7a)

- **Una sola variable de indexación: `INDEXING_ENABLED`** (alias `indexing`, que manda si existe y no está vacío; `src/lib/seo/indexing.ts`). **Apagada por defecto** y con cualquier valor que no sea `true`, `1` o `si`.
  - **Apagada (web de pruebas):** TODAS las respuestas llevan `X-Robots-Tag: noindex, nofollow` (lo pone `src/middleware.ts`, también en robots.txt, sitemap e imágenes) y `<meta name="robots">` desde el layout; `robots.txt` es `Disallow: /` y no anuncia el sitemap; `sitemap.xml` sale vacío.
  - **Encendida:** se indexa lo público. Siguen con `noindex` (función `robotsTagFor`): perfiles de personas (`/perfil…`), zonas con sesión, acceso, `/estado`, `/denunciar`, `/api`, `/og` y la **búsqueda con filtros** (`/anuncios?…` → `noindex, follow`; la canónica es `/anuncios`). `robots.txt` cierra lo mismo y apunta a `<URL pública>/sitemap.xml`.
  - **Cómo se enciende el día del lanzamiento:** (1) en Vercel, `siteurl` = `https://<dominio definitivo>` (sin ella, las URL absolutas salen de la cabecera Host: solo vale en pruebas); (2) añadir `INDEXING_ENABLED=true` en el entorno de **producción** (nunca en el de pruebas); (3) volver a desplegar; (4) comprobar `/robots.txt`, `/sitemap.xml` y que `/habitaciones/lugo` ya no lleva `noindex`; (5) dar de alta el sitemap en Google Search Console. Para apagarlo, quitar la variable. `robots.ts` y `sitemap.ts` son `force-dynamic` a propósito: leen la variable en cada petición.
  - Cuidado al tocar metadatos: una página que ponga `robots: undefined` en su `metadata` **tapa** el `noindex` del layout. Solo hay que incluir la clave `robots` si hay algo que decir (ver `pageMetadata`).
- **URL absoluta siempre de la variable pública** (`getBaseUrl()` en `src/lib/seo/site.ts`, que usa `getSiteUrl()`): sitemap, robots, canonical, Open Graph y JSON-LD. Ninguna URL escrita a mano; `metadataBase` del layout sale de ahí.
- **Páginas de ciudad:** `/habitaciones/[ciudad]` (tipo `room`) y `/pisos/[ciudad]` (tipo `flat`), con la lista de `SEO_CITIES` en `src/lib/seo/cities.ts` (Lugo, A Coruña, Madrid y Barcelona; para añadir una, su nombre oficial de `cities.ts`: slug y provincia salen solos, y entra en el sitemap y en los enlaces). Una ciudad fuera de la lista, 404. Hasta 24 anuncios (`getCityPageData`); con 0, mensaje útil con enlaces a `/publicar` y a «busco». Título, descripción y H1 por tipo en `cityPageCopy` (lleva «habitaciones en alquiler», «pisos compartidos» y la ciudad). La portada enlaza a estas páginas desde las ciudades del piloto.
- **Metadatos** (`src/lib/seo/metadata.ts`, `pageMetadata`): título, descripción, canonical, Open Graph y tarjeta de Twitter. El `openGraph` de una página **reemplaza** al del layout, por eso se rellena entero. La ficha lleva el **precio al principio de la descripción** (es lo que ve WhatsApp).
- **Tarjetas para compartir:** con foto, `og:image` es la foto servida por el optimizador de Next (`/_next/image?…&w=1200`, **JPEG** para los rastreadores: WhatsApp y otros no siempre leen WebP). Sin foto, o en las ciudades y la portada: `/og/anuncios/[id]`, `/og/ciudad/[segmento]/[slug]` y `/og/inicio` (`ImageResponse`, 1200×630, marrón de marca con título y precio, `force-dynamic`). El texto no admite WebP en `ImageResponse`: por eso no se pinta la foto dentro de la tarjeta.
- **Datos estructurados (JSON-LD)** (`src/lib/seo/json-ld.ts`, funciones puras; `src/components/seo/json-ld.tsx` pone el `nonce`): ficha = `["Product","Room"|"Apartment"]` con `Offer` (precio mensual), `aggregateRating` si hay reseñas, imágenes y `BreadcrumbList`; ciudad = `CollectionPage` + `ItemList` + migas. **Nunca dirección exacta, código postal, piso/puerta ni coordenadas**: `address` lleva solo localidad, región y país, y las funciones ni reciben la dirección (hay test). Los «busco» no llevan JSON-LD. Un bloque `application/ld+json` es un dato y la CSP no lo bloquea; lleva el nonce igualmente, y `<` va escapado.
- **Los «busco» y los perfiles no se indexan ni entran en el sitemap** (son personas): decisión conservadora de esta fase. El sitemap (`src/app/sitemap.ts`) lleva portada, `/anuncios`, las 8 páginas de ciudad y los anuncios activos de habitación y piso (hasta 5.000). Las páginas legales siguen con `noindex` mientras sean borradores.
- **Metadatos en el `<head>`:** `htmlLimitedBots: /.*/` en `next.config.ts`. Sin ello, Next envía el título y la descripción dentro del `<body>` a quien no sea un buscador conocido (Lighthouse bajaba el SEO a 91 y WhatsApp o rastreadores nuevos podrían no leerlos).
- **Auditoría** (`docs/REVISION-FASE-7.md`, capturas en `docs/capturas-fase-7/`): `scripts/auditoria/lighthouse.sh` (Lighthouse móvil; instalar `lighthouse@12` fuera del proyecto), `pantallas.mjs` (capturas 375 px y axe de 52 pantallas, con un circuito de contrato en la BD **local**) y `fotos-de-ejemplo.mjs` (sube fotos de ejemplo a la BD local para medir con portadas reales). Los tres se niegan a funcionar contra algo que no sea local. `axe-core` y `lighthouse` no son dependencias del proyecto.
- **Auditoría exploratoria de la web de pruebas (noviembre de 2026):** `docs/AUDITORIA-PRUEBAS-2026-11.md` (hallazgos por gravedad con pasos para repetirlos, dudas de producto y posibles preguntas legales; cada hallazgo arreglado lleva «✅ Arreglado»). Las cuentas y los datos creados llevan «[AUDITORÍA]». Arreglados: bloque 1 (B1, B2, I5, I6 y los menores 20, 24 y 25), bloque 2 (I1 a I4, I7 a I9 e I15), «Recuperar contraseña» (I12), bloque 3 (I10, I11 e I13), bloque 4A (menores 1 a 16, 19, 21, 22, 23, 26 y 27, y las dudas 4, 6, 7, 8, 9 y 10) y bloque 4B (menores 17 y 18 y dudas 1, 2, 3 y 5). Queda solo I14 (espera al abogado).
- **Tests:** `tests/unit/seo.test.ts` y `tests/e2e/seo.spec.ts`. El e2e levanta **dos servidores** (`playwright.config.ts`): el normal (puerto 3000, indexación apagada) y otro en el 3100 con `INDEXING_ENABLED=true` y `NEXT_PUBLIC_SITE_URL=https://convivo.example.test`.

## Operación (fase 8a)

- **CI** (`.github/workflows/ci.yml`): en cada push y pull request.
  - Trabajo «comprobaciones»: `lint`, `typecheck`, `npm test` (unitarios y PGlite) y `build`.
  - Trabajo «e2e»: levanta un **Supabase local** en la máquina de GitHub (`supabase start -x …`, con migraciones y seed), escribe `.env.local` con sus claves de desarrollo, más `CRON_SECRET` y `SIGNAL_SECRET` aleatorios, y pasa `playwright test` completo.
  - Trabajo «secretos»: **gitleaks 8.30.1** recorre **todo el historial de git** (`fetch-depth: 0`) y falla si encuentra una clave o un secreto. Se descarga del release oficial con el **SHA-256 fijado** en el workflow y se comprueba antes de usarlo (no se usa su GitHub Action, que pide licencia en cuentas de organización). Va con `--redact=100`: **el valor encontrado nunca sale en el log**, y no se sube ningún informe. Estado al instalarlo (17-nov-2026): 134 commits, 0 hallazgos con las reglas por defecto, así que **no hay `.gitleaks.toml`**; si algún día salta un falso positivo, se crea con `[extend] useDefault = true` y una excepción mínima y justificada (nunca se desactiva el trabajo). Si salta un secreto real: parar, **rotar la clave a mano** en Supabase o Vercel (nunca por el chat) y no reescribir el historial sin decidirlo en la planificación. Para actualizar gitleaks: nueva versión y nuevo hash en `ci.yml`.
  - **No necesita ni usa ninguna clave real** y nunca toca «Convivo pruebas» ni producción.
  - Si falla, sube el informe de Playwright como artefacto (7 días).
  - Duración: unos 5 minutos.
- **Sentry** (`@sentry/nextjs` 11, fijado a una versión de más de dos semanas):
  - **Apagado si no hay DSN** (`NEXT_PUBLIC_SENTRY_DSN`, alias `sentrydsn`; `next.config.ts` lo copia al navegador). Sin DSN no se inicializa nada, el navegador no descarga su código (`src/instrumentation-client.ts` lo importa bajo demanda) y la CSP no abre `connect-src` a Sentry (`buildCsp({ sentryOrigin })`).
  - Ficheros: `src/instrumentation.ts` (servidor y Edge, más `onRequestError`), `src/instrumentation-client.ts`, `src/lib/monitoring/sentry-options.ts` (todo lo configurable, con funciones puras y probadas) y `src/lib/monitoring/report.ts` (lo usan `error.tsx` y `global-error.tsx`).
  - **Sin datos personales.**
    - **En la v11, `sendDefaultPii` ya no existe y, sin configurar, `dataCollection` lo recoge TODO**: por eso `dataCollection` va con todo apagado.
    - Además `beforeSend`, `beforeBreadcrumb` y `beforeSendSpan` (los tramos de rendimiento van por streaming; `beforeSendTransaction` se ignora) quitan usuario, IP, cookies, cabeceras, cuerpos y parámetros de URL, y tapan emails, teléfonos, UUID y tokens (`maskText`, `cleanUrl`, `scrubEvent`, `scrubSpan`).
    - **Sin Replay.**
  - Muestreo de rendimiento del 2 % (`SENTRY_TRACES_SAMPLE_RATE`, como mucho 0,1).
  - **Límite de envíos:** 10 por hora en cada pestaña y 30 por minuto en cada instancia del servidor. Más el límite por clave en Sentry (150 al día) para no pasar de la cuota del plan gratuito.
  - **Monitor de la tarea diaria:** `GET /api/cron/review-windows` va dentro de `Sentry.withMonitor("review-windows", …)` con el mismo cron que `vercel.json` (hay un test que lo comprueba). Si falla la consulta, **lanza** (antes respondía 500), para que el monitor marque la ejecución como fallida.
  - Con la organización en la UE, el DSN es `o….ingest.de.sentry.io`. Ojo: Sentry guarda en EE. UU. los avisos de las tareas programadas y la configuración, sin datos de personas. Ya consta como encargado en `/privacidad` (borrador).
  - No se usa `withSentryConfig`, así que no se suben *source maps* y las trazas del navegador salen minificadas (idea aparcada).
- **`GET /api/salud`:** 200 `{ok:true}` si la web y la base de datos responden (un recuento de anuncios públicos con la clave pública, sin sesión) y 503 si no. `no-store`, sin detalles. Es la URL del único monitor de disponibilidad del plan gratuito de Sentry. La página humana sigue siendo `/estado`.
- **Documentos de operación:**
  - `docs/DEPLOY.md`: montar producción paso a paso, para no técnicos.
  - `docs/COPIAS-DE-SEGURIDAD.md`: las copias de Supabase **no incluyen los ficheros de Storage**; copia mensual propia con `supabase db dump` y `rclone` por S3; prueba trimestral; cómo evitar que reaparezcan las cuentas borradas al restaurar.
  - `docs/CHECKLIST-LANZAMIENTO.md`: única lista de lo que falta antes de abrir.
  - `docs/PESO-DE-LAS-FOTOS.md`: medición; se repite con `scripts/auditoria/peso-fotos/`, solo en local.
- **Orden de despliegue: primero la migración, después el código** (decisión 79). En pruebas, Claude Code aplica la migración a «Convivo pruebas» ANTES de subir el código que la usa; en producción, se pega en el SQL Editor antes de publicar (`docs/DEPLOY.md`). Las migraciones se escriben para que el código anterior siga funcionando mientras tanto (añadir antes de quitar).
- **Producción se instala por el editor SQL** (`instalar-base-de-datos.sql` una vez y después cada migración nueva a mano, anotada en `DEPLOY.md`). **Nunca `db push` ni seed en producción.** Claude Code no toca producción: solo aplica migraciones a «Convivo pruebas».
- **Skills de Supabase** (`.claude/skills/`, copias **sin modificar** de https://github.com/supabase/agent-skills, MIT, commit `c9be0e931b7930f7d02126d04774d904c381e7d7`; origen y cómo actualizarlas en `.claude/skills/ORIGEN-SKILLS.md`):
  - `supabase` (seguridad, RLS, auth, CLI, depuración) y `supabase-postgres-best-practices` (rendimiento, esquema, bloqueos). Cárgalas al escribir o revisar SQL, RLS, migraciones o código de Supabase.
  - Son solo Markdown (revisadas el 17-nov-2026: sin scripts ni ejecutables). Sin plugin, sin marketplace y sin hooks: **no se actualizan solas**.
  - **Gana siempre este fichero.** Cosas de las skills que NO se aplican aquí:
    - Crear un `.mcp.json` para conectar el MCP de Supabase, o usar `supabase login`/MCP con un proyecto real: Claude Code no toca producción ni usa claves personales (decisión 59). Las claves nunca van en el chat.
    - Cambiar el esquema con `execute_sql` o `supabase db query` y generar la migración después con `supabase db pull`: aquí las migraciones son ficheros SQL en `supabase/migrations/`, con test en `tests/db/`, y solo se aplican a «Convivo pruebas».
    - «Prefiere `SECURITY INVOKER`»: las RPC de Hommie son `security definer` a propósito (decisiones 15, 17 y 39), siempre con `set search_path = ''`, permisos mínimos y el test de lista blanca de funciones.
    - `references/skill-feedback.md` (abrir una incidencia **pública** en el GitHub de Supabase): nunca sin preguntar antes al usuario, y sin nombres, rutas, datos ni código de Hommie.
  - Para la skill de Postgres, lo que ya está decidido aquí (`(select auth.uid())` en las políticas, RLS en todas las tablas, `revoke all` + `grant` mínimo) coincide con lo que recomienda. Lo nuevo que sugiera (índices, consultas, bloqueos) va a «Ideas aparcadas» si queda fuera del bloque.

## Diagnóstico y errores

- **`/estado`**: página de diagnóstico para quien despliega. Dice si existen las variables (nunca su valor), si la base de datos responde, si la instalación SQL está completa (comprueba objetos de la última migración) y si funciona el login. Tiene `noindex`.
- **`error.tsx`, `global-error.tsx` y `not-found.tsx`**: pantallas de error con la marca, botón de reintentar y el código del error (digest), que sirve para buscarlo en los logs de Vercel.

## Seguridad y RGPD

- **Cabeceras** (`src/lib/security/headers.ts`): CSP con un **nonce por petición**, que pone `src/middleware.ts` en la respuesta y en la petición para que Next.js firme sus `<script>`. Así `script-src` no lleva `'unsafe-inline'` (`'strict-dynamic'` deja cargar los trozos que pide Next). Funciona porque todas las páginas se generan en cada petición; **una página estática nueva no tendría nonce** y sus scripts se bloquearían. `style-src` sí lleva `'unsafe-inline'` por los atributos `style` de React y `next/image`. `connect-src` e `img-src` permiten el host de Supabase (https y wss para Realtime). Las fijas (HSTS, nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options, COOP) van en `next.config.ts`.
- **Límite de intentos de acceso** (`auth_attempts`, RPC `auth_rate_allowed` y `auth_rate_failed`, `src/lib/security/rate-limit.ts`): por huella HMAC de la IP y del email normalizado (`SIGNAL_SECRET`). Login: 8 fallos por cuenta o fallos con 30 cuentas distintas por IP en 15 min (solo cuentan los fallos). Registro: 3 por email y 60 por IP a la hora. Enlace mágico: 5 por email y 60 por IP a la hora. Recuperar contraseña: lo mismo que el enlace mágico, con contador propio (`password_reset`, migración `20261121000100_password_reset_rate_limit.sql`). El mensaje es el mismo exista o no la cuenta. Sin `SIGNAL_SECRET`, o si la BD falla, deja pasar (sigue el límite propio de Supabase Auth). En local, `npx supabase db reset` vacía los contadores.
- **Mis datos** (`GET /api/mis-datos`, `src/lib/account/export.ts`): JSON descargable con perfil, anuncios con su dirección, intereses, mis mensajes, estancias, reseñas escritas y recibidas ya publicadas, avisos, bloqueos, denuncias hechas, contratos, inventarios, seguimiento de la fianza y su liquidación. Se lee con la sesión del usuario: RLS garantiza que no sale nada ajeno. Sin sesión, 401.
- **Borrar mi cuenta** (`/cuenta`, acción `deleteAccount`): pide escribir BORRAR (Zod y la BD lo comprueban), borra con la sesión del usuario sus ficheros de `avatars` y `listing-photos` y llama a `delete_my_account('BORRAR')`, que borra la fila de `auth.users`. El trigger `on_auth_user_deleted` → `private.anonymize_user()` hace el resto, **también si se borra el usuario desde el panel de Supabase**:
  - el perfil queda como «Usuario eliminado», sin datos y con `deleted_at`. Ya no cuelga en cascada de `auth.users`;
  - las reseñas escritas y recibidas se conservan intactas (siguen siendo inmutables) y las medias no cambian;
  - se borran conversaciones (intereses y mensajes en ambos papeles), avisos, bloqueos, lecturas, señales y participaciones sin confirmar;
  - los anuncios sin estancias se borran; los que tienen estancias se cierran sin dirección, fotos ni descripción (la variable de sesión `convivo.anonymizing` deja al guardián tocar un anuncio cerrado solo en ese momento);
  - las denuncias hechas se conservan sin su texto libre.
- **Cuentas que se borran y vuelven** (`20261109000100_returning_accounts.sql`):
  - Al borrar, `private.handle_user_deleted` guarda en `private.deleted_account_traces`, durante 2 años, una huella HMAC del email (`private.email_fingerprint`, clave generada en la BD en `private.app_secrets`; nunca el email), las huellas de IP y navegador de `user_signals` y el número de reseñas negativas (nota ≤ 2).
  - Si alguien se registra con el mismo email (sin distinguir mayúsculas ni espacios), `private.handle_new_user` enlaza la cuenta nueva con la anterior (`profiles.restored_from`, no editable por el usuario).
  - `profile_lineage(id)` devuelve la cadena de cuentas. `profile_review_stats` y `getReceivedReviews` la usan, así que el historial vuelve sin tocar ninguna reseña (siguen siendo inmutables). El perfil muestra «Volvió a Hommie con el mismo email».
  - Las cuentas de menos de 90 días llevan «Cuenta nueva» en el perfil.
  - `admin_returning_account_flags()` (solo admin) lista las cuentas de los últimos 6 meses que comparten IP o navegador con una cuenta borrada que tenía reseñas negativas. Es un indicio, no una prueba. Sale en `/admin`, en «Posibles cuentas reabiertas».
- **Textos legales** (`/privacidad`, `/terminos`, `src/components/legal/legal-page.tsx`): BORRADORES con el aviso «Borrador pendiente de revisión legal» y huecos `[POR COMPLETAR]`. Enlazados desde el registro y el pie (el pie se ve también en móvil, con hueco para la barra de pestañas).
- **Cookies:** solo las de sesión de Supabase (`sb-…`), que son técnicas e imprescindibles; por eso **no hay banner de cookies**. Un e2e lo comprueba. Si algún día se añade analítica o publicidad, hará falta banner y consentimiento previo.
- **Anti-discriminación en anuncios** (`src/lib/listings/discrimination.ts`, único fichero con la lista): se rechazan en título, descripción y zonas las **exclusiones** por origen, nacionalidad, etnia, religión u orientación sexual («solo españoles», «no extranjeros», «abstenerse gitanos», «nacionalidad española»…). El texto se normaliza (minúsculas, sin tildes, signos ni espacios dobles) y se busca la exclusión, no la palabra suelta: «hablamos español» o «barrio chino» pasan. Va en `listingTextSchema` (Zod), que usa `publishErrors()`: el asistente lo marca en vivo y el servidor lo vuelve a comprobar al guardar o publicar. Para ampliarla, añade palabras a `ONLY_GROUPS`, `EXCLUDED_GROUPS` o `FORBIDDEN_PHRASES` y un caso en `tests/unit/discrimination.test.ts`.
- **Sexo («solo chicas/chicos»):** el campo cerrado `listings.cohabitation` y el filtro `convivencia` **se quitaron** (migración `20261114000100_remove_cohabitation.sql`, que borra la columna, su CHECK y el tipo; con ello se limpian los valores ya guardados) por riesgo con la Ley 15/2022. Lo que cada anunciante escriba en su descripción sigue siendo libre y el filtro anti-discriminación no se toca (`hasGenderRestriction` sigue existiendo y probado).
- **Anti-fraude** (`listing_flags`, trigger `listings_fraud_flags` → `private.flag_listing`): al publicar o cambiar un anuncio activo se marca para revisión si su texto parece una estafa (`private.scam_phrase`: Western Union, MoneyGram, «paga por adelantado», «estoy en el extranjero», «te mando las llaves»…) o si el precio es menor que la mitad de la mediana de anuncios activos del mismo tipo en la ciudad (mínimo 5 comparables), o en la provincia, o, sin comparables, menor de 120 € (habitación) o 250 € (piso). **No despublica ni avisa al anunciante.** Solo los admins ven las marcas (`/admin`, «Anuncios marcados») y las resuelven con `admin_resolve_listing_flag(id, 'dismiss' | 'close_listing', nota)`.
- **Control previo de datos personales** (`src/lib/moderation/personal-data.ts`, único fichero con los patrones; tests en `tests/unit/personal-data.test.ts` y `tests/db/personal-data.test.ts`):
  - **Dónde se aplica:** anuncios (título, descripción, zonas y barrio: `listingPersonalDataSchema` → `listingTextErrors()`, que usa `publishErrors()` y también `saveListing`, así que **ni el borrador se guarda** con datos personales), reseñas (`reviewSchema`), respuestas públicas (`responseSchema`) y `bio` del perfil (`profileSchema`, con `withoutPersonalData`). **No** se toca el chat ni la dirección exacta del anunciante (`listing_addresses`, campo privado).
  - **Qué detecta:** teléfonos (espacios, puntos, guiones, paréntesis, +34/0034, internacionales y escritos con letras), emails (también «arroba», «(at)»), DNI/NIE, IBAN (ES sin validar el control; otros países con mod 97) y tarjetas (Luhn y grupos de 4+ cifras, para no confundir rachas de fechas), enlaces y usuarios de WhatsApp, Telegram, Instagram, etc. (`SOCIAL_DOMAINS`, `@usuario`) y direcciones exactas (tipo de vía + nombre + número, «3º B», «piso 3, puerta B»). Precios, m², fechas, años, códigos postales y n.º de habitaciones o plantas no saltan (hay tests de ambos lados). Para ampliar, añade patrones en ese fichero y un caso en cada lado del test.
  - **Resultado = solo el tipo** (`findPersonalData` → `PersonalDataKind[]`), nunca el dato; el mensaje nunca lo repite (hay test). Todos empiezan con `PERSONAL_DATA_PREFIX` («Parece que el texto incluye…»); el asistente los marca en vivo por ese prefijo. Cada contexto explica el porqué (`listing`: «el contacto va por el chat de Hommie»; `review`: públicas y no se pueden editar; `profile`: perfil público). `PERSONAL_DATA_HINT` es la frase visible en los formularios.
  - **Respaldo en BD solo para reseñas y respuestas** (inmutables, sin corrección posible; la API se puede llamar directamente): migración `20261118000100_review_personal_data.sql`, `private.contains_personal_data()` y trigger `reviews_personal_data` / `review_responses_personal_data` (solo altas de usuario; `auth.uid()` nulo, es decir seed y service_role, se salta). Solo patrones claros: teléfono, email, DNI/NIE e IBAN español. Direcciones, redes y tarjetas quedan solo en la app (más riesgo de falso positivo). **Si cambias un patrón de esos cuatro tipos, cambia también la función SQL.** Anuncios y biografía no llevan trigger: se pueden editar.
  - Lo ya publicado no se modifica; lo retroactivo lo cubre el canal de denuncias.
- **Datos sensibles de terceros (bloque Russmedia, TJUE C-492/23):** `SENSITIVE_DATA_NOTICE` (en `src/lib/moderation/personal-data.ts`, texto acordado) se muestra con `<SensitiveDataNotice context=… />` (desde el 4A, `SENSITIVE_DATA_NOTICES` cambia solo la consecuencia: «la reseña puede ocultarse», «la respuesta puede retirarse», «ese texto puede retirarse de tu perfil») (`src/components/moderation/`) bajo el campo de la reseña, de la respuesta pública y de la biografía. **Solo avisa**: no se detecta nada sensible (no es fiable con patrones) y no se añadieron patrones. El motivo `personal_data` de `REPORT_REASONS` y de `NOTICE_REASONS` nombra los datos sensibles de terceros. Siguen la ocultación cautelar (decisión 33) y `/denunciar`. `/terminos` (§4, §5, nueva §6 «Tu contenido») y `/privacidad` (§2, §3, §6) se ajustaron de forma mínima: uso del contenido solo para prestar el servicio, Hommie puede ocultar o retirar contenido con datos de terceros y cómo notificarlo; siguen en borrador. Hay tests del texto del aviso y del motivo.
- **Horas del chat** (auditoría I9): `chat-thread.tsx` formatea con `timeZone: "Europe/Madrid"`. Cualquier fecha que se pinte en un componente de cliente tiene que llevar la zona horaria, o servidor (UTC) y navegador no coinciden y React da el error 418.
- **Aviso en el chat:** «Nunca pagues antes de ver el piso», fijo en cada conversación (`chat-thread.tsx`).
- **Registro de moderación** (`moderation_log`): append-only. Un trigger impide UPDATE, DELETE y TRUNCATE a cualquier rol, también service_role, igual que con las reseñas. Lo escriben solo la BD: los triggers de `reports` (denuncia descartada o resuelta) y de `reviews` (reseña eliminada o retirada por un admin; el autor ya no puede borrar la suya) y la RPC de las marcas de fraude. Guarda quién (`auth.uid()`), qué, sobre qué y cuándo. Solo lo leen los admins (`/admin`, últimas 50 acciones).
- **Mayoría de edad y aceptación:** el registro exige marcar «Tengo 18 años o más» (`isAdult`) y aceptar las condiciones. Se guardan en `raw_user_meta_data` `terms_version` (`TERMS_VERSION` en `src/lib/validation/auth.ts`, cámbiala al modificar las condiciones), `terms_accepted_at` y `adult_declared_at`, como constancia. Nunca se pide DNI.
- **Edad:** el perfil guarda `profiles.birth_year` y muestra la edad (`ageFromBirthYear`, puede ir un año por delante hasta el cumpleaños). No se guarda la fecha completa porque el perfil es público. El trigger `private.profiles_check_age` exige 18 años o más (un CHECK no puede usar la fecha actual).
- **Canal público de denuncias (DSA arts. 16-18)** (`/denunciar`, `legal_notices`, `src/lib/moderation/notices.ts`):
  - Cualquiera, **también sin cuenta**, notifica un anuncio, un perfil o una reseña con su enlace, el motivo, la explicación (≥ 30 caracteres), nombre, email y declaración de buena fe. Hay enlaces desde el pie, cada ficha, cada perfil y cada reseña (para quien no ha iniciado sesión).
  - **Solo enlaces de Hommie** (auditoría I13): `checkNoticeUrl()` admite `hommie.es`, `www.hommie.es` y el dominio de la propia web (`noticeAllowedHosts(getSiteUrl())`: el de pruebas, o localhost). Un enlace ajeno o un texto que no es un enlace no se envían y el campo dice cuál de las dos cosas pasa. Se avisa al salir del campo y **manda el servidor** (`submitNotice`), que no llama a la base de datos. Los enlaces internos «Notificar…» llegan como ruta y la página los completa (`absoluteNoticeUrl`). La función SQL no comprueba el dominio (aparcado).
  - `submit_legal_notice()` (anon incluido) valida que el contenido exista, limita a 10 por email y 20 por IP al día (`auth_attempts`, tipo `legal_notice`) y devuelve una referencia. Se envía un **acuse por email** (`noticeReceivedEmail`).
  - Objetivo interno de **72 h** (`due_at`): en `/admin`, las vencidas salen en rojo. Hay un recordatorio del art. 18: avisar a las autoridades si hay peligro para alguien.
  - El admin decide con **motivo obligatorio** (`admin_decide_legal_notice`) y, si acepta, puede retirar el contenido en el mismo paso: cerrar el anuncio (`admin_close_listing`) o eliminar la reseña (`delete_review`). Todo queda en `moderation_log`.
  - **Motivación (art. 17):** email con la decisión a quien notificó (`noticeDecisionEmail`) y, si se retira contenido, a quien lo publicó (`contentRemovedEmail`, por `emailUser`, el uso 1 de service_role) más un aviso in-app (`content_removed`). En las denuncias internas, quien denunció recibe la decisión (`report_decision`) y el autor de una reseña eliminada por un admin, el motivo.
  - Para perfiles y otros contenidos la retirada se hace a mano (todavía no hay suspensión de cuentas).
- **Documentos legales en borrador** (`docs/legal/`): `ponderacion-interes-legitimo.md`, `eipd-ligera.md` y `conservacion.md`, con la tabla de conservación y la cuestión pendiente del bloqueo del art. 32 LOPDGDD.
- **Formularios de acceso:** devuelven `values` (nunca la contraseña) para volver a rellenar el email, porque React 19 vacía el formulario al terminar la acción.

## Desarrollo local con Supabase

```bash
npx supabase start            # Postgres 17 + Auth + Storage + Mailpit; aplica migraciones y seed
npx supabase status -o env    # claves para .env.local (API_URL, ANON_KEY, SERVICE_ROLE_KEY)
npx supabase db reset         # recrea la BD desde cero (migraciones + seed)
```

Si la descarga de imágenes desde `public.ecr.aws` está bloqueada (sesiones en la nube), usa `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io npx supabase start -x studio,imgproxy,vector,logflare,edge-runtime,supavisor,postgres-meta`.
Los e2e que tocan datos (`tests/e2e/*`) se saltan solos si no hay `NEXT_PUBLIC_SUPABASE_URL`. Playwright carga `.env.local`. Haz `npm run build` antes de `npm run test:e2e`.

## Variables de entorno

Plantilla en `.env.example`. Los valores reales van en `.env.local` (ignorado por git) o en los ajustes del entorno de la nube o de Vercel. **Nunca** en el chat ni en el repo.

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`: públicas, llegan al navegador. La segunda admite la *publishable key* nueva (`sb_publishable_…`) o la «anon» clásica; las dos están probadas con toda la suite e2e.
- `SUPABASE_SERVICE_ROLE_KEY`: **solo servidor**. Nunca con prefijo `NEXT_PUBLIC_`. Admite la *secret key* nueva (`sb_secret_…`) o la «service_role» clásica.
- **Nombres alternativos aceptados** (el proyecto de Vercel los usa): `projecturl` = `NEXT_PUBLIC_SUPABASE_URL`, `publickey` = `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `secretkey` = `SUPABASE_SERVICE_ROLE_KEY`, `cronsecret` = `CRON_SECRET`, `signalsecret` = `SIGNAL_SECRET`, `siteurl` = `NEXT_PUBLIC_SITE_URL`, `resendkey` = `RESEND_API_KEY`, `emailfrom` = `EMAIL_FROM`, `indexing` = `INDEXING_ENABLED`, `sentrydsn` = `NEXT_PUBLIC_SENTRY_DSN`. Las públicas se copian a `NEXT_PUBLIC_*` en `next.config.ts` (`env`), así que llegan al navegador. **Si existen, los nombres en minúscula tienen prioridad** sobre los estándar, para que una integración de Vercel que cree `NEXT_PUBLIC_SUPABASE_URL` apuntando a otro proyecto no pise la configuración manual. Ojo: Vercel Cron solo envía el secreto si la variable se llama exactamente `CRON_SECRET`.
- `SUPABASE_PROJECT_REF`: solo para `typegen`.
- `NEXT_PUBLIC_SITE_URL`: URL pública para los enlaces de los emails (en local se deduce de la cabecera Host).
- `RESEND_API_KEY`, `EMAIL_FROM`: email transaccional en producción. `MAILPIT_URL`: buzón local (`npx supabase status`).
- `INDEXING_ENABLED` (alias `indexing`): `true` permite que los buscadores indexen la web. **Apagada por defecto**; solo se enciende en producción el día del lanzamiento (ver «SEO técnico e indexación»). Con ella apagada la web de pruebas lleva `noindex` en todo.
- `NEXT_PUBLIC_SENTRY_DSN` (alias `sentrydsn`): opcional; vacío = Sentry apagado. `SENTRY_TRACES_SAMPLE_RATE`: opcional, entre 0 y 0,1 (por defecto 0,02). Ver «Operación».
- `CRON_SECRET`: protege la tarea programada (Vercel lo envía como Bearer). `SIGNAL_SECRET`: clave del HMAC de las señales anti-abuso. Valores aleatorios largos; **no los cambies** una vez en producción, porque los hashes antiguos dejarían de coincidir.

## Base de datos

### Aplicar las migraciones a tu proyecto de Supabase

> **Producción:** solo por el editor SQL, siguiendo `docs/DEPLOY.md` (decisión 59). Las dos opciones de abajo valen para pruebas y desarrollo.

**Opción A, CLI (recomendada para desarrollo):**

```bash
npx supabase login                      # una vez; abre el navegador
npx supabase link --project-ref <ref>   # <ref> = la parte xxxx de https://xxxx.supabase.co
npm run db:push                         # aplica supabase/migrations/ en orden
SUPABASE_PROJECT_REF=<ref> npm run typegen
```

**Opción B, editor SQL del panel (proyecto nuevo):** pega y ejecuta `supabase/instalar-base-de-datos.sql`, que son todas las migraciones en un solo fichero. Se regenera con `npm run db:bundle`, y un test avisa si se queda desfasado. Guía para no técnicos en `docs/VER-EN-EL-MOVIL.md`. No mezcles A y B en el mismo proyecto: la CLI lleva un registro de las migraciones aplicadas y no sabría de las pegadas a mano.

**Datos de ejemplo (solo desarrollo o staging, NUNCA producción):** pega `supabase/seed.sql` en el editor SQL. Crea 8 usuarios `@convivo.test` con la contraseña `convivo-dev-1234`.

**Nombrar a un admin:** `insert into public.admin_users (user_id) values ('<uuid del usuario>');`

### Mapa del esquema

| Tabla | Para qué | Quién lee | Quién escribe |
|---|---|---|---|
| `profiles` | perfil público (1:1 con `auth.users`, creado por un trigger; al borrar la cuenta queda anonimizado con `deleted_at`) | todos | el dueño, solo columnas editables |
| `blocks` | A bloquea a B (desde el chat; se deshace en `/cuenta`). Cierra la conversación y los intereses nuevos entre los dos; no toca contratos, estancias ni reseñas | quien bloquea | quien bloquea |
| `listings` | anuncios room/flat/seeking | todos si `active`; el dueño, todos los suyos | el dueño (solo borra borradores) |
| `listing_addresses` | dirección exacta | el dueño e interesados `accepted` | el dueño |
| `interests` | "me interesa" + máquina de estados | las dos partes | interesado (alta/retirar), anunciante (aceptar/rechazar) |
| `messages` | chat por interés | las dos partes | las dos partes, si `pending` o `accepted`; no se editan |
| `stays` | estancia host + guest | miembros | alta directa; cambios solo por RPC |
| `stay_participants` | compañeros de la estancia | miembros | solo por RPC |
| `reviews` | reseñas | publicadas: todos; el autor, la suya | alta por el autor; inmutables |
| `review_responses` | respuesta pública única a una reseña | todos, si la reseña es pública | el reseñado; inmutable |
| `notifications` | avisos in-app | el propio usuario | sistema (service_role); el usuario solo marca leída |
| `review_window_notices` | registro de avisos enviados (idempotencia) | nadie | service_role |
| `user_signals` | hashes de IP y navegador | nadie (admins vía RPC) | `record_signal()` |
| `conversation_reads` | última lectura de cada conversación | el propio usuario | solo por RPC/trigger |
| `reports` | denuncias y solicitudes de retirada de una reseña propia (motivo `author_withdrawal`) | quien denuncia y admins | quien denuncia (alta); admin (resolver) |
| `admin_users` | administradores | nadie (vía `private.is_admin()`) | SQL a mano |
| `auth_attempts` | huellas de intentos de acceso (límite) | nadie | `auth_rate_allowed()` / `auth_rate_failed()` |
| `listing_archives` | anuncios cerrados que su dueño ha archivado (solo los quita de «Mis anuncios») | el dueño | el dueño (alta solo de un cerrado suyo; baja para devolverlo) |
| `listing_flags` | marcas anti-fraude para revisar | admins | trigger al publicar; resuelve un admin por RPC |
| `moderation_log` | registro de auditoría de moderación (append-only) | admins | solo triggers y RPC; nadie modifica ni borra |
| `legal_notices` | notificaciones de contenido ilegal (DSA), también de personas sin cuenta | admins | `submit_legal_notice()` (anon incluido); decide un admin por RPC |
| `contracts` | contratos de alquiler con firma en Hommie | las dos partes (y admins) | el casero en borrador; después, solo `send_contract`, `sign_contract` y `cancel_contract` |
| `contract_inventories` | inventario de entrada o salida de un contrato firmado | las dos partes (y admins) | alta por una parte; confirmación solo por `confirm_inventory`; bloqueado, inmutable |
| `inventory_items` | elementos del inventario (zona, estado, notas, fotos) | las dos partes (y admins) | las dos partes, mientras el inventario no esté bloqueado |
| `contract_deposits` | seguimiento de la fianza (depósito, llaves, plazo, devolución), sin la ruta del resguardo | las dos partes (y admins), por columnas | solo por RPC; inmutable al anotar o confirmar |
| `contract_deposit_events` | cronología de la fianza y de su liquidación (append-only) | las dos partes (y admins) | solo las RPC y la tarea diaria |
| `contract_settlements` | liquidación de salida de la fianza (una por contrato) | las dos partes (y admins) | solo por RPC; bloqueada al confirmar las dos, inmutable |
| `settlement_items` | partidas de la liquidación y respuesta del inquilino | las dos partes (y admins) | solo por RPC |

RPC (`supabase.rpc(...)`): `confirm_stay`, `cancel_stay`, `end_stay`, `add_stay_participant`, `confirm_stay_participation`, `decline_stay_participation`, `get_review_window`, `delete_review`, `profile_review_stats`, `listing_review_stats`, `review_criteria_for`, `am_i_admin`, `mark_conversation_read`, `my_unread_counts`, `conversation_closed`, `my_hidden_reviews`, `my_notifications`, `my_notification_count`, `record_signal`, `admin_review_flags` (admin), `review_window_notices_due` (solo service_role), `auth_rate_allowed` y `auth_rate_failed` (anon incluido: se usan antes de entrar), `delete_my_account`, `admin_resolve_listing_flag`, `admin_close_listing` y `admin_decide_legal_notice` (admin), `submit_legal_notice` (anon incluido), `profile_lineage` (anon incluido), `admin_returning_account_flags` (admin), `send_contract`, `sign_contract`, `cancel_contract`, `confirm_inventory` (con la revisión vista), `record_deposit`, `attach_deposit_receipt`, `deposit_receipt_path`, `declare_keys_handover`, `confirm_keys_handover`, `mark_deposit_returned`, `respond_deposit_return`, `deposit_timers_run` (solo service_role), `open_settlement`, `save_settlement_item`, `delete_settlement_item`, `send_settlement`, `respond_settlement`, `reopen_settlement`, `confirm_settlement`.

### Reglas de reseñas tal como están implementadas

- **Elegibilidad (a):** trigger `private.reviews_before_insert`. Exige una estancia `active` o `ended` con las dos confirmaciones y un autor que sea host, guest o compañero confirmado. Relaciones válidas: guest→inmueble, guest→host, host→guest y guest/compañero↔guest/compañero. La columna `relationship` la calcula el trigger, no el cliente.
- **Bloqueos:** un bloqueo entre autor y sujeto **no** impide reseñar una estancia confirmada (4B, decisión 90).
- **Registrada a posteriori** (4B): si `stays.registered_late`, ninguna apertura es anterior a la doble confirmación **+ 7 días** (`private.review_window_opens_at`), y la reseña guarda `reviews.registered_late` (lo copia el trigger; inmutable para cualquier rol). La tarjeta la enseña con `REGISTERED_LATE_LABEL`. Las medias no cambian.
- **Ventana:** hay hasta dos aperturas. La primera llega a los 30 días de `start_date` y la segunda al llegar `end_date`; ninguna es anterior a la doble confirmación (ni a esa fecha más 7 días en las registradas a posteriori). Cada ventana dura 30 días. Como solo hay una reseña por estancia y sujeto, quien reseña en la primera ya no lo hace en la segunda. Las inserciones de sistema (sin JWT: seed o service_role) se saltan la comprobación de ventana.
- **Doble ciego (b):** `published_at` es la fecha **programada** de publicación: apertura de la ventana + 14 días, o `now()` para las dos reseñas en cuanto la contraparte reseña. Los pares se cuentan por personas: la reseña del guest sobre el inmueble cuenta como dirigida al host. Para leer: `published_at <= now()`. No hay cron.
- **Inmutabilidad (c):** sin `UPDATE`/`DELETE` para usuarios, y un trigger que bloquea la edición del contenido para cualquier rol, también service_role. El borrado es `delete_review(id, motivo)`, **solo para admins** (el autor solo puede solicitar la retirada): deja fecha, motivo y autor del borrado, y vacía nota, criterios y texto. Las reseñas borradas siguen apareciendo como constancia.
- **Criterios** (todos de 1 a 5 y obligatorios, consultables con `review_criteria_for`):
  - inmueble: `cleanliness`, `accuracy`, `area`, `condition`, `value`
  - propietario: `communication`, `treatment`, `compliance`, `deposit`
  - inquilino: `payment_punctuality`, `home_care`, `coexistence`, `communication`
  - compañero: `coexistence`, `cleanliness`, `noise`, `respect`

### Tests de base de datos

**Auditoría de seguridad:** `tests/db/security-*.test.ts` son ataques de un usuario normal o anónimo que deben fallar (direcciones, conversaciones ajenas, reseñas, escrituras cruzadas, tablas internas, RPC restringidas y Storage). Incluye dos comprobaciones globales: todas las tablas de `public` tienen RLS y anon solo puede ejecutar las funciones de la lista blanca. Si añades una tabla o una función pública, ese test te obligará a decidir sus permisos.

`tests/db/` levanta un Postgres en memoria (PGlite, WASM) con `supabase-shim.sql` y aplica las migraciones reales. Simula usuarios con `SET ROLE authenticated` y claims JWT, como hace la API. Ver `as()` en `tests/db/helpers.ts`. **Toda regla nueva de RLS o de negocio lleva su test aquí.** Limitación: PGlite es Postgres 18 y Supabase usa 15 o 17, así que no hay que usar sintaxis exclusiva de la 18. Las migraciones también se verificaron aplicándolas sobre un Postgres 16 real.

### Convenciones SQL

- `public`: tablas y RPC expuestas por la API. `private`: helpers de triggers y RLS, no expuestos por la API.
- Toda función `security definer` lleva `set search_path = ''` y nombres cualificados (`public.x`, `auth.uid()`).
- RLS activada en todas las tablas, con `revoke all` y después `grant` mínimo, incluidos permisos por columna.
- En las políticas se usa `(select auth.uid())`, que se evalúa una sola vez por consulta y no por fila.
- Mensajes de error de los triggers en español: la app puede mostrarlos tal cual.

## Convenciones

- **TypeScript estricto**. Nada de `any` sin justificar en un comentario.
- **Validación Zod en toda entrada**: formularios (en cliente y en servidor), Server Actions, Route Handlers, parámetros de URL y variables de entorno.
- **Nada de service_role en el cliente**. `src/lib/supabase/admin.ts` importa `server-only`, y su uso se limita a casos muy acotados que se documentan aquí.
- La seguridad real está en **RLS**: toda tabla nueva lleva RLS activada y políticas explícitas por operación.
- Usa `supabase.auth.getClaims()` o `getUser()` para fiarte de la identidad en el servidor, nunca `getSession()`.
- **e2e: `getByText` también encuentra el valor de un `<textarea>`** (React copia el valor del campo controlado en su texto). Para comprobar que un aviso NO repite lo escrito, mira el elemento del aviso (`#<campo>-error`), no la página entera.
- **Textos de interfaz en español** (España), con un tono neutro y cercano. Los identificadores de código y las columnas de BD van en inglés, salvo los campos de dominio que ya estén en español en el esquema.
- Mobile first. Accesibilidad básica: labels, foco visible, contraste y `lang="es"`.
- **Commits pequeños, en castellano**, en imperativo y con prefijo convencional (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).
- No se guardan DNI, nacionalidad, origen, religión ni datos de salud.

## Decisiones tomadas

1. **Next.js 15.5** (no 16) con middleware clásico (`src/middleware.ts`): es el patrón documentado de `@supabase/ssr` y es estable en Vercel.
2. **Tres clientes de Supabase** (navegador, servidor y middleware) más un cuarto `admin` aislado con `server-only` para service_role.
3. El middleware **no rompe** si faltan las variables de Supabase: deja pasar la petición para que la parte pública funcione en local sin configurar.
4. Las rutas privadas (`/perfil/editar`, `/publicar`, `/mis-*`) redirigen a `/entrar?next=…` desde el middleware. La lista está en `src/lib/supabase/middleware.ts`.
5. **Tipografía Plus Jakarta Sans autoalojada** (`@fontsource-variable/plus-jakarta-sans`, importada en `layout.tsx`): estilo de startup moderna, sin depender de Google Fonts en el build.
6. **Identidad marrón y blanco** (tokens en `globals.css`): blanco `background`, crema `surface`, marrón nogal `brand` (#7b4b2a) con `brand-strong` y `brand-soft`, y acento miel `accent` (#f4b740) para precios y llamadas a la acción. Botones en píldora (`rounded-full`), tarjetas `rounded-2xl/3xl` con `shadow-[var(--shadow-card)]`. **Modo oscuro desactivado**: la variante `dark:` solo se activaría con la clase `.dark`.
7. La CLI de Supabase va como devDependency (`npx supabase …`), no hace falta instalarla global.
8. `@playwright/test` está fijado a 1.63.0 para que coincida con el Chromium preinstalado en la sesión en la nube. En local: `npx playwright install chromium`.
9. **Año de nacimiento, no fecha completa** (minimización, RGPD): se muestra la edad exacta, que pidió producto en lugar de los rangos iniciales.
10. **Columnas de BD en inglés** (`city`, `monthly_rent`…); los textos de interfaz, en español.
11. **Dirección exacta en una tabla aparte** (`listing_addresses`), porque RLS filtra filas y no columnas.
12. **Hábitos y reglas en jsonb con claves cerradas**, validadas con CHECK: no se pueden guardar ni filtrar criterios discriminatorios.
13. **Borradores incompletos permitidos.** Los CHECK de campos obligatorios por tipo solo se aplican a partir de `status <> 'draft'`.
14. **Estancias retroactivas** (sin interés previo y con inicio en el pasado), con doble confirmación igualmente, para resolver el arranque en frío de la reputación.
15. **Los cambios de estado de las estancias van por RPC** (`confirm_stay`…), nunca con UPDATE directo.
16. **Doble ciego sin cron:** `published_at` guarda la fecha programada de publicación.
17. **Estadísticas mediante funciones `security definer`** con filtro explícito de "publicada", en lugar de vistas (que se saltarían RLS o contarían reseñas pendientes).
18. **Denuncias con claves foráneas reales** por tipo de objetivo y CHECK de "exactamente uno".
19. **Borrar la cuenta anonimiza, no borra en cascada** (resuelto en la Fase 6): el perfil queda como «Usuario eliminado» y las reseñas se conservan, para no destruir reputación ajena ni falsear medias. Ver «Seguridad y RGPD».
20. Bucket `listing-photos` público (máximo 5 MB, jpeg/png/webp), con escritura solo en `{user_id}/…`.
21. **Avatar como ruta (`avatar_path`), no como URL**, con un CHECK que la ata a la carpeta del usuario.
22. **Magic link solo para cuentas existentes** (`shouldCreateUser: false`). El registro siempre pasa por `/registro`, con nombre y aceptación de condiciones.
23. **Next.js 15 limita el cuerpo de las Server Actions a 1 MB**: se sube a 3 MB en `next.config.ts` para los avatares.
24. Componentes de formulario accesibles en `src/components/ui/` (label, `aria-invalid`, `aria-describedby`, avisos con `role=alert/status`).
25. **Asistente de publicación en una sola página de cliente**, con el paso en `?paso=`: recarga y Atrás funcionan, y el borrador vive en la BD (no en el navegador).
26. **Subida directa de fotos a Storage desde el navegador** (no por Server Action): evita el límite de cuerpo de Next y la doble transferencia. La seguridad la ponen RLS de Storage y la validación de rutas en `updatePhotos`.
27. **Mapa: no se muestra** de momento. Solo texto de barrio/zona, para no revelar la ubicación exacta ni depender de un proveedor de mapas.
28. **El mensaje del interés es también el primer mensaje del chat**, para que la conversación tenga todo el contexto.
29. **Los compañeros se añaden pegando el enlace a su perfil.** No hay buscador de usuarios, para no permitir enumerar perfiles.
30. **Límites de frecuencia en la BD**, no en memoria del servidor: funcionan igual con varias instancias en Vercel y no se pueden saltar llamando a la API directamente.
31. **Navegación tipo app:** en móvil, barra de pestañas inferior fija (`bottom-nav.tsx`: Buscar, Mensajes, Publicar, Reseñas, Perfil); en escritorio, cabecera con enlaces y botón «Publicar anuncio». `manifest.ts` + iconos permiten «Añadir a pantalla de inicio».
32. **Respuesta pública única y no editable**, en una tabla aparte (`review_responses`): la reseña sigue siendo inmutable.
33. **Ocultación cautelar solo por datos personales.** Es el único caso en que dejar visible la reseña mientras se revisa causa un daño difícil de reparar. Para que no se use como censura hay un límite de 10 denuncias al día, un admin la revisa y, si la descarta, la reseña vuelve a verse.
34. **Avisos de ventana con Vercel Cron + route handler**, y no con pg_cron: el envío de email vive en la app (interfaz `Mailer`) y así no hay que dar a Postgres acceso a internet.
35. **Señales anti-abuso solo como hashes con secreto (HMAC)**: minimización de datos (RGPD). No se puede recuperar la IP.
36. **Región europea:** las funciones de Vercel se ejecutan en París (`"regions": ["cdg1"]` en `vercel.json`) y Supabase debe crearse también en Europa (París `eu-west-3` o Frankfurt `eu-central-1`). Así cada consulta no cruza el Atlántico.
37. **CSP con nonce y no con `'unsafe-inline'`** en los scripts: todas las páginas ya eran dinámicas, así que el nonce no cuesta rendimiento.
38. **Límite de acceso por fallos y por cuentas distintas**, no por intentos: en residencias y campus muchos estudiantes comparten IP, y entrar bien nunca debe penalizar.
39. **El borrado de cuenta vive en la BD (trigger en `auth.users`), no en la app:** funciona igual si se borra desde el panel de Supabase, y no hace falta service_role (el usuario borra sus ficheros con su sesión y su fila con una RPC).
40. **Sin banner de cookies** mientras solo haya cookies técnicas de sesión.
41. **REVOCADA y ejecutada (noviembre de 2026, bloque «Correcciones legales»):** se quitaron el campo `listings.cohabitation` y el filtro `convivencia`, por riesgo con la Ley 15/2022. Texto original: «Solo chicas/chicos» permitido como campo cerrado filtrable. Sigue siendo libre lo que cada anunciante escriba en su descripción.
42. **Las marcas de fraude no despublican ni avisan**: un falso positivo no perjudica a un anunciante honrado y un estafador no aprende a esquivar el filtro. Decide un admin.
43. **El registro de moderación se escribe desde la BD**, no desde la app: no se puede moderar sin dejar rastro, ni llamando a la API directamente.
44. **El canal de denuncias está abierto a personas sin cuenta** (DSA art. 16): el caso típico es el de un casero reseñado que no usa Hommie. Se frena el abuso con un límite por IP y email y con la declaración de buena fe.
45. **Al borrar la cuenta se dice «desvincular», no «anonimizar»:** quien convivió con el autor puede deducir quién escribió la reseña por la estancia, así que es seudonimización. Queda pendiente decidir si se corta también el enlace con la estancia.
46. **Borrar la cuenta no sirve para escapar de las reseñas:** con el mismo email se recupera el historial (huella HMAC con clave guardada solo en la BD, 2 años). Con otro email, «Cuenta nueva» y el aviso al admin por conexión compartida. Sin pedir DNI ni teléfono no se puede impedir del todo.
47. **El contrato firmado es la estancia confirmada:** firmar en Hommie crea o confirma la estancia, de modo que cada contrato da reseñas verificadas. Es lo que diferencia a Hommie de una inmobiliaria.
48. **Se firma el texto exacto, no las condiciones:** al enviar se guarda el texto completo y su SHA-256; firmar exige ese hash. Así lo que se firma es lo que se leyó, aunque cambien las plantillas después.
49. **Firma electrónica simple en la fase 1**, sin proveedor externo ni DNI. La avanzada (Signaturit, DocuSign…) llegará cuando haya volumen o cuando lo pida el abogado.
50. **Inventario confirmado por los dos y bloqueado**, con fotos en un bucket privado: es la prueba del estado de la vivienda para devolver la fianza. Si alguien cambia algo, las confirmaciones se anulan.
51. **Guía de la fianza con solo dos versiones, Galicia y «resto de España», como texto en el código** (sustituye a la tabla por comunidad): lo que no se ha podido verificar no se afirma, y fuera de Galicia se manda al organismo de vivienda de la comunidad. Solo la ve el casero, plegada. Lleva tests que obligan a decir lo no confirmado y a incluir el aviso.
52. **La web de pruebas no se indexa, y se controla con UNA variable** (`INDEXING_ENABLED`, apagada por defecto): `noindex` en cabecera y `<meta>`, y `robots.txt` que bloquea todo. El día del lanzamiento solo cambia una variable en producción.
53. **Ninguna URL absoluta escrita a mano:** sitemap, canonical, Open Graph y JSON-LD salen de la variable pública (`siteurl`); cuando haya dominio, solo cambia ella.
54. **Páginas de ciudad solo para el piloto** (Lugo, A Coruña, Madrid, Barcelona), en `/habitaciones/…` y `/pisos/…`; una ciudad sin anuncios muestra un mensaje útil, no una página vacía. Los perfiles y los anuncios «busco» no se indexan (son personas).
55. **Los datos estructurados nunca llevan dirección exacta ni coordenadas** (decisión 3), y funcionan con la CSP con nonce y páginas dinámicas (decisión 37): ninguna página estática nueva.
56. **CI con Supabase local en GitHub Actions**, no contra «Convivo pruebas»: cada ejecución empieza de cero, no gasta cuota ni deja datos, y no hace falta guardar claves reales en GitHub.
57. **Sentry opcional y apagado sin DSN**, cargado bajo demanda en el navegador: quien visita no descarga nada si no está configurado. En la UE, sin datos personales y sin Replay, con límite de envíos en el código y en Sentry.
58. **Un solo monitor de disponibilidad, sobre `/api/salud`** (incluido en el plan gratuito), que comprueba a la vez la web y la base de datos. Vigilar más páginas es decisión del usuario (de pago o con otro servicio).
59. **Producción se instala y se actualiza por el editor SQL**, a mano y con registro en `DEPLOY.md`: una sola forma, apta para una persona no técnica, y Claude Code nunca toca producción.
60. **Fotos: se mide, no se migra.** Con el optimizador de Vercel delante, Supabase Storage solo sirve cada original una vez; las alarmas (más de 150 GB/mes de tráfico o más de 60 GB de ficheros) disparan la revisión.
61. **Contrato de habitación solo en Galicia** (A Coruña, Lugo, Ourense y Pontevedra; `src/lib/contracts/availability.ts`). Fuera de Galicia, en el chat no sale «Preparar contrato» sino un aviso (en Navarra y Cataluña añade que la regulación de habitaciones ha cambiado), y `createContractDraft` lo rechaza también en el servidor. La estancia y las reseñas siguen igual (se confirman en el chat). Las plantillas de vivienda habitual y temporada no dependen de la provincia. La comprobación es de la app, no de la BD.
62. **Cada contrato lleva una línea «DNI/NIE» en blanco por parte**, para rellenar a mano al presentar el trámite; Hommie no pide ni guarda el DNI (decisión 4 intacta). `TEMPLATE_VERSION` = `2026-11-borrador-2`.
63. **7b: filtros plegados y chips; una sola columna en la búsqueda** (la barra lateral desaparece también en escritorio). La llamada repetida de la ficha es un ancla, no un segundo formulario. Fotos: se limita lo que pide el móvil (`sizes`) sin tocar `deviceSizes`, porque las tarjetas de compartir usan `w=1200`.

64. **Seguimiento de la fianza sin tocar dinero** (bloque «Fianza: seguimiento», 1 de 2): solo estados, fechas y constancia. «Depositada» es un estado interno del contrato, no una señal pública. Si el casero no responde, el camino es avisos + reloj + paquete de pruebas; no hay carta de requerimiento ni reclamación en nombre del usuario, ni mediador externo.
65. **(REVISADA por la 68)** Entrega de llaves: declara el inquilino y confirma el casero. El plazo de devolución de un mes cuenta desde la fecha de llaves. Si el casero no está de acuerdo con la fecha, puede hablarlo en la conversación y el inquilino la corrige mientras no esté confirmada. ~~A los 7 días sin respuesta se da por confirmada.~~
66. **El resguardo es un documento solo del casero** (bucket privado, permisos de columna y RLS de Storage); las dos partes ven estado, fecha y número. Se sube una sola vez.
67. **Paquete de pruebas como página imprimible a PDF** (`window.print()`, como el contrato) y no como PDF generado en servidor: sin dependencia nueva y las fotos privadas van con URL firmadas. Pendiente de decidir si hace falta un PDF real.
68. **Hommie nunca da por confirmada la entrega de llaves** (bloque «Fianza: liquidación de salida», revoca la confirmación a los 7 días de la 65): solo la confirma el casero. Sin confirmar, consta como «declarada por el inquilino, sin confirmar», con su fecha y hora, y el casero recibe recordatorios. El reloj oficial de un mes corre desde la fecha confirmada; sin confirmar, el paquete de pruebas se puede descargar pasado un mes desde la fecha declarada y lo dice de forma expresa. Ningún texto, aviso ni cronología puede decir lo contrario (hay tests).
69. **La liquidación solo documenta:** sin mediar, sin proponer cifras, sin decidir quién tiene razón y sin tocar dinero. Las discrepancias van a la conversación existente. Solo los daños nuevos de la comparación entrada/salida se pueden vincular a una partida; el desgaste por uso normal se avisa como no descontable.
70. **Liquidación bloqueada al confirmar las dos partes, también con discrepancias:** confirmar deja cerrado el registro (constancia), no significa aceptar lo rechazado. El casero puede reabrirla antes del cierre y lo anterior queda copiado en la cronología.
71. **Datos personales en texto público: se bloquea, no se revisa** (bloque «Control previo de datos personales»): anuncios, reseñas, respuestas y biografía rechazan teléfonos, emails, DNI/NIE, IBAN, tarjetas, redes de contacto y direcciones exactas, con aviso en vivo y comprobación en el servidor; el chat privado no se controla. Un solo fichero de patrones. Respaldo en la base de datos solo para reseñas y respuestas (inmutables) y con los patrones más claros: en anuncios y biografía, que se pueden editar, basta la app.
72. **Datos sensibles de terceros: se avisa, no se detecta** (bloque Russmedia): aviso visible en reseña, respuesta y biografía; sin detección automática ni revisión previa. La protección real es el aviso, la ocultación cautelar, el canal de denuncias y la retirada motivada. Las condiciones dicen que el contenido se usa solo para prestar el servicio.
73. **Renombrado a Hommie: solo cambia lo que ve el usuario.** Siguen diciendo «convivo» los nombres internos: repositorio, `package.json`, variables de entorno, el proyecto «Convivo pruebas», las variables de sesión `convivo.*`, `@convivo.test`, y los textos de las migraciones ya aplicadas. Los dos únicos textos de la BD que nombraban la marca (el aviso de edad mínima y el aviso de liquidación enviada) se redefinen en `20261118000200_rename_hommie_texts.sql`. `TERMS_VERSION` = `2026-11-18-borrador` (desde el bloque 3 de la auditoría, `2026-11-19-borrador`) y `TEMPLATE_VERSION` = `2026-11-borrador-3`. El remitente de todos los emails es `Hommie <info@hommie.es>` (valor por defecto del código; se sustituye con `EMAIL_FROM`; el mismo en el SMTP de Supabase). Los emails de acceso de Supabase están en `docs/EMAILS-DE-ACCESO.md`. `/terminos` §3 ya no permite «solo chicas/chicos» (coherente con la 41).
74. **`/anuncios` sin esqueleto de carga** (bloque «CI en verde»): `src/app/anuncios/loading.tsx` bloqueaba la navegación por parámetros de búsqueda (~40 % de fallos de los chips en el build real; 0 de 48 sin él). Mismo criterio que el perfil público (7b). Si algún día se quiere un esqueleto, con `<Suspense key={filtros}>` propio y repitiendo la prueba. Queda aparcado que `upgrade-insecure-requests` rompa por http los precargados que redirigen (no afecta a producción).
75. **Solo se confirma el inventario que se ha visto** (bloque «Arreglos de la auditoría 1»): revisión que sube con cada cambio y que hay que enviar al confirmar; lo impone la base de datos, no solo la pantalla. Si no coincide, no se guarda nada y se enseña lo nuevo.
76. **Un solo formato de importes en la fianza y la liquidación**, exacto y con coma decimal (`formatMoney` en la app y `private.format_eur` en la BD): un documento de constancia no puede redondear.
77. **Margen de 7 días desde que se registra la declaración de llaves** antes de decir que el casero no la ha confirmado o de ofrecer el paquete de pruebas: es un margen para que el casero la vea, **no** una confirmación automática (la 68 sigue intacta).
78. **«Avisos» sustituye a «Reseñas» en la barra inferior del móvil** (bloque «Arreglos de la auditoría 2»; cambia la 31): Buscar, Mensajes, Publicar, Avisos y Perfil. Avisos lleva el contador y es la puerta a Contratos, Reseñas, Estancias y Mis anuncios. Los avisos de la app son la vía principal; los emails los acompañan, no los sustituyen.
79. **Primero la migración, después el código**: evita que la web publique código que espera columnas o funciones que aún no existen.
80. **Qué aviso está atendido lo decide la base de datos**, cuando ocurre lo que pedía; el usuario solo marca como leído. Un aviso nuevo sustituye a los iguales del mismo asunto.
81. **La contraseña solo se cambia desde «¿Olvidaste tu contraseña?»** (bloque «Recuperar contraseña», I12): no hay cambio de contraseña dentro de `/cuenta`, y **el email de la cuenta no se puede cambiar**. Elegir contraseña nueva exige una sesión recién abierta con un enlace del email (se comprueba en el token, no con una cookie propia). Respuesta idéntica exista o no la cuenta.
82. **El email de recuperación enlaza directo a Hommie con `token_hash`**, no con `{{ .ConfirmationURL }}`: lo normal es pedir el cambio en un dispositivo y abrir el correo en otro. Los demás emails de acceso siguen como estaban (aparcado).
83. **Remitente único `info@hommie.es`** para los emails de la app y los de Supabase.
84. **Una reseña propia no se borra: se solicita su retirada** (bloque «Arreglos de la auditoría 3», I11). Las reseñas son inmutables también para quien las escribió: pide la retirada con un motivo, la reseña sigue igual mientras tanto, y decide un admin, que comunica la decisión en la app y por email. Reutiliza las denuncias (`reports`) y los avisos; no hay tabla ni pantalla nueva. Pendiente del abogado: si esto cumple el derecho de supresión y con qué criterio se decide (pregunta 26).
85. **El registro no dice si un email tiene cuenta** (I10): una sola respuesta para todos los casos, con la salida a «Entrar» y a «¿Olvidaste tu contraseña?» en el propio mensaje. Misma política que el acceso y la recuperación.
86. **El canal de denuncias solo admite enlaces de Hommie** (I13): los dos dominios de Hommie y el de la propia web; lo comprueba el servidor.
87. **Archivar un anuncio cerrado solo lo quita de «Mis anuncios»** (bloque «Arreglos de la auditoría 4A»): tabla aparte `listing_archives` (un cerrado es inmutable, así que no es una columna de `listings`); el anuncio, sus contratos, estancias y reseñas no cambian, y se puede devolver a la lista desde «Archivados».
88. **En el chat, Enter envía en escritorio y salta de línea en el móvil** (4A): escritorio = puntero fino (`(pointer: fine)`); Mayús + Enter salta de línea y Ctrl/Cmd + Enter envía siempre. Nunca mientras se compone un carácter (IME).
89. **Los textos libres del contrato que solo ven las partes no se bloquean** (4A, duda 7): cláusulas adicionales, concepto de las partidas y notas del inventario llevan la pista `PRIVATE_TEXT_HINT` («No pongas teléfonos, IBAN ni datos personales de terceros»), sin detección.
90. **Bloquear es unilateral, silencioso y reversible, y no toca lo que ya existe** (bloque «Arreglos de la auditoría 4B»): la persona bloqueada no recibe aviso y ve la conversación «cerrada», con el mismo texto que cualquier otra cerrada. Se deshace en «Mi cuenta». Contratos firmados, fianza, estancias y reseñas siguen igual; por eso **se quitó el veto que impedía reseñar a alguien con un bloqueo de por medio** (bloquear habría servido para librarse de una reseña). Lo nuevo (confirmar una estancia, firmar) sí espera a que se quite el bloqueo.
91. **Denunciar en el chat es la denuncia interna de siempre** contra la persona (`reports.target_user_id`), con motivo y explicación obligatoria. Moderación no lee conversaciones: decide con lo que cuenta quien denuncia. Sin suspensión de cuentas (fuera de alcance).
92. **«Registrada a posteriori»:** una estancia cuya fecha de inicio ya había pasado al registrarla (el día en que se propone; en un contrato, el día en que el casero lo envía, para que firmar unos días después de entrar no cuente). Se admite con aviso; sus reseñas se abren **7 días después de la doble confirmación** y llevan la etiqueta, que se copia a la reseña y no cambia. Regla independiente de la de las llaves (77).
93. **Las estancias no se cierran solas:** con la fecha de fin pasada salen como «Terminó · sin cerrar» y con un aviso «Te toca»; al cerrarlas quedan con su fecha de fin prevista. El aviso lo crea la base de datos al consultar los avisos, sin depender de la tarea diaria. (Las reseñas ya se abrían al llegar la fecha de fin, se cierre o no.)
94. **La ocultación cautelar se comunica a quien escribió la reseña**, en la app y por email, con el motivo y la vía para responder, sin decir quién la denunció; y se le avisa si vuelve a verse.
95. **El rechazo de un interés es definitivo** (se mantiene): se avisa antes de rechazar y se explica a quien es rechazado.
