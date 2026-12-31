import type { Metadata } from "next";

import { LegalPage } from "@/components/legal/legal-page";
import { COMPANY } from "@/lib/legal/company";

export const metadata: Metadata = { title: "Aviso legal (borrador)", robots: { index: false } };

export default function LegalNoticePage() {
  return (
    <LegalPage title="Aviso legal" updated="31 de diciembre de 2026">
      <section>
        <h2>Quién presta el servicio</h2>
        <ul>
          <li>Titular: {COMPANY.name}</li>
          <li>NIF: {COMPANY.taxId}</li>
          <li>Domicilio: {COMPANY.address}</li>
          <li>Inscripción registral: {COMPANY.registry}</li>
          <li>Correo de contacto: {COMPANY.email}</li>
        </ul>
        <p>
          Este es también el punto de contacto para usuarios y autoridades (Reglamento de Servicios Digitales, arts. 11 y 12),
          en castellano.
        </p>
      </section>
    </LegalPage>
  );
}
