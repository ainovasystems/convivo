# Hommie · Decisiones tomadas (una línea cada una)

> Resumen para el chat de planificación. **El texto que manda es el de `CLAUDE.md` → «Decisiones tomadas»**, con el mismo número; si no coinciden, gana `CLAUDE.md`. Claude Code añade aquí la línea de cada decisión nueva al cerrar el bloque.
> Estado a **31 de diciembre de 2026** (121 decisiones). Las marcadas ~~tachadas~~ ya no valen; se dejan para que no se reutilice su número.

1. Next.js 15.5 (no 16) con middleware clásico.
2. Tres clientes de Supabase (navegador, servidor, middleware) y un cuarto de administración aislado, solo en el servidor.
3. El middleware no rompe si faltan las variables de Supabase.
4. Las rutas privadas redirigen a «Entrar» desde el middleware.
5. Tipografía Plus Jakarta Sans autoalojada.
6. Identidad marrón y blanco (nogal #7b4b2a, miel #f4b740), botones en píldora, sin modo oscuro.
7. La CLI de Supabase va como dependencia de desarrollo.
8. Playwright fijado a la versión del Chromium de la sesión en la nube.
9. Año de nacimiento, no fecha completa; se muestra la edad exacta.
10. Columnas de la base de datos en inglés; textos de interfaz en español.
11. Dirección exacta en una tabla aparte, que solo ven el dueño y los interesados aceptados.
12. Hábitos y reglas con claves cerradas: no se pueden guardar ni filtrar criterios discriminatorios.
13. Se admiten borradores incompletos; lo obligatorio se exige al publicar.
14. Estancias retroactivas, con doble confirmación, contra el arranque en frío de la reputación.
15. Los cambios de estado de las estancias van por funciones de la base de datos, nunca directos.
16. Doble ciego sin tarea programada: se guarda la fecha prevista de publicación.
17. Las medias de reseñas se calculan con funciones que solo cuentan las publicadas.
18. Denuncias con vínculos reales al objeto denunciado y exactamente un objeto por denuncia.
19. Borrar la cuenta anonimiza, no borra en cascada: las reseñas se conservan.
20. Fotos de anuncios públicas, máximo 5 MB, escritas solo en la carpeta del usuario.
21. La foto de perfil se guarda como ruta de su carpeta, nunca como URL libre.
22. El enlace mágico solo sirve para cuentas que ya existen.
23. Límite de las acciones del servidor subido a 3 MB por las fotos de perfil.
24. Componentes de formulario accesibles compartidos.
25. Asistente de publicación en una sola página, con el paso en la URL y el borrador en la base de datos.
26. Las fotos se suben directamente al almacén desde el navegador.
27. Sin mapa: solo barrio o zona.
28. El mensaje de «Me interesa» es el primer mensaje del chat.
29. Los compañeros se añaden pegando el enlace a su perfil; no hay buscador de personas.
30. Límites de frecuencia en la base de datos, no en la memoria del servidor.
31. ~~Barra inferior con Buscar, Mensajes, Publicar, Reseñas y Perfil~~ (cambiada por la 78 y la 100).
32. Respuesta pública única y no editable a cada reseña.
33. Ocultación cautelar de una reseña solo por datos personales, con límite de denuncias y revisión de un admin.
34. Avisos de ventana de reseña con la tarea diaria de Vercel, no desde Postgres.
35. Señales anti-abuso solo como huellas con secreto: la IP no se puede recuperar.
36. Datos en Europa: Vercel en París y Supabase en la UE.
37. Política de seguridad de scripts con nonce, sin `unsafe-inline`.
38. El límite de acceso cuenta fallos y cuentas distintas, no intentos.
39. El borrado de cuenta lo hace la base de datos, también si se borra desde el panel.
40. Sin banner de cookies mientras solo haya cookies técnicas.
41. «Solo chicas/chicos»: campo y filtro quitados por la Ley 15/2022 (revocada la decisión original).
42. Las marcas de fraude no despublican ni avisan al anunciante; decide un admin.
43. El registro de moderación lo escribe la base de datos: no se modera sin dejar rastro.
44. El canal de denuncias (DSA) está abierto a personas sin cuenta.
45. Al borrar la cuenta se habla de «desvincular», no de «anonimizar» (pendiente: si se corta el enlace con la estancia).
46. Borrar la cuenta no sirve para escapar de las reseñas: con el mismo email vuelve el historial.
47. El contrato firmado es la estancia confirmada: cada contrato da reseñas verificadas.
48. Se firma el texto exacto, protegido con su huella.
49. Firma electrónica simple, con el DNI/NIE dentro del texto; la avanzada, más adelante.
50. Inventario confirmado por los dos y bloqueado, con fotos privadas.
51. Guía de la fianza con dos versiones (Galicia y resto de España); lo no verificado no se afirma.
52. La web de pruebas no se indexa; una sola variable lo enciende en producción.
53. Ninguna URL absoluta escrita a mano: todas salen de la variable de la URL pública.
54. Páginas de ciudad solo para el piloto; perfiles y «busco» no se indexan.
55. Los datos estructurados nunca llevan dirección exacta ni coordenadas.
56. CI con un Supabase local en GitHub, nunca contra «Convivo pruebas».
57. Sentry opcional, apagado sin clave, en la UE y sin datos personales.
58. Un solo monitor de disponibilidad, sobre `/api/salud`.
59. Producción se instala y actualiza a mano por el editor SQL; Claude Code nunca la toca.
60. Fotos: se mide el tráfico antes de migrar a otro almacén.
61. Contrato de habitación solo en Galicia; fuera, un aviso y la estancia se confirma en el chat.
62. ~~Línea «DNI/NIE» en blanco en los contratos~~ (sustituida por la 101).
63. Búsqueda en una columna, con filtros plegados y chips.
64. Seguimiento de la fianza sin tocar dinero: solo estados, fechas y constancia.
65. ~~Llaves dadas por confirmadas a los 7 días~~ (revisada por la 68; sigue: declara el inquilino, confirma el casero).
66. El resguardo del depósito es solo del casero; las dos partes ven estado, fecha y número.
67. Paquete de pruebas como página imprimible a PDF, no PDF generado en el servidor.
68. Hommie nunca da por confirmada la entrega de llaves: solo la confirma el casero.
69. La liquidación de salida solo documenta: no media, no propone cifras, no decide.
70. La liquidación se cierra al confirmarla los dos, también con discrepancias.
71. Datos personales en texto público: se bloquean, no pasan a revisión.
72. Datos sensibles de terceros: se avisa, no se detecta.
73. Renombrado a Hommie solo en lo que ve el usuario; los nombres internos siguen siendo «convivo».
74. `/anuncios` sin esqueleto de carga (rompía la navegación de los filtros).
75. Solo se confirma el inventario que se ha visto (lo impone la base de datos).
76. Un solo formato exacto de importes en la fianza y la liquidación.
77. Margen de 7 días tras declarar las llaves antes de decir que el casero no confirmó (no es confirmación automática).
78. «Avisos» sustituye a «Reseñas» en la barra inferior del móvil.
79. Primero la migración, después el código.
80. Qué aviso está atendido lo decide la base de datos.
81. La contraseña solo se cambia con «¿Olvidaste tu contraseña?»; el email de la cuenta no se cambia.
82. El email de recuperación enlaza directo a Hommie, para abrirlo en otro dispositivo.
83. Remitente único `info@hommie.es`.
84. Una reseña propia no se borra: se solicita su retirada y decide un admin.
85. El registro no dice si un email ya tiene cuenta.
86. El canal de denuncias solo admite enlaces de Hommie.
87. Archivar un anuncio cerrado solo lo quita de «Mis anuncios».
88. En el chat, Enter envía en escritorio y salta de línea en el móvil.
89. Los textos libres del contrato que solo ven las partes no se bloquean: llevan una pista.
90. Bloquear es unilateral, silencioso y reversible, y no toca lo que ya existe (tampoco impide reseñar).
91. Denunciar en el chat es la denuncia interna de siempre; moderación no lee conversaciones.
92. «Registrada a posteriori»: fechas pasadas admitidas con aviso; reseñas a los 7 días y con etiqueta.
93. Las estancias no se cierran solas: «Terminó · sin cerrar» y aviso para cerrarla.
94. La ocultación cautelar se comunica a quien escribió la reseña, sin decir quién denunció.
95. El rechazo de un interés es definitivo, avisado antes y explicado después.
96. ~~«Mi cuenta» en el perfil y en el menú~~ (sustituida por la 100).
97. Las fotos HEIC/HEIF del iPhone se convierten en el navegador.
98. Desplazamiento animado solo si no se pide «reducir movimiento».
99. `upgrade-insecure-requests` solo por https y guardar el perfil sin revalidar desde el servidor; las pruebas inestables se arreglan buscando la causa, nunca se saltan ni se borran.
100. Navegación mínima; lo de la persona, en una lista dentro del perfil; sin accesos repetidos ni elementos no pedidos.
101. DNI/NIE y domicilio de cada parte obligatorios solo para firmar un contrato; solo los ven las dos partes.
102. Contratos según el RDL 29/2026: habitual o temporal, LAU, fianza de una mensualidad, garantía adicional con tope, sin seguro de impago.
103. Avisos del IGVS solo informativos: Hommie no calcula el depósito, no lo tramita, no cobra ni custodia.
104. Hommie es solo para alquileres de más de 31 días; estancia mínima de 32 días o más; precio siempre mensual.
105. ~~Temporal = anuncio con fecha de fin~~ (sustituida por la 109).
106. «Particular/Profesional» y el consentimiento del realquiler se declaran, no se verifican.
107. Anuncios anteriores a las normas: los que no cumplían la duración se pausaron (completada por la 111).
108. Zona tensionada (Santiago y A Coruña): solo un aviso; no se calcula ni limita el precio.
109. Quien publica elige vivienda habitual o temporal; temporal con causa y de 32 días a 12 meses.
110. La causa del temporal se acredita sin que Hommie guarde ningún documento.
111. Anuncios anteriores a las normas: 15 días para completarlos; después dejan de verse.
112. Contrato cancelado sin firmar: DNI/NIE y domicilio borrados (el texto, a los 30 días).
113. Las cláusulas rechazadas dicen el motivo legal; nada da a entender que un contrato es legal por no saltar avisos.
114. Cuentas suspendibles por un admin, con motivo, reclamación y aviso a quien hablaba con ella (cambia «no hay suspensión»).
115. Para firmar vale el pasaporte además del DNI/NIE (amplía la 101); firmar pausa el anuncio; una reseña solo puntúa si hay contrato firmado en Hommie.
116. Firma con código por email y sello de tiempo opcional; el código está apagado hasta que los emails funcionen.
117. Cobro: inquilino 0 €; propietario 49 € habitación, 99 € piso, Plan Casero 129 €/año; tarjeta antes de enviar y cargo al entrar. Activable por comunidad, todo apagado; sin mover fianzas.
118. Toda España: al entrar se elige comunidad y las reglas salen de dónde está la vivienda (cambia las 51 y 61 en lo informativo; el contrato de habitación sigue solo en Galicia hasta revisar plantillas).
119. Acta de salida firmada por las dos partes e inmutable; aviso de fin de contrato.
120. Piso entero con varios inquilinos: cada uno pone sus datos y firma; responden solidariamente (pendiente del abogado).
121. «Proponer sustituto» (no cambia el contrato), «Invita a tu casero», canal de llegada sin cookies y avisos (suma de habitaciones, temporales encadenados) que solo informan.
