# Registro de actividades de tratamiento (art. 30 RGPD) · BORRADOR

> Borrador técnico para revisar con el abogado. Describe lo que hace hoy el código. El registro es interno: no se publica, pero hay que enseñarlo si lo pide la AEPD.

**Responsable:** [POR COMPLETAR: nombre de la sociedad, NIF, domicilio y email]. **Delegado de protección de datos:** no designado [Validar si es obligatorio].

Los plazos están en `conservacion.md`.

| Actividad | Para qué | Personas | Datos | Destinatarios y encargados | Base legal |
|---|---|---|---|---|---|
| Cuentas y perfiles | Identificar a quien usa Hommie | Personas usuarias | Email, nombre, foto, año de nacimiento, ciudad, ocupación, hábitos | Supabase, Vercel, Resend. El perfil es público | Contrato |
| Anuncios y búsquedas guardadas | Publicar y avisar | Quien anuncia o busca | Anuncio, dirección exacta, fotos, filtros guardados | Supabase, Vercel. La dirección, solo a interesados aceptados | Contrato |
| Conversaciones y estancias | Poner en contacto | Personas usuarias | Mensajes, fechas | La otra parte | Contrato |
| Reseñas y reputación | Informar a otros | Quien reseña y quien es reseñado | Notas, texto, respuestas | Público | Interés legítimo |
| Contratos, inventario, fianza, acta | Documentar el alquiler | Las partes | Nombre, DNI/NIE o pasaporte, domicilio, email, firma, fotos, importes. En un temporal por tratamiento médico, ese motivo (dato de salud, consentimiento expreso) | Solo las partes | Contrato; art. 9.2.a para la salud |
| Cobro a quien arrienda | Cobrar y facturar | Quien arrienda | Marca y 4 cifras de la tarjeta, importes | Stripe, gestoría | Contrato y obligación legal |
| Avisos al móvil y emails | Avisar | Personas usuarias | Identificador del móvil, email | Expo, Apple, Google, Resend | Contrato y consentimiento |
| Seguridad y antifraude | Evitar abusos | Personas usuarias | Huellas HMAC de IP, navegador y email | Supabase | Interés legítimo |
| Moderación y avisos de contenido ilegal | Cumplir el DSA | Denunciantes (también sin cuenta) y denunciados | Motivo, explicación, nombre y email | Autoridades si la ley lo exige | Obligación legal |
| Errores técnicos | Mantener el servicio | — | Avisos limpios, sin datos de personas | Sentry | Interés legítimo |

**Transferencias fuera del EEE:** revisar en cada contrato de encargo (Vercel, Stripe, Resend, Sentry, Expo, Apple, Google). [POR COMPLETAR]

**Medidas de seguridad:** permisos por fila en la base de datos, cifrado en tránsito, almacenes privados para fotos y resguardos, huellas en lugar de datos en claro, límites de intentos y registro de moderación que no se puede borrar. Detalle en `docs/SEGURIDAD.md`.
