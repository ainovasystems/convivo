# Hommie · Contexto del proyecto (para planificar)

> Para el chat de planificación. Estado a **4 de diciembre de 2026**, tras el bloque 3 del RDL 29/2026 («ajustes tras las respuestas preliminares»).
> Qué toca y qué falta: `HOJA-DE-RUTA.md`. Decisiones en una línea: `DECISIONES.md`. Cómo trabajamos: `COMO-TRABAJAMOS.md`. Detalle técnico: `CLAUDE.md` (si algo choca, manda `CLAUDE.md`).

## 1. Qué es

**Hommie** (hommie.es; «Convivo» era el nombre provisional y solo queda en nombres internos) es una web en español para **vivienda compartida en España**: un «LinkedIn de la vivienda compartida» que además **sustituye a la inmobiliaria en lo básico** (contrato, firma, inventario y seguimiento de la fianza).

- **Público:** jóvenes y universitarios; también caseros particulares e inmobiliarias pequeñas.
- **Anuncios:** habitación en piso compartido, piso entero y «busco piso o compañero». Solo alquileres de **más de 31 días**, con precio mensual.
- **Perfiles** con biografía, ciudad, ocupación, edad (mínimo 18), hábitos y reputación.
- **Lo que nos diferencia: reseñas verificadas.** Solo se reseña tras una **estancia confirmada por las dos partes**, en cuatro direcciones (inquilino → vivienda, inquilino → casero, casero → inquilino y entre compañeros). Doble ciego (no se publican hasta que reseña la otra parte o pasan 14 días) e inmutables.

**App móvil:** hay una app para Google Play y App Store (carpeta `mobile/`) que muestra la web y añade avisos al móvil. Falta publicarla: cuentas de las tiendas, web de producción y pruebas en teléfonos reales (`docs/APP-MOVIL.md`).

## 2. Estado actual

**Todo el producto funciona en la web de pruebas** (https://convivo-six.vercel.app, base de datos «Convivo pruebas» en Europa). **No hay producción** y **nada se abre al público sin el abogado**.

- **Funciona:** cuentas y perfiles, búsqueda, publicación (también con fotos del iPhone), chat con denunciar y bloquear, estancias, reseñas, moderación, canal público de denuncias (DSA), mis datos y borrar la cuenta, páginas de ciudad para buscadores (indexación apagada) y contratos de principio a fin: firma, inventarios, fianza y liquidación de salida.
- **Adaptación al RDL 29/2026 (bloques 1 a 3, diciembre de 2026), todo en borrador para el abogado:**
  - **Bloque 1, contratos:** cuatro plantillas (vivienda habitual o temporal, piso o habitación; todas por la LAU), fianza fija de una mensualidad, garantía adicional aparte con tope, sin seguro de impago ni gastos de gestión para el inquilino, DNI/NIE y domicilio de cada parte dentro del texto firmado, avisos del IGVS solo informativos.
  - **Bloque 2, anuncios:** más de 31 días en todos, «Particular»/«Profesional» y consentimiento del realquiler declarados, filtro anti-discriminación ampliado (raza o etnia y discapacidad), aviso de zona tensionada en Santiago y A Coruña.
  - **Bloque 3, ajustes tras las respuestas preliminares:** quien publica elige vivienda habitual o temporal; la causa del temporal se acredita **sin que Hommie guarde ningún documento** (el casero marca que ha visto el justificante); estancia mínima en días (32 o más); datos de un contrato cancelado sin firmar borrados a los 30 días; anuncios antiguos con 15 días para completarse (en pruebas, 7, hasta el 18 de diciembre) y después ocultos.
- **Calidad:** cada cambio pasa en GitHub lint, tipos, 730 pruebas de lógica y base de datos, la compilación y 152 recorridos de navegador (12 se saltan a propósito), más la búsqueda de claves filtradas. Sin probar: e2e de fianza y liquidación, un iPhone real, emails reales y la tarea diaria con su secreto real.

## 3. Cómo funciona, en corto

- **Buscar y contactar:** «Me interesa» abre un chat; el anunciante acepta (se desbloquea la dirección exacta) o rechaza (definitivo). Aviso fijo: «Nunca pagues antes de ver el piso».
- **Estancia:** se propone en el chat y la confirma la otra parte, o la crea la firma del contrato. Se admiten estancias pasadas, con la etiqueta «Registrada a posteriori» en sus reseñas.
- **Contrato:** lo prepara el casero desde el chat (habitación, solo en Galicia), cada parte pone sus datos, se firma escribiendo el nombre y queda la huella del texto. Firma electrónica simple.
- **Fianza:** constancia del depósito, la entrega de llaves, el plazo de un mes para devolver, la devolución y la liquidación de daños nuevos. Si el casero no responde: avisos, reloj y un paquete de pruebas imprimible.

## 4. Qué falta para abrir y qué viene después

- **Abogado:** revisión de plantillas, textos de la fianza, normas de los anuncios y textos legales (preguntas en `HOJA-DE-RUTA.md`).
- **Producción:** montarla con `DEPLOY.md` (Supabase y Vercel de pago, en la UE), dominio (hommie.es comprado, sin entregar), emails con Resend, datos del responsable en `/privacidad` y `/terminos`, y una pasada manual de accesibilidad. Lista completa con responsables: `CHECKLIST-LANZAMIENTO.md`.
- **Después:** **piloto en Lugo** (Galicia, donde existe el contrato de habitación).

## 5. Decisiones de producto vigentes (no reabrir sin motivo nuevo)

Lista numerada completa en `DECISIONES.md`. Las que más condicionan lo que se planifique:

1. **Reseñas solo tras estancia confirmada por los dos**, doble ciego e inmutables, con las reglas en la base de datos. El autor no borra: pide la retirada.
2. **Firmar el contrato confirma la estancia.** Se firma el texto exacto; firma simple, la avanzada más adelante.
3. **Hommie no toca dinero** en la fianza ni en la liquidación: solo documenta, no media, no propone cifras. Las llaves solo las confirma el casero.
4. **DNI/NIE solo para firmar un contrato**, escrito por cada parte, solo el número, visible solo para las dos partes (ni admins). Nunca en el perfil ni en el registro. Nunca nacionalidad, origen, religión ni salud; ningún documento de la causa del temporal.
5. **Solo alquileres de más de 31 días.** Temporal con causa y hasta 12 meses; habitual con o sin fecha de fin. Fianza de una mensualidad; garantía adicional aparte que nunca se llama fianza; sin seguro de impago.
6. **Contrato de habitación solo en Galicia.** Fuera, la estancia se confirma en el chat.
7. **Declarado, no verificado:** «Particular»/«Profesional», consentimiento del realquiler y mayoría de edad. Zona tensionada: solo un aviso.
8. **Texto público sin datos personales** (anuncios, reseñas, respuestas, biografía): se bloquea, no se revisa. El chat no se controla. Datos sensibles de terceros: solo se avisa.
9. **Sin «solo chicas/chicos»** como campo ni filtro (Ley 15/2022). No se bloquea por sexo, edad ni situación laboral o familiar en la descripción (pendiente del abogado).
10. **Moderación:** las marcas de fraude no despublican ni avisan; ocultación cautelar solo por datos personales y comunicada al autor; bloquear es silencioso y no toca lo que ya existe; moderación no lee conversaciones; no hay suspensión de cuentas.
11. **Borrar la cuenta desvincula:** las reseñas se conservan y, si vuelve con el mismo email, recupera su historial.
12. **Privacidad y datos en Europa:** sin mapa ni dirección exacta hasta aceptar el interés; solo cookies técnicas (sin banner); perfiles y «busco» no se indexan; la web de pruebas no se indexa.
13. **Cuenta:** la contraseña solo se cambia con «¿Olvidaste tu contraseña?»; el email no se cambia; registro y acceso no revelan si un email tiene cuenta.
14. **Navegación mínima:** lo de la persona, dentro del perfil; no se añaden botones ni accesos que el encargo no pide.
15. **Operación:** Claude Code nunca toca producción; producción se actualiza a mano por el editor SQL; primero la migración y después el código.

## 6. Modelo de negocio (sin decidir)

Sin cerrar; los importes se fijan **después del piloto** y de hablar con unos 10 propietarios de Lugo. En el piloto **Hommie no cobra ni mueve dinero**: la app no tiene ningún mecanismo de cobro.

**Dirección recomendada:**
- **Comisión que paga solo el propietario** al firmar el contrato en la app, muy por debajo de una inmobiliaria (una mensualidad más IVA, o entre el 8 y el 12 % de la renta anual), sin cuota recurrente.
- **Habitaciones que ofrece un inquilino** que busca compañero (realquiler): gratis.
- **Fase B, después del piloto:** el primer mes de renta lo cobra un socio de pagos regulado (Stripe Connect, Mangopay, Adyen o GoCardless); Hommie no toca los fondos.
- **Más adelante:** anuncios destacados, firma avanzada de pago, herramientas para pequeños caseros e inmobiliarias.

**Sin decidir (llevar a las conversaciones con propietarios):** quién paga en habitaciones, si pisos y habitaciones llevan la misma comisión, cuota fija o porcentaje del primer alquiler, y si el contrato es gratis durante el piloto.

**Ideas aparcadas del modelo (diciembre de 2026, sin decidir):**
- **Contrato por persona:** un contrato por habitación entre propietario e inquilino es el caso ideal y encaja con la app (dos partes). Un contrato único con varios inquilinos (solidario, con anexo cuando entra o sale alguien) exige reformar firma, DNI, fianza y liquidación; aparcado.
- **«Proponer sustituto»:** cuando un inquilino se va, propone a alguien de la plataforma, el propietario aprueba y se genera un contrato nuevo. Sustituiría gran parte del realquiler y mantiene la comisión en el propietario.
- **Límite de habitaciones por cuenta** como «inquilino que realquila» (por ejemplo, 3), y historial previo como inquilino para el tramo gratuito.
- **Estancias retroactivas:** decidir si cuentan en la reputación visible cuando haya tráfico real.
- **Auditoría externa del modelo** (fugas y puntos ciegos), pendiente de encargar.

**Límites ya conocidos:** el RDL 29/2026 prohíbe exigir al inquilino un seguro de impago y el art. 20 LAU pone los gastos de gestión y formalización a cargo del casero, así que **cobrar al inquilino por el contrato y ofrecer seguro de impago quedan en duda** hasta las preguntas 12, 14 y 15 al abogado.

## 7. Riesgos

- **Legal:** todo lo del RDL 29/2026 está interpretado sin el BOE verificado por el abogado; plantillas, textos de la fianza y textos legales siguen en borrador. Marca «Hommie» frente a «homming», sin resolver.
- **Arranque en frío:** una web de reseñas vale poco sin reseñas. Respuesta: piloto en una sola ciudad, sembrando reputación con contratos y estancias pasadas.
- **Fraude** (pagos por adelantado, «estoy en el extranjero»): detección, aviso en el chat y moderación; vigilarlo en el piloto.
- **Que el trato se cierre fuera** (ver «Fugas»): sin contrato en Hommie no hay reseña verificada.
- **Operación:** una sola persona no técnica; producción se monta y actualiza a mano.

## 8. Fugas conocidas (lo que hoy se puede saltar o no está comprobado)

- **El trato puede salir de Hommie:** el chat no se controla, así que se pueden intercambiar teléfonos y firmar fuera.
- **Reglas solo en la web** (llamando directamente a la API se saltan): filtro anti-discriminación, datos personales en anuncios y biografía, cláusulas prohibidas, importes de fianza y garantía adicional, contrato de habitación solo en Galicia y dominio de los enlaces del canal de denuncias.
- **Declaraciones sin verificar:** particular o profesional, realquiler, mayoría de edad y la causa del temporal (la comprueba el casero).
- **Reseñas de estancias pasadas** («Registrada a posteriori») que nadie comprueba (pregunta 28).
- **Quien vuelve con otro email** no recupera su historial: solo sale «Cuenta nueva» y un indicio para el admin si comparte conexión.
- **Sin comprobar de verdad:** URL directa del trámite del IGVS, fotos en un iPhone real, flujos completos de fianza y liquidación en navegador.

## 9. Preguntas abiertas

- **Abogado (lo que más cambia):** plantillas y temporal (30-32), DNI y conservación (33), IGVS y fianza (4, 16, 35), exclusiones que no bloqueamos (43), anuncios profesionales y realquiler (41, 42), reseñas «Registrada a posteriori» (28), retirada de reseñas y RGPD (26), pagos y cobros (12, 14, 15), marca (18).
- **Producto:** modelo de negocio y precios; objetivos y captación del piloto en Lugo; quién modera en producción; si el paquete de pruebas necesita un PDF real (decisión 67); si al borrar la cuenta se corta el enlace con la estancia (decisión 45); los cuatro cambios de estructura de la navegación aparcados en el bloque 6.
