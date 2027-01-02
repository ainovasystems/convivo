# Hommie · Hoja de ruta

> **Fuente única de «qué toca ahora».** Solo lo activo: siguiente bloque, tareas manuales, preguntas para el abogado e ideas aparcadas. Solo se trabaja en lo marcado como **SIGUIENTE**; lo que surja va a «Ideas aparcadas».
> La actualiza Claude Code al cerrar cada bloque y se vuelve a subir al proyecto de Claude. Lo ya hecho y lo superado está en `docs/HISTORIAL-HOJA-DE-RUTA.md` (no se sube al proyecto).
> Última actualización: **4 de diciembre de 2026**. Último bloque cerrado: «Bloque 3: ajustes tras las respuestas preliminares» (RDL 29/2026).
> Lo que falta antes de abrir, con responsable y estado: `docs/CHECKLIST-LANZAMIENTO.md`.

## SIGUIENTE (en este orden, decidido en la planificación)

**Antes de publicar lo del 31 de diciembre:** terminar las migraciones `20270101`–`20270109` en «Convivo pruebas» y juntar las ramas de seguridad y de la app. Antes de cobrar: Stripe en pruebas, emails (Resend) y entonces activar el código de firma, facturación, y que el abogado vea condiciones, precios, desistimiento, solidaridad entre inquilinos y el acta.

1. **Revisión del abogado** de las cuatro plantillas, de los textos de la fianza, `/privacidad` y «Mi cuenta» (preguntas 30 a 38) y de las normas de publicación de anuncios (preguntas 39 a 45). Hasta entonces, nada de esto se abre al público.
2. **Piloto en Lugo** (Galicia, donde hay contrato de habitación): montar producción con `docs/DEPLOY.md`, completar `docs/CHECKLIST-LANZAMIENTO.md`, objetivos y captación.

**Después:** firma con código de un solo uso y sello de tiempo, acta de salida como paso central, aviso automático de llaves e «importe propuesto» en la liquidación (bloques posteriores del RDL); **Fase B de pagos** con socio regulado; app nativa (Expo / React Native) sobre la misma base de datos.

## Tareas manuales del usuario (no son de código)

| Qué | Para qué | Urgencia |
|---|---|---|
| Subir al proyecto de Claude `docs/DECISIONES.md` (nuevo) y añadirlo a las «Fuentes de verdad» de las instrucciones del proyecto | Que el chat de planificación tenga las decisiones en una línea | **Ahora** |
| Pegar en «Convivo pruebas» la plantilla 3 («Cambio de contraseña») de `docs/EMAILS-DE-ACCESO.md` y comprobar que la **Site URL** es la de la web de pruebas; después, probar «¿Olvidaste tu contraseña?» | Recuperar la contraseña abriendo el email en otro dispositivo, y en español | **Ahora** (si no está hecho) |
| Pegar las 5 plantillas de `docs/EMAILS-DE-ACCESO.md` en Supabase (pruebas y luego producción), remitente «Hommie» `info@hommie.es` | Emails de acceso en español y con la marca | Antes de abrir |
| Configurar Resend con dominio propio y poner `resendkey` y `emailfrom` (`Hommie <info@hommie.es>`) en Vercel | Que los emails lleguen a cualquiera | Alta |
| Después: reactivar «Confirm email» en Supabase → Authentication | Obligatorio antes de abrir | Alta |
| Site URL y Redirect URLs = dominio real + `/auth/callback` | Enlaces de los emails | Alta |
| Variable `CRON_SECRET`, con ese nombre exacto, en Vercel | Tarea diaria (reseñas, fianza, limpieza de contratos cancelados) | Media |
| Rellenar los `[POR COMPLETAR]` de `/privacidad` y `/terminos` (responsable, NIF, dirección, email de contacto y de reclamaciones) | Textos legales | Antes de abrir |
| **hommie.es** (comprado): cuando el registrador lo entregue, apuntarlo a Vercel y verificarlo en Resend | Marca y emails | Antes de abrir |
| Con dominio: `siteurl` = `https://<dominio>` y, **solo en producción**, `INDEXING_ENABLED=true` (pasos en `CLAUDE.md` → «SEO técnico e indexación»); luego, alta del sitemap en Google Search Console | Que Google indexe la web (la de pruebas, nunca) | El día del lanzamiento |
| Montar producción con `docs/DEPLOY.md` (Supabase Pro y Vercel Pro en la UE, Resend, Sentry en la UE); con producción, los monitores de `/api/salud` y del cron `review-windows` | Producción | Antes del piloto |
| Nombrar admins en producción (SQL en `CLAUDE.md`) | Moderación | Al montar producción |
| Pasada manual (A8) con teclado y lector de pantalla en inicio, búsqueda, ficha, perfil y chat (30-60 min) | Accesibilidad real | Antes del piloto |

## Preguntas para el abogado

Se mantienen los números; las superadas están en el historial. **Lo más urgente para el piloto:** 30 a 45.

**Inmobiliario / LAU**

4. **Galicia:** ¿es correcta la guía de la fianza (`src/lib/contracts/deposits.ts`: IGVS, depósito gratuito y sin intereses, copia del justificante al inquilino en un mes)? Plazo para depositar y habitaciones: ver 16 y 35. Fuera de Galicia no damos datos por comunidad.
5. ¿Plazo de conservación de los contratos y los inventarios? Hoy se conservan sin límite.

**Digital y protección de datos**

6. ¿Sirve la firma electrónica simple (eIDAS) para estos contratos, o hace falta la avanzada?
7. Responsabilidad por las reseñas (LSSI/DSA, difamación) y si el canal DSA y la moderación actuales bastan.
8. «Solo chicas/chicos» frente a la Ley 15/2022: el campo y el filtro ya se quitaron. ¿Es seguro dejar que cada anunciante lo escriba en la descripción, o hay que filtrarlo también en el texto? (ver la 43)
9. ¿Basta la ponderación del interés legítimo para conservar las reseñas tras borrar la cuenta y para enlazar las cuentas que vuelven (huella del email durante 2 años)?
10. Plazos de `docs/legal/conservacion.md` y bloqueo del art. 32 LOPDGDD.
11. Revisión de `/privacidad`, `/terminos`, la EIPD ligera y la edad mínima de 18 años.

**Pagos y cobros**

12. ¿Qué licencia o socio hace falta para cobrar rentas o fianzas? ¿Cabe ofrecer un seguro de impago, ahora que el RDL 29/2026 prohíbe exigírselo al inquilino?
13. **Sentry como encargado en EE. UU.** (configuración y avisos de tareas, sin datos de personas, organización en la UE): ¿bastan las cláusulas contractuales tipo y la mención en `/privacidad`?
14. ¿Puede un **socio regulado retener fondos** (reserva o primer mes) y qué licencia hace falta?
15. **Límite de cobrar a casero e inquilino** por intermediar o formalizar el contrato (art. 20 LAU).
16. **Fianza legal frente a garantía adicional en Galicia**, y si la obligación de depositar alcanza a las habitaciones.
17. ¿La **negociación documentada dentro de la app** vale como MASC (LO 1/2025)?
18. El nombre **Hommie** frente a «homming» (marca): ¿riesgo de confusión?

**Fianza**

21. El **paquete de pruebas** (contrato y huella, inventarios con fotos, fechas y cronología): ¿sirve como prueba ante una reclamación o un MASC? ¿Qué más debería llevar?
22. Textos del apartado «Fianza»: «si tu comunidad lo exige» para habitaciones y, en Galicia, remitir al IGVS. ¿Son prudentes? (ver 16 y 35)
23. **Conservación** de la cronología de la fianza y del resguardo (hoy indefinida, como el contrato firmado).

**Reseñas, moderación y datos de terceros**

24. **Russmedia (TJUE C-492/23):** ¿bastan el aviso de datos sensibles, el canal de denuncias, la ocultación cautelar y los cambios de `/terminos` y `/privacidad` para no ser corresponsable de los datos de terceros que publican los usuarios? ¿Hace falta un control previo en reseñas, con riesgo de falsos positivos? ¿Basta la cláusula «Tu contenido» o hace falta una licencia expresa mínima?
25. `/terminos` habla de suspender cuentas de menores, y la suspensión de cuentas aún no existe. (El resto de esta pregunta ya se resolvió: ver el historial.)
26. **Retirada de una reseña propia:** el autor no puede borrarla, solo **solicitar su retirada** con motivo, y decide un admin. ¿Cumple el **derecho de supresión** (art. 17 RGPD) y el de oposición? ¿Con qué **criterio** se acepta o rechaza? ¿Hay **plazo máximo** (un mes, art. 12.3 RGPD) y hay que informar de que puede reclamar ante la AEPD? Si se retira, queda constancia (autor, fecha y motivo, sin texto ni nota): ¿es correcto?
27. **Bloqueo y denuncia en el chat:** cualquiera puede denunciar a la otra persona (denuncia interna que revisa un admin) y bloquearla sin aviso. ¿Afecta a las obligaciones del DSA (arts. 16 a 18 y 20: plazo, motivación al denunciado, reclamaciones)? Hoy el denunciado no recibe aviso salvo que se actúe, moderación no lee conversaciones y no hay suspensión de cuentas. ¿Hay que informar a la persona bloqueada? ¿Puede un bloqueo dificultar derechos entre casero e inquilino con contrato firmado (hoy contratos, fianza y reseñas siguen funcionando)?
28. **«Registrada a posteriori»:** estancias y contratos con fechas pasadas se admiten con aviso; sus reseñas se abren 7 días después del registro y llevan esa etiqueta. ¿Basta para la **fiabilidad** de las reseñas (art. 27.3 Ley de Competencia Desleal / Directiva Ómnibus) o hay que pedir prueba o no admitirlas? ¿Se pueden seguir llamando «verificadas»?
29. **Ocultación cautelar:** el autor recibe aviso y email con el motivo y la vía para responder. ¿Es motivación suficiente (art. 17 DSA) no decir quién la denunció y remitir al canal de reclamaciones?

**Contratos y fianza según el RDL 29/2026** (el texto exacto del BOE lo verifica el abogado)

30. **Plantillas** (habitual y temporal, piso y habitación, `src/lib/contracts/templates.ts`): ¿régimen, duración (en habitación habitual, prórroga hasta 5 años y desistimiento a los 6 meses, como en el piso), renta y cláusulas correctas? ¿Falta algo obligatorio?
31. **Contrato temporal:** ¿son correctas la lista de causas (estudios, trabajo, tratamiento médico, obras, otra) y «más de 31 días y hasta 12 meses»? ¿Qué pasa si la causa desaparece durante el contrato?
32. **Datos de salud en la causa:** Hommie no recibe ni guarda ningún documento. El inquilino entrega el justificante al casero fuera de Hommie (citas o asistencia, sin diagnóstico), el contrato dice solo «Causa: tratamiento médico en [ciudad]; acreditada con justificante entregado al arrendador» y el casero marca que lo ha recibido y comprobado. ¿Es suficiente? ¿Nombrar «tratamiento médico» ya es un dato de salud (art. 9 RGPD) y habría que usar una expresión más neutra?
33. **DNI/NIE y domicilio:** base legal y plazo de conservación en contratos firmados; en los cancelados sin firmar, los datos sueltos se borran al cancelar y el texto que los lleva a los 30 días (¿plazo correcto?). Ni los admins los ven: ¿es compatible con atender un requerimiento judicial o una reclamación?
34. **Fianza en temporal:** fijada en una mensualidad para los dos tipos. ¿Correcto? ¿Y la devolución de la garantía adicional en el mismo plazo y con la misma liquidación que la fianza?
35. **Depósito en el IGVS:** validar el aviso general (obligación del arrendador, un mes desde la firma, enlace al trámite, Hommie no lo hace) y los tres avisos (temporal: el importe puede no coincidir con la fianza; habitaciones: recomendado, obligación no clara, guardar el intento; piso habitual: una mensualidad). La frase «la parte arrendadora depositará la fianza…» solo va en pisos: ¿correcto? No hemos verificado la URL directa del trámite: hoy enlaza a la página del IGVS.
36. **Cláusulas libres:** se rechazan si mencionan seguro de impago o gastos de gestión o formalización para el inquilino (por palabras, solo en la app), con el motivo («art. 20 LAU», «RDL 29/2026») y una pista de que no salir aviso no significa que sea legal. ¿Son correctas esas referencias? ¿Hace falta algo más (honorarios de agencia con otras palabras)?
37. **Email como medio de notificación** entre las partes: ¿vale así o hay que pactarlo expresamente?
38. Textos de `/privacidad` (datos de los contratos, conservación al borrar la cuenta) y de «Mi cuenta»: revisión.

**Anuncios según el RDL 29/2026** (textos en borrador)

39. **Más de 31 días:** ¿correcto aplicarlo también a los «busco» y exigir estancia mínima de 32 días o más? ¿Se cuenta bien la duración (del día de entrada al último, como en el contrato)? Las estancias del chat no tienen mínimo (pueden ser convivencias pasadas): ¿hace falta?
40. **Anuncio temporal:** quien publica elige habitual o temporal; temporal con causa y de 32 días a 12 meses (si pasa, se propone habitual); habitual con o sin fecha de fin y sin causa; la ficha dice «Alquiler temporal por [causa]» solo en los temporales. ¿Correcto? ¿Un habitual con fecha de fin (septiembre a junio) es aceptable o hay que decir algo en la ficha?
41. **Particular o profesional:** declaración obligatoria («Profesional: alquilas o gestionas viviendas como actividad»); los anuncios anteriores sin ella tienen 15 días y después dejan de verse. ¿Es la definición que pide la norma? ¿Qué obligaciones extra tiene un profesional en el anuncio? ¿Son razonables los 15 días?
42. **Realquiler:** ¿basta la casilla «Tengo el consentimiento escrito del propietario para realquilar» (se guarda cuándo) o hay que pedir el documento? ¿Responde Hommie si es falsa?
43. **Exclusiones que el filtro NO bloquea:** por sexo («solo chicas»), edad («menores de 30»), situación laboral («solo estudiantes») o familiar («sin niños»). ¿Alguna es ilegal en un anuncio (Ley 15/2022)? Revisar también la lista por raza o etnia y discapacidad (`src/lib/listings/discrimination.ts`).
44. **Zona tensionada:** aviso en Santiago y A Coruña (no en Lugo). ¿Están declaradas así y con qué alcance? ¿Basta el texto («puede haber un límite al precio del alquiler. Compruébalo antes de publicar») o hay que hablar del índice de referencia o del gran tenedor?
45. **Anuncios anteriores a estas normas:** los dudosos se pausaron y los que no tienen declaración o causa tienen 15 días (ver la 41). ¿Hay que reflejar estas normas en `/terminos` §3?

## Ideas aparcadas (no hacer sin decidirlo antes en la planificación)

**Anuncios y RDL 29/2026**

- Aviso cuando una misma vivienda encadena más de dos contratos temporales seguidos.
- Validar la renta en zona tensionada (hoy solo aviso, decisión 108); ampliar la lista de zonas cuando haya piloto en otras ciudades (`tensioned-zones.ts`).
- Avisar por email cuando un anuncio deja de verse por no completarse, y unos días antes; avisar (email o app) al dueño de un anuncio pausado por las normas (hoy solo lo dice «Mis anuncios»).
- Mínimo de 32 días también en las estancias del chat (pregunta 39); reflejar las normas en `/terminos` §3 (pregunta 45).
- Filtro de búsqueda por «Particular»/«Profesional».
- Expresión más neutra que «tratamiento médico» si lo pide el abogado (pregunta 32).
- Quitar la columna `min_stay_months` (sin uso desde el bloque 3).
- Limitar la «Fecha de entrada» de los «busco» a fechas futuras.

**Contratos, fianza y liquidación**

- Comprobar en la base de datos las cifras de fianza y garantía adicional (hoy solo la app y el texto que genera el servidor; la BD comprueba DNI/NIE, domicilio y la frase del justificante).
- Email (además del aviso) para «Completa tus datos para el contrato».
- Encontrar la URL directa del trámite del IGVS (hoy apunta a la página del IGVS).
- Fianza: PDF real generado en el servidor para el paquete de pruebas (decisión 67); corregir un error de tecleo del número de resguardo (hoy inmutable); aviso al casero para anotar el depósito si pasa mucho tiempo; los avisos al casero dicen «tu inquilino» (podrían llevar el nombre).
- Liquidación: editar una partida desde la pantalla (la función ya lo admite); incluirla en el paquete de pruebas; aviso al casero para abrirla cuando se bloquea el inventario de salida; PDF real.
- Inventario: aviso en directo si la otra parte lo cambia mientras se tiene abierto; corregir también zona o nombre sin perder el vínculo con la entrada.
- Diálogo propio con la marca en lugar del del navegador para las acciones definitivas.
- Con la conversación cerrada por un bloqueo, «Hablarlo en la conversación» de la liquidación lleva a un chat donde no se puede escribir.
- Firma avanzada con proveedor (Signaturit, DocuSign).

**Chat, estancias, reseñas y moderación**

- Que quien denuncia en el chat pueda adjuntar mensajes concretos (moderación no lee conversaciones).
- Bloquear también desde el perfil; unificar «Denunciar» en anuncios y perfiles para quien tiene sesión (hoy van por `/denunciar`).
- «Registrada a posteriori»: margen de unos días (hoy cuenta aunque el inicio sea ayer); las reseñas anteriores a la 4B no llevan la etiqueta.
- Email (además del aviso) para «cierra la estancia».
- Avisar a quien denunció cuando la reseña ocultada vuelve a verse.
- Solicitudes de retirada: plazo interno y aviso en `/admin`; mensaje propio cuando salta el límite diario; texto público fijo en lugar del motivo del admin («Retirada a petición de quien la escribió: …»).
- Email también para la decisión de las denuncias normales entre usuarios.
- Comprobar en la base de datos el dominio del enlace de una notificación DSA (hoy solo el servidor de la web).
- Suspender cuentas desde `/admin`.
- Datos personales: revisar falsos positivos y negativos con el uso real; respaldo en la base de datos también para anuncios; controlar la nota de una denuncia o el motivo de un contrato si hiciera falta.

**Cuenta, acceso y avisos**

- Avisos en directo (hoy el contador cambia al cambiar de pantalla); dar por atendido «ya puedes reseñar» al escribir la reseña; avisos para mensajes o intereses nuevos.
- Registro: email a quien intenta registrarse con un email que ya tiene cuenta; respuesta única también si falla el envío del email de confirmación; que el contador de registros por email tampoco distinga.
- Recuperar contraseña: pasar también el enlace mágico y la confirmación de cuenta al enlace directo (`token_hash`); pantalla intermedia «Continuar» por si un filtro de correo gasta el enlace; «Secure password change» y email «tu contraseña ha cambiado»; botón «mostrar» en las contraseñas; aviso si la sesión abierta es de otra cuenta.
- Cambiar el email de la cuenta (hoy no se puede, decisión 81): con confirmación en los dos emails y revisando «cuentas que vuelven».
- Verificación de teléfono (el campo existe; falta el flujo y la tabla privada).
- Comprimir en el navegador también la foto de perfil (límite de 2 MB).

**Navegación e interfaz**

- Cambios de estructura propuestos en el bloque 6: (1) opciones en un menú con la foto en la barra de escritorio; (2) separar «mi perfil público» de «mi zona»; (3) juntar Estancias, Contratos y Reseñas en «Mis alquileres»; (4) «Publicar anuncio» sale dos veces en «Mis anuncios» en escritorio.
- Detalles: `/terminos` y `/privacidad` dicen «Mi cuenta y mis datos»; las pantallas del perfil no tienen «volver al perfil»; las filas («Contratos») no coinciden con su título («Mis contratos»); roles y títulos de reseña con «/a»; fecha de los textos legales al tocarlos.
- Formularios: `/denunciar` vacía los campos si falla el envío; revisar el resto de formularios largos; en el asistente, conservar el valor anterior de un campo no válido (hoy se guarda vacío); en un borrador, el periodo «sin elegir» no se recuerda tras recargar; casillas marcadas durante una carga muy lenta pueden desmarcarse; en móvil, la barra inferior puede tapar el campo enfocado al final de la página.
- Revisión de la 7a sin hacer: D5 (identificadores largos en contrato e inventario: toca el texto firmado, pendiente del abogado), D8 barra de progreso del asistente, D10 índice en las páginas legales, D11 estados vacíos con acción, A7 botones desactivados con ayuda, P3 a P6 (JavaScript sin usar, rutas pesadas, variabilidad del TBT, bfcache).
- Esqueleto de carga en `/anuncios` solo con `<Suspense key={filtros}>` propio y repitiendo la prueba de los chips (decisión 74).
- Modo oscuro.

**SEO y rendimiento**

- Más páginas de ciudad (Santiago, Valencia, Sevilla…), con texto propio (barrios, precios), y páginas por barrio o filtros populares.
- Indexar «busco» y perfiles (hoy no, por privacidad): decidir con el abogado.
- Con dominio: comprobar Lighthouse y la tarjeta de WhatsApp con un anuncio real; con Supabase real, el CLS del perfil y el peso de las fotos.
- Calidad de las tarjetas (de 75 a ~60), opcional (`docs/PESO-DE-LAS-FOTOS.md`).
- Fotos a escala: si el tráfico pasa de 150 GB/mes o los ficheros de 60 GB, estudiar CDN o almacenamiento propio.
- Prueba de carga antes de abrir a varias ciudades.

**Pruebas y calidad**

- e2e que faltan: flujo de la fianza y la liquidación (escritorio y móvil) y la tarea diaria con Supabase real; llaves «pendiente de confirmar»; contrato en móvil; reseñas y biografía con datos personales.
- Probar la subida de fotos en un **iPhone real** con Safari (que la foto salga en WebP).
- Repetir con un admin y con `CRON_SECRET` bien puesto lo que la auditoría no pudo probar (`/admin`, recordatorios de llaves y plazos).
- Pruebas posiblemente frágiles: formularios de `/admin` que hacen `router.refresh()` tras el éxito (`listing-flag-form.tsx`); repasar las acciones que refrescan su propia página desde el servidor. Nota de producto: «Decisión registrada» se ve solo un instante antes de que la notificación salga de las pendientes.
- `/estado` no comprueba la tabla de anuncios archivados (la lee con la clave pública, sin permiso).
- «Sentry apagado»: aviso de React (error 418) en ~1 de cada 70 cargas con carga artificial muy alta; investigar si falla en GitHub.
- Las pruebas de navegador dan por hecha una base recién creada (en local, `db reset` entre pasadas).
- Subir `axe` y Lighthouse a la CI.
- Actualizar `docs/CHECKLIST-LANZAMIENTO.md` (fecha del 17 de noviembre; habla de 12 preguntas al abogado).

**Operación y herramientas**

- Sentry: subir los *source maps* para leer los errores del navegador.
- Monitores también para la portada, `/anuncios` y `/habitaciones/lugo` (decisión del usuario: Sentry de pago o UptimeRobot).
- Revisar las migraciones con las skills de Supabase (solo informe; lo que salga, bloque aparte).
- Skills de Vercel: si se instalan, con versión fijada y revisadas, sin lo de Next 16.
- Tarea de purga automática de los plazos de conservación.
- Nombres internos «convivo» (repositorio, `package.json`, variables de sesión, `@convivo.test`, dominio de prueba): renombrar solo con motivo.

**Modelo de negocio** (diciembre de 2026, sin decidir; detalle en `CONTEXTO-PROYECTO.md` §6)

- **Contrato por persona:** un contrato por habitación entre propietario e inquilino es el caso ideal y encaja con la app (dos partes). Un contrato único con varios inquilinos (solidario, con anexo cuando entra o sale alguien) exige reformar firma, DNI, fianza y liquidación; aparcado.
- **«Proponer sustituto»:** cuando un inquilino se va, propone a alguien de la plataforma, el propietario aprueba y se genera un contrato nuevo. Sustituiría gran parte del realquiler y mantiene la comisión en el propietario.
- **Límite de habitaciones por cuenta** como «inquilino que realquila» (por ejemplo, 3), y historial previo como inquilino para el tramo gratuito.
- **Estancias retroactivas:** decidir si cuentan en la reputación visible cuando haya tráfico real.
- **Auditoría externa del modelo** (fugas y puntos ciegos), pendiente de encargar.

**Más adelante**

- **Fase B de pagos** con socio regulado (cobro de rentas o fianzas; el seguro de impago, en duda por el RDL). Antes, preguntas 12, 14 y 15.
- **App móvil (hecha, ver `docs/APP-MOVIL.md`):** probarla en teléfonos reales, capturas para las fichas, enviarla a las tiendas; después, estudiar un MCP de App Store Connect.

## Prueba de principio a fin (2-ene-2027)

Recorrido en móvil con cuentas inventadas. Arreglado: el inquilino perdía la conversación y el título al firmar (el anuncio se pausa solo); sin aviso en la app al recibir un interés, aceptarlo o proponer una estancia; fianza del anuncio por encima de una mensualidad; el contrato no copiaba el certificado energético; texto del contrato firmado interminable en móvil. Migración `20270122000100`.
