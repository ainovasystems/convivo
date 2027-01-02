import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/legal/legal-page";
import { COMPANY } from "@/lib/legal/company";

export const metadata: Metadata = { title: "Política de privacidad (borrador)", robots: { index: false } };

export default function PrivacyPage() {
  return (
    <LegalPage title="Política de privacidad" updated="31 de diciembre de 2026">
      <section>
        <h2>1. Quién es el responsable</h2>
        <ul>
          <li>Responsable: {COMPANY.name}</li>
          <li>NIF: {COMPANY.taxId}</li>
          <li>Domicilio: {COMPANY.address}</li>
          <li>Email de contacto para privacidad: {COMPANY.email}</li>
          <li>Delegado de protección de datos: [POR COMPLETAR: indicar si se nombra o si no es obligatorio]</li>
        </ul>
      </section>

      <section>
        <h2>2. Qué datos tratamos</h2>
        <ul>
          <li><strong>Cuenta:</strong> email, contraseña (cifrada, nunca la vemos) y nombre visible.</li>
          <li>
            <strong>Perfil público</strong> (lo que tú decidas poner): foto, presentación, ciudad, ocupación, año de nacimiento
            (se muestra solo la edad, nunca la fecha), idiomas y hábitos de convivencia de una lista cerrada.
          </li>
          <li>
            <strong>Anuncios:</strong> descripción, precio, fotos (sin datos de ubicación GPS) y la dirección exacta, que solo
            ven las personas cuyo interés aceptas.
          </li>
          <li><strong>Conversaciones:</strong> los mensajes que intercambias con otros usuarios.</li>
          <li><strong>Estancias y reseñas:</strong> las fechas de convivencia confirmadas y las reseñas que escribes o recibes.</li>
          <li>
            <strong>Contratos firmados en Hommie:</strong> tu nombre y apellidos, tu DNI, NIE o pasaporte (solo el número: nunca una foto del
            documento), tu domicilio a efectos de notificaciones, tu email y tu firma electrónica (el nombre que tecleas, la fecha y
            la hora, y la huella del texto firmado). Los escribe cada parte y solo los ve la otra parte de ese contrato. Entran en el
            texto que se firma.
          </li>
          <li>
            <strong>Documentos del contrato:</strong> las fotos y notas del inventario de entrada y salida, el resguardo del depósito
            de la fianza (solo lo ve el casero) y el seguimiento y la liquidación de la fianza. Solo los ven las dos partes. En un
            contrato temporal, el justificante de la causa se entrega al casero: Hommie no lo recibe ni lo guarda.
            <br />
            <strong>Constancia de la firma:</strong> la fecha y la hora, el email al que se envió el código y una huella (no los
            datos en claro) de la conexión desde la que se pidió.
          </li>
          <li>
            <strong>Si hay varios inquilinos:</strong> los mismos datos de cada uno. Los ven las demás partes de ese contrato.
          </li>
          <li>
            <strong>Pagos (solo quien arrienda):</strong> la marca y los cuatro últimos números de la tarjeta, los importes y el
            estado de cada cargo.
          </li>
          <li>
            <strong>Cómo llegaste:</strong> si te registras desde un enlace de invitación o de una campaña, anotamos cuál.
          </li>
          <li>
            <strong>Suspensiones:</strong> si suspendemos tu cuenta, el motivo, las fechas y quién lo decidió.
          </li>
          <li>
            <strong>Aceptación de las condiciones:</strong> qué versión aceptaste y cuándo.
          </li>
          <li>
            <strong>Alertas:</strong> las búsquedas que guardes para que te avisemos. Puedes borrarlas o quitar los emails
            cuando quieras en «Mis alertas».
          </li>
          <li>
            <strong>App móvil:</strong> si aceptas recibir avisos, un identificador de tu móvil (lo da el servicio de avisos de
            Expo) y si es iPhone o Android. Se borra al cerrar sesión o al borrar la cuenta. No pedimos tu ubicación ni tus
            contactos.
          </li>
          <li>
            <strong>Datos técnicos de seguridad:</strong> una huella cifrada (HMAC) de tu dirección IP y de tu navegador. No
            guardamos la IP en claro y no se puede recuperar a partir de la huella.
          </li>
        </ul>
        <p>
          Fuera de los contratos <strong>no pedimos el DNI</strong>, y no pedimos nacionalidad, origen ni religión. El único dato
          relacionado con la salud que puede aparecer es que un alquiler temporal se hace <strong>por un tratamiento médico</strong>,
          si las partes eligen esa causa: figura en el contrato, sin diagnóstico ni documentos, y la parte arrendataria lo
          consiente expresamente al firmarlo (art. 9.2.a RGPD). Te pedimos que no los incluyas en tus textos: no escribas sobre la salud, la religión, el origen
          racial o étnico, la orientación o la vida sexual, la ideología política o sindical ni los antecedentes penales de
          nadie. Si un contenido publicado incluye datos personales de terceros, en especial sensibles, podemos ocultarlo o
          retirarlo, y cualquier persona puede pedirlo desde el{" "}
          <Link href="/denunciar" className="font-semibold text-brand underline">
            formulario de notificación de contenido ilegal
          </Link>
          .
        </p>
      </section>

      <section>
        <h2>3. Para qué los usamos y con qué base legal</h2>
        <table>
          <thead>
            <tr>
              <th>Finalidad</th>
              <th>Base legal (art. 6 RGPD)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Crear tu cuenta, publicar anuncios, contactar con otras personas y gestionar estancias</td>
              <td>Ejecución del contrato (condiciones de uso)</td>
            </tr>
            <tr>
              <td>Publicar reseñas tras una estancia confirmada</td>
              <td>Ejecución del contrato e interés legítimo en una reputación fiable [POR COMPLETAR: validar]</td>
            </tr>
            <tr>
              <td>
                Preparar, firmar y conservar los contratos entre las partes, con sus inventarios, el seguimiento de la fianza y su
                liquidación
              </td>
              <td>Ejecución del contrato (condiciones de uso) [POR COMPLETAR: validar con el abogado]</td>
            </tr>
            <tr>
              <td>Emails de servicio (nuevo interés, estancia propuesta, avisos de reseña)</td>
              <td>Ejecución del contrato</td>
            </tr>
            <tr>
              <td>Seguridad, prevención de fraude y de reseñas falsas, límites de intentos de acceso</td>
              <td>Interés legítimo</td>
            </tr>
            <tr>
              <td>
                Gestionar notificaciones de contenido ilegal, también de personas sin cuenta (nombre, email y lo que nos
                cuentan)
              </td>
              <td>Obligación legal (Reglamento de Servicios Digitales, arts. 16 y 17)</td>
            </tr>
            <tr>
              <td>Cobrar la tarifa a quien arrienda y llevar la contabilidad</td>
              <td>Ejecución del contrato y obligación legal</td>
            </tr>
            <tr>
              <td>Saber por qué vía llegan las personas usuarias</td>
              <td>Interés legítimo</td>
            </tr>
            <tr>
              <td>Suspender cuentas que incumplen y guardar el motivo</td>
              <td>Interés legítimo y obligación legal (Reglamento de Servicios Digitales)</td>
            </tr>
            <tr>
              <td>Moderación de denuncias y cumplimiento de obligaciones legales</td>
              <td>Obligación legal e interés legítimo</td>
            </tr>
          </tbody>
        </table>
        <p>
          Usamos el contenido que publicas solo para prestar el servicio: mostrarlo, moderarlo, mantener la seguridad y cumplir
          la ley. No vendemos tus datos ni los usamos para publicidad ni para otros fines propios. [POR COMPLETAR: revisar si
          cambia el modelo de negocio]
        </p>
      </section>

      <section>
        <h2>4. Quién más los trata (encargados)</h2>
        <ul>
          <li><strong>Supabase</strong>: base de datos, cuentas y almacenamiento de fotos. Servidores en la Unión Europea. [POR COMPLETAR: región exacta y contrato de encargo]</li>
          <li><strong>Vercel</strong>: alojamiento de la web. Funciones en París (UE). [POR COMPLETAR: transferencias internacionales y cláusulas contractuales tipo]</li>
          <li>
            <strong>Stripe</strong>: pago de la tarifa de quien arrienda. Los datos de la tarjeta los recoge Stripe; Hommie guarda solo
            la marca y los cuatro últimos números. Si borras la cuenta, se elimina tu tarjeta en cuanto no quede ningún cargo pendiente. [POR
            COMPLETAR: ubicación y garantías de transferencia]
          </li>
          <li>
            <strong>Expo, Apple y Google</strong>: entrega de los avisos al móvil (el identificador del móvil y el texto del
            aviso, nunca el de un mensaje). [POR COMPLETAR: contrato de encargo y garantías de transferencia]
          </li>
          <li><strong>Resend</strong>: envío de emails. [POR COMPLETAR: ubicación y garantías de transferencia]</li>
          <li>
            <strong>Sentry</strong>: avisos de errores y vigilancia de las tareas programadas de la web. Solo recibe la configuración y
            avisos técnicos (por ejemplo, que una tarea ha fallado), sin datos de personas: los avisos de errores se limpian antes
            de enviarse. Sus servidores de configuración y de avisos de tareas programadas están en EE. UU. [POR COMPLETAR:
            contrato de encargo, cláusulas contractuales tipo y garantías de transferencia]
          </li>
        </ul>
        <p>Otros usuarios ven lo que haces público: tu perfil, tus anuncios y tus reseñas publicadas.</p>
      </section>

      <section>
        <h2>5. Cuánto tiempo los guardamos</h2>
        <ul>
          <li>Datos de la cuenta, perfil y anuncios: mientras la cuenta exista.</li>
          <li>
            Reseñas: se conservan aunque borres la cuenta, <strong>desvinculadas de tu cuenta</strong> (aparecen como «Usuario
            eliminado»), para no borrar la reputación de otras personas. No es un anonimizado completo: quien convivió
            contigo puede deducir quién la escribió por la estancia. Base legal: interés legítimo (art. 6.1.f RGPD) y la
            excepción de libertad de expresión e información al derecho de supresión (art. 17.3.a). [POR COMPLETAR: validar
            con el abogado y decidir si se corta también el enlace con la estancia]
          </li>
          <li>
            Contratos firmados, con los datos de las partes, sus inventarios con fotos, el resguardo de la fianza, el seguimiento y la
            liquidación de la fianza: se conservan aunque borres tu cuenta, <strong>bloqueados</strong> (nadie puede cambiarlos),
            porque son documentos compartidos con la otra parte. Los borradores se borran y los contratos pendientes de firma se
            cancelan. [POR COMPLETAR: plazo de conservación]
          </li>
          <li>Huellas de seguridad de los intentos de acceso: se eliminan a partir de las 24 horas.</li>
          <li>
            Contratos cancelados sin firmar: los datos de las partes se borran al cancelar y el texto, a los 30 días.
          </li>
          <li>Aceptación de las condiciones y suspensiones: mientras puedan reclamarse responsabilidades.</li>
          <li>Cargos y facturas: los años que exigen las normas fiscales y mercantiles (hasta 6).</li>
          <li>
            Tras borrar una cuenta: una huella cifrada del email y de la conexión durante 2 años, para que nadie pueda escapar de
            sus reseñas creando una cuenta nueva. Si vuelves con el mismo email, recuperas tu historial (interés legítimo:
            prevención del fraude).
          </li>
          <li>Huellas anti-abuso de las reseñas: [POR COMPLETAR: plazo, p. ej. 12 meses]</li>
          <li>Denuncias, notificaciones de contenido ilegal y registro de moderación: [POR COMPLETAR: plazo; propuesta en docs/legal/conservacion.md]</li>
          <li>Copias de seguridad: [POR COMPLETAR: plazo según el plan de Supabase]</li>
        </ul>
      </section>

      <section>
        <h2>6. Tus derechos</h2>
        <p>
          Puedes acceder, rectificar, suprimir, oponerte, limitar el tratamiento y pedir la portabilidad de tus datos. Desde{" "}
          <Link href="/cuenta" className="font-semibold text-brand underline">
            Mi cuenta y mis datos
          </Link>{" "}
          puedes descargar todos tus datos y borrar tu cuenta tú mismo. Para lo demás, escríbenos a [POR COMPLETAR: email].
        </p>
        <p>
          Si aparecen tus datos en un contenido publicado por otra persona, puedes pedir que lo ocultemos o retiremos desde el{" "}
          <Link href="/denunciar" className="font-semibold text-brand underline">
            formulario de notificación de contenido ilegal
          </Link>
          , tengas cuenta o no.
        </p>
        <p>
          Si crees que no hemos tratado bien tus datos, puedes reclamar ante la Agencia Española de Protección de Datos
          (aepd.es).
        </p>
      </section>

      <section>
        <h2>7. Cookies</h2>
        <p>
          Solo usamos <strong>cookies técnicas imprescindibles</strong>: las de inicio de sesión (empiezan por{" "}
          <code>sb-</code>), que sirven para recordar que has entrado, y <code>hommie_zona</code>, que recuerda durante un año la
          comunidad autónoma que eliges. No usamos cookies de analítica, publicidad ni de terceros, así que no te mostramos un aviso de cookies. Si eso cambia, te pediremos permiso antes.
        </p>
      </section>

      <section>
        <h2>8. Menores</h2>
        <p>
          Hommie es solo para mayores de 18 años: al registrarte declaras que lo eres, y el año de nacimiento del perfil no
          admite menores de 18. Para registrarte no pedimos DNI. Si sabemos que una cuenta es de un menor, la suspendemos y borramos sus datos. Puedes
          avisarnos desde el <a href="/denunciar" className="font-semibold text-brand underline">formulario de denuncias</a>.
        </p>
      </section>
    </LegalPage>
  );
}
