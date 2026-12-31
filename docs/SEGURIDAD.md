# Hommie · Seguridad

> Revisión del departamento de ciberseguridad, 31 de diciembre de 2026. Revisado: base de datos (permisos, funciones y reglas), archivos, web y dependencias. No es una auditoría externa ni una prueba de intrusión sobre producción (no existe todavía).

## Corregido en esta revisión

| Gravedad | Qué pasaba | Qué se ha hecho |
|---|---|---|
| Alta | Cualquiera, sin cuenta, podía listar todos los archivos de fotos de anuncios (también borradores) y de perfil, con los identificadores de usuario. | Cada persona solo lista los suyos. |
| Alta | En el inventario, una parte podía cambiar una foto ya anotada sin que se anularan las confirmaciones: la prueba de la fianza se podía falsear. | Una foto anotada no se puede borrar ni sustituir. |
| Media | Un enlace preparado de Hommie podía acabar, al entrar, en una web ajena (suplantación). | Se rechazan esas direcciones. |
| Media | Saltándose la web se podían publicar anuncios discriminatorios o con teléfonos, y enviar contratos con fianza de más, garantía fuera de tope, cláusulas prohibidas o de habitación fuera de Galicia. | Lo comprueba también la base de datos. |
| Media | El canal público de denuncias se podía inundar sin límite. | Tope diario real. |
| Baja | Sin tope de anuncios, estancias propuestas ni archivos subidos; se podía falsear la fecha de un anuncio para salir el primero. | Topes diarios y fecha puesta por el sistema. |
| Baja | Componentes con fallos conocidos (uno crítico, solo en desarrollo). | Actualizados. Queda un aviso en una pieza interna de Next que solo afecta al compilar. |

## Antes de abrir al público (hace falta Sergio, en los paneles)

1. Supabase → Authentication: activar **Confirm email**, **protección de contraseñas filtradas** (plan Pro), longitud mínima de contraseña 8 o más y **CAPTCHA** (Cloudflare Turnstile; necesita además un cambio en el formulario, que haremos).
2. Verificación en dos pasos en las cuentas de **GitHub, Supabase, Vercel, Resend, el registrador del dominio y el correo**. Es lo que más protege y no es código.
3. Claves de producción nuevas, solo en Vercel; nunca en el chat.

## Pendiente de programar (por orden)

1. **Segundo factor obligatorio para administradores**: hoy una contraseña robada de un admin da acceso a la moderación.
2. **CAPTCHA** en registro, acceso, recuperación y denuncias: nuestros límites se saltan llamando a Supabase directamente.
3. **El texto del contrato lo manda el navegador**: el casero podría, con conocimientos técnicos, enviar un texto distinto de la plantilla (la otra parte firma el texto que ve). Que solo el servidor pueda enviarlo.
4. **Cobros**: revisarlos cuando existan (verificación de los avisos del proveedor, importes calculados en el servidor, sin datos de tarjeta en Hommie).
5. Los perfiles son públicos y se pueden recopilar en bloque por la API; decidir si hace falta limitarlo (privacidad).
6. La mayoría de edad y la aceptación de condiciones solo las exige el formulario.
7. `/estado` es público y dice qué está configurado (sin claves); restringirlo en producción.

## Si algo pasa (brecha de datos)

Cambiar las claves afectadas en Supabase y Vercel, cerrar sesiones, guardar los registros y avisar al abogado el mismo día: una brecha con DNI o contratos puede tener que comunicarse a la AEPD en 72 horas.
