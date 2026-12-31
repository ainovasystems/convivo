import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/legal/legal-page";
import { COMPANY } from "@/lib/legal/company";

export const metadata: Metadata = { title: "Condiciones de uso (borrador)", robots: { index: false } };

export default function TermsPage() {
  return (
    <LegalPage title="Condiciones de uso" updated="31 de diciembre de 2026">
      <section>
        <h2>1. Qué es Hommie</h2>
        <p>
          Hommie es una plataforma para encontrar habitación, piso o compañeros de piso, con perfiles y reseñas tras
          una estancia confirmada por las dos partes. La presta {COMPANY.name}, con NIF {COMPANY.taxId} y domicilio en{" "}
          {COMPANY.address} (ver el{" "}
          <Link href="/aviso-legal" className="font-semibold text-brand underline">
            aviso legal
          </Link>
          ).
        </p>
        <p>
          <strong>Hommie no es parte de los contratos de alquiler</strong>, no cobra rentas ni fianzas y no custodia dinero de
          las partes: pone en contacto a las personas y les da herramientas para preparar y firmar su contrato. El acuerdo de
          alquiler es solo entre ellas. Hommie cobra únicamente la tarifa del apartado 7, a quien arrienda.
        </p>
        <p>
          Entre dos particulares no se aplica la normativa de consumo al alquiler que pacten entre ellos (sí la de
          arrendamientos urbanos). Si quien anuncia es profesional, el anuncio lo indica y se aplican además los derechos de
          consumo. La condición de «particular» o «profesional» la declara quien publica.
        </p>
      </section>

      <section>
        <h2>2. Tu cuenta</h2>
        <ul>
          <li>Tienes que tener 18 años o más (un menor no puede firmar un alquiler). Lo declaras al registrarte; si se detecta que una cuenta es de un menor, se suspende y se borran sus datos.</li>
          <li>Los datos de tu perfil deben ser veraces. No suplantes a nadie.</li>
          <li>Eres responsable de guardar tu contraseña.</li>
          <li>
            Puedes borrar tu cuenta cuando quieras desde{" "}
            <Link href="/cuenta" className="font-semibold text-brand underline">
              Mi cuenta y mis datos
            </Link>
            .
          </li>
        </ul>
      </section>

      <section>
        <h2>3. Anuncios</h2>
        <ul>
          <li>Publica solo viviendas que puedas alquilar o compartir legalmente, con fotos y precios reales.</li>
          <li>
            <strong>No se permiten anuncios discriminatorios</strong>: no se puede excluir a nadie por origen, nacionalidad,
            religión, orientación sexual u otros motivos protegidos.
          </li>
          <li>No pidas pagos por adelantado antes de que la otra persona haya visto la vivienda.</li>
          <li>No incluyas en los textos datos personales de terceros.</li>
        </ul>
      </section>

      <section id="orden">
        <h2>Cómo se ordenan los anuncios</h2>
        <p>
          Por defecto salen primero los publicados más recientemente. Puedes ordenarlos por precio, de menor a mayor o al
          revés, y filtrarlos. A igualdad, el orden es fijo. <strong>Nadie puede pagar para salir antes</strong> y ni el tipo de
          anunciante ni la tarifa de Hommie influyen en el orden.
        </p>
      </section>

      <section>
        <h2>4. Reseñas</h2>
        <ul>
          <li>Solo puedes reseñar tras una estancia confirmada por las dos partes, y solo a personas o viviendas de esa estancia.</li>
          <li>
            Hommie no comprueba que la convivencia ocurriera de verdad: comprueba que las dos partes la confirman. Solo cuentan
            en la nota media las reseñas de estancias con contrato firmado en Hommie; las demás se ven sin puntuar. Las
            estancias registradas después de haber empezado se marcan como tales y no puntúan.
          </li>
          <li>
            Las reseñas son públicas, no se pueden editar y se publican cuando la otra parte también reseña o pasados 14
            días (doble ciego).
          </li>
          <li>
            Deben ser honestas y basadas en tu experiencia. No se permiten insultos, datos personales (teléfono, dirección,
            salud…) ni acusaciones de delitos sin base.
          </li>
          <li>
            No escribas sobre la salud, la religión, el origen racial o étnico, la orientación o la vida sexual, la ideología
            política o sindical ni los antecedentes penales de nadie. Si lo haces, la reseña puede ocultarse.
          </li>
          <li>La persona reseñada puede responder una vez, públicamente. Su respuesta sigue las mismas normas.</li>
          <li>
            Si borras tu cuenta, tus reseñas se conservan, desvinculadas de tu cuenta: aparecen como «Usuario eliminado». Puedes solicitar la retirada de una reseña tuya indicando el motivo: la revisa una persona del equipo y, si se retira, queda
            constancia de que existió.
          </li>
        </ul>
      </section>

      <section>
        <h2>5. Denuncias y moderación</h2>
        <ul>
          <li>
            Cualquier persona, tenga cuenta o no, puede notificar un anuncio, un perfil o una reseña que crea ilegal desde{" "}
            <Link href="/denunciar" className="font-semibold text-brand underline">
              Notificar contenido ilegal
            </Link>
            . Enviamos un acuse de recibo con una referencia y nuestro objetivo es decidir en un máximo de 72 horas.
          </li>
          <li>
            Las decisiones las toma una persona, no un sistema automático, y siempre se motivan: se comunican a quien notificó
            y, si se retira o restringe contenido, a quien lo publicó.
          </li>
          <li>Las reseñas denunciadas por contener datos personales se ocultan hasta que las revisamos.</li>
          <li>
            Hommie puede ocultar o retirar cualquier contenido (anuncio, reseña, respuesta o perfil) que incluya datos
            personales de terceros, en especial datos sensibles (salud, religión, origen, orientación sexual, ideología,
            antecedentes penales), o que incumpla estas condiciones. Lo hará con una decisión motivada y avisando a quien lo
            publicó. Quien vea un contenido así, o aparezca en él, puede notificarlo desde{" "}
            <Link href="/denunciar" className="font-semibold text-brand underline">
              Notificar contenido ilegal
            </Link>
            .
          </li>
          <li>
            Si no estás de acuerdo con una decisión (retirada de contenido, suspensión u otra), responde al email en el que te la
            comunicamos o escribe a {COMPANY.email} en los seis meses siguientes. La revisa una persona y te contestamos con
            el motivo. Puedes además acudir a los tribunales.
          </li>
          <li>
            Podemos suspender una cuenta por incumplir estas condiciones o la ley (por ejemplo fraude, anuncios falsos o
            discriminatorios, suplantación o acoso). Te decimos el motivo. Mientras dura no puedes publicar, escribir ni firmar
            nada nuevo y tus anuncios no se ven; los contratos ya firmados siguen valiendo entre las partes.
          </li>
          <li>
            Si publicas como profesional y vamos a cerrar tu cuenta definitivamente, te avisaremos con 30 días y el motivo,
            salvo que la ley nos obligue a hacerlo antes o haya incumplimientos graves o repetidos. Puedes reclamar por la misma
            vía.
          </li>
          <li>Si detectamos indicios de un delito que amenace la vida o la seguridad de alguien, avisaremos a las autoridades.</li>
        </ul>
      </section>

      <section>
        <h2>6. Tu contenido</h2>
        <p>
          Lo que publicas es tuyo. Hommie usa los anuncios, perfiles, reseñas, respuestas y mensajes solo para prestar el
          servicio: mostrarlos a quien corresponda, moderarlos, mantener la seguridad de la plataforma y cumplir la ley. No los
          usa para fines propios ni adquiere derechos amplios sobre ellos: solo el permiso gratuito y no exclusivo necesario para
          prestar el servicio mientras el contenido esté publicado o deba conservarse.
        </p>
      </section>

      <section id="precio">
        <h2>7. Precio</h2>
        <p>
          Quien busca casa no paga nada. Quien arrienda paga 49 € por cada contrato de habitación y 99 € por cada contrato de piso
          firmado en Hommie (IVA incluido), o 129 € al año por el Plan Casero para una vivienda, que no se renueva solo. La tarjeta
          se guarda antes de enviar el contrato y el cargo se hace el día de entrada. Si la otra parte no llega a entrar, avísalo en
          los 7 días siguientes: si lo confirma, no se cobra o se devuelve. Quien realquila su propia vivienda no paga, con una
          vivienda por cuenta. Donde el cobro aún no está activado, el servicio es gratis.
        </p>
        <p>
          <strong>Derecho de desistimiento.</strong> La tarifa por contrato paga su preparación y firma: antes de enviarlo nos
          pides que empecemos ya, y cuando queda firmado por todas las partes el servicio está prestado y pierdes el derecho a
          desistir. Antes de la firma puedes desistir sin coste con el botón «Desistir del contrato aquí». Del Plan Casero puedes
          desistir en 14 días con el mismo botón, en «Mi cuenta»: se devuelve el precio menos la parte ya prestada (el tiempo
          usado o, si es más, la tarifa de los contratos ya firmados con el plan), en 14 días como máximo y a la misma tarjeta.
          También puedes hacerlo escribiendo a {COMPANY.email}. [Pendiente de revisión legal]
        </p>
      </section>

      <section>
        <h2>8. Responsabilidad</h2>
        <ul>
          <li>
            Los anuncios, perfiles y reseñas los escriben las personas usuarias. Hommie no visita las viviendas ni garantiza que
            los anuncios sean ciertos, que las partes cumplan lo pactado ni que se devuelva la fianza.
          </li>
          <li>
            Las plantillas de contrato, los avisos y las guías son una ayuda general, no asesoramiento legal para tu caso. Que
            no salte un aviso no significa que algo sea legal. Revisa lo que firmas.
          </li>
          <li>
            Respondemos del buen funcionamiento de nuestro servicio conforme a la ley. Nada de estas condiciones limita tus
            derechos como persona consumidora ni la responsabilidad que la ley no permite excluir (dolo, negligencia grave o
            daños a las personas).
          </li>
          <li>El servicio puede interrumpirse por mantenimiento o fallos. Guarda copia de los contratos que firmes.</li>
        </ul>
      </section>

      <section>
        <h2>9. Cambios, ley aplicable y conflictos</h2>
        <p>
          Avisaremos con al menos 15 días de los cambios importantes de estas condiciones; si no estás de acuerdo, puedes borrar
          tu cuenta. Se rigen por la ley española. Si eres consumidor, puedes reclamar ante los juzgados de tu domicilio y en las
          oficinas de consumo. En los demás casos, los juzgados del domicilio de la persona usuaria o los que fije la ley.
        </p>
      </section>
    </LegalPage>
  );
}
