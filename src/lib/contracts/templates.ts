import type { PartyDetails } from "@/lib/contracts/parties";
import {
  CONTRACT_KIND_LABELS,
  SEASONAL_CAUSE_LABELS,
  TEMPLATE_REVIEWED_ON,
  TEMPLATE_VERSION,
  isRoomKind,
  isSeasonalKind,
  type ContractKind,
  type ContractTerms,
} from "@/lib/contracts/schema";

/**
 * Plantillas de contrato (RDL 29/2026): arrendamiento de vivienda habitual o
 * temporal sujeto a la LAU, para piso entero o habitación. BORRADOR PENDIENTE DE
 * REVISIÓN DEL ABOGADO: no se abre al público hasta que lo revise. Si cambias el
 * texto, cambia TEMPLATE_VERSION y la fecha de TEMPLATE_REVIEWED_ON.
 *
 * El resultado es texto plano determinista: es lo que se guarda al enviar
 * (contracts.document_text), se sella con su hash y se firma tal cual. Lleva el
 * DNI/NIE, el domicilio y el email de las partes, así que la huella del texto
 * los cubre. En un temporal, el Anexo I dice la causa y que se acredita con un
 * justificante entregado al arrendador: Hommie no guarda ningún documento.
 * Sin notas internas para el abogado.
 */

export type ContractSection = { heading: string; paragraphs: string[] };
export type ContractDocument = { title: string; sections: ContractSection[] };

export type ContractMeta = {
  city: string | null;
  contractId: string;
  landlordId: string;
  tenantId: string;
  /** Datos de cada parte (null mientras no los haya escrito). */
  landlord: PartyDetails | null;
  tenant: PartyDetails | null;
  /** Piso entero: los demás inquilinos (nombre y datos; null mientras no los hayan escrito). */
  coTenants?: { userId: string; fullName: string | null; details: PartyDetails | null }[];
};

/** Frase del Anexo I de un temporal (la base de datos comprueba que esté en el texto al enviarlo). */
export const CAUSE_PROOF_PHRASE = "acreditada con justificante entregado al arrendador";

/** «Causa: estudios en Lugo; acreditada con justificante entregado al arrendador.» */
export function causeAnnexLine(t: Pick<ContractTerms, "seasonal_cause" | "seasonal_reason">, city: string | null): string {
  const cause = t.seasonal_cause
    ? t.seasonal_cause === "other"
      ? `otra (${t.seasonal_reason || PENDING("el detalle de la causa")})`
      : SEASONAL_CAUSE_LABELS[t.seasonal_cause].toLowerCase()
    : PENDING("la causa");
  return `Causa: ${cause} en ${city ?? PENDING("la ciudad")}; ${CAUSE_PROOF_PHRASE}.`;
}

const euros = (n: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
export const longDate = (iso: string) =>
  new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T12:00:00Z`),
  );

export const DRAFT_NOTICE =
  "BORRADOR DE PLANTILLA PENDIENTE DE REVISIÓN DEL ABOGADO. Hommie facilita este modelo, pero no presta asesoramiento jurídico ni es parte del contrato. Revisadlo antes de firmar.";

/** Hueco que se ve en la vista previa mientras falta un dato (con él no se puede enviar). */
export const PENDING = (what: string) => `[falta ${what}]`;

const ORDINALS = ["Primera", "Segunda", "Tercera", "Cuarta", "Quinta", "Sexta", "Séptima", "Octava", "Novena", "Décima", "Undécima", "Duodécima", "Decimotercera", "Decimocuarta"];

function partyLine(role: string, name: string, p: PartyDetails | null, userId: string) {
  return (
    `${role}, ${name}, con ${p?.id_type === "passport" ? "pasaporte número" : "DNI/NIE"} ${p?.id_number ?? PENDING("el DNI/NIE o pasaporte")}, ` +
    `con domicilio a efectos de notificaciones en ${p?.address ?? PENDING("el domicilio")} ` +
    `y correo electrónico ${p?.email ?? PENDING("el email")}. Usuario de Hommie con identificador ${userId}.`
  );
}

/** Arrendador sociedad: razón social, NIF y quién firma por ella (con sus datos). */
function companyLine(t: ContractTerms, p: PartyDetails | null, userId: string) {
  const representative = t.company_representative || PENDING("quién firma por la sociedad");
  return (
    `como PARTE ARRENDADORA, ${t.landlord_name}, con NIF ${t.company_tax_id.toUpperCase() || PENDING("el NIF de la sociedad")}, representada por ` +
    partyLine("", representative, p, userId).replace(/^, /, "")
  );
}

function energyParagraph(t: ContractTerms): string {
  const label = (v: string) => (v === "exempt" ? "exenta" : v);
  if (t.energy_consumption === "exempt" || t.energy_emissions === "exempt") {
    return "La parte arrendadora declara que la vivienda está exenta de certificado de eficiencia energética conforme al Real Decreto 390/2021.";
  }
  return (
    `Calificación de consumo de energía: ${t.energy_consumption ? label(t.energy_consumption) : PENDING("la calificación de consumo")}. ` +
    `Calificación de emisiones: ${t.energy_emissions ? label(t.energy_emissions) : PENDING("la calificación de emisiones")}. ` +
    "La parte arrendadora entrega a la parte arrendataria copia del certificado de eficiencia energética y de sus recomendaciones de uso, que se unen a este contrato como anexo."
  );
}

export function renderContract(kind: ContractKind, t: ContractTerms, meta: ContractMeta): ContractDocument {
  const place = meta.city ?? "la localidad de la vivienda";
  const isRoom = isRoomKind(kind);
  const seasonal = isSeasonalKind(kind);
  const regime = seasonal ? "temporal" : "habitual";
  const object = isRoom
    ? `una habitación${t.room_description ? ` (${t.room_description})` : ""} de la vivienda situada en ${t.address}, con derecho al uso compartido de las zonas comunes (cocina, salón, baño y demás espacios comunes)`
    : `la vivienda situada en ${t.address}`;

  const minimumYears = t.landlord_is_company ? "siete" : "cinco";

  const clauses: ContractSection[] = [];
  clauses.push({
    heading: "Objeto",
    paragraphs: [
      `La parte arrendadora alquila a la parte arrendataria ${object}, ${t.furnished ? "amueblada y equipada" : "sin amueblar"}, para su uso como vivienda ${regime} de la parte arrendataria.`,
    ],
  });
  if (seasonal) {
    clauses.push({
      heading: "Causa del arrendamiento temporal",
      paragraphs: [
        "Este arrendamiento es de vivienda temporal y se celebra por la causa que figura en el Anexo I. La parte arrendataria ha entregado a la parte arrendadora un justificante que la acredita; ese justificante no forma parte de este contrato.",
      ],
    });
  }
  clauses.push({
    heading: "Duración",
    paragraphs: seasonal
      ? [
          `El contrato empieza el ${longDate(t.start_date)} y termina el ${t.end_date ? longDate(t.end_date) : PENDING("la fecha de fin")}, sin prórroga automática.`,
          "La parte arrendataria podrá desistir del contrato una vez transcurrido al menos un mes desde su formalización, avisando con una antelación mínima de diez días, sin que ello genere indemnización a favor de la parte arrendadora (artículo 11 de la Ley de Arrendamientos Urbanos).",
          "Al terminar, la parte arrendataria dejará la vivienda libre y en el mismo estado en que la recibió, salvo el desgaste por el uso ordinario.",
        ]
      : [
          t.end_date
            ? `El contrato empieza el ${longDate(t.start_date)} y se pacta hasta el ${longDate(t.end_date)}.`
            : `El contrato empieza el ${longDate(t.start_date)} y tiene una duración de un año.`,
          `Si la duración pactada es inferior a ${minimumYears} años, llegado el vencimiento el contrato se prorrogará obligatoriamente por plazos anuales hasta que el arrendamiento alcance una duración mínima de ${minimumYears} años, salvo que la parte arrendataria manifieste con al menos treinta días de antelación su voluntad de no renovarlo, en los términos del artículo 9 de la Ley de Arrendamientos Urbanos${t.landlord_is_company ? " (la parte arrendadora es una persona jurídica)" : ""}.`,
          "La parte arrendataria podrá desistir del contrato una vez transcurridos al menos seis meses, avisando con una antelación mínima de treinta días (artículo 11 de la Ley de Arrendamientos Urbanos).",
        ],
  });
  clauses.push({
    heading: "Renta",
    paragraphs: [
      `La renta es de ${euros(t.monthly_rent)} al mes, que se pagará por meses anticipados dentro de los ${t.payment_day} primeros días de cada mes, por transferencia bancaria a la cuenta que indique la parte arrendadora.`,
      seasonal
        ? "La renta no se actualizará durante la vigencia del contrato, salvo acuerdo por escrito entre las partes."
        : "La renta solo podrá actualizarse en los términos y con los límites que establezcan la Ley de Arrendamientos Urbanos y la normativa vigente en cada momento.",
      ...(t.previous_rent !== null || t.reference_index
        ? [
            "La vivienda se encuentra en una zona de mercado residencial tensionado, y la parte arrendadora informa de lo siguiente.",
            t.previous_rent === 0
              ? "La vivienda no ha estado alquilada como vivienda en los últimos cinco años."
              : `Última renta de un contrato de arrendamiento de vivienda vigente en los últimos cinco años: ${t.previous_rent !== null ? `${euros(t.previous_rent)} al mes` : PENDING("la última renta")}.`,
            `Índice de referencia de precios de alquiler aplicable a la vivienda: ${t.reference_index || PENDING("el índice de referencia")}.`,
          ]
        : []),
    ],
  });
  clauses.push({
    heading: "Gastos y suministros",
    paragraphs: [
      t.bills_included
        ? `La renta incluye los gastos de suministros (agua, luz, gas e internet)${t.bills_note ? `: ${t.bills_note}` : ""}.`
        : `Los gastos de suministros no están incluidos en la renta y corren a cargo de la parte arrendataria${t.bills_note ? ` en la siguiente forma: ${t.bills_note}` : " según su consumo"}.`,
      "Los gastos de gestión inmobiliaria y de formalización del contrato, si los hubiera, son a cargo de la parte arrendadora.",
    ],
  });
  clauses.push({
    heading: "Fianza",
    paragraphs: [
      `A la firma, la parte arrendataria entrega ${euros(t.monthly_rent)} en concepto de fianza, equivalente a una mensualidad de renta (artículo 36 de la Ley de Arrendamientos Urbanos).${isRoom ? " La parte arrendadora hará el depósito de la fianza que exija la normativa de su comunidad autónoma ante el organismo competente (en Galicia, el Instituto Galego da Vivenda e Solo)." : " La parte arrendadora depositará la fianza en el organismo que corresponda de su comunidad autónoma, conforme a su normativa."} Se devolverá al terminar el contrato, en el plazo de un mes desde la entrega de llaves, descontando, en su caso, los daños causados o las cantidades pendientes de pago, debidamente justificados.`,
    ],
  });
  if (t.additional_guarantee > 0) {
    clauses.push({
      heading: "Garantía adicional",
      paragraphs: [
        `Además de la fianza, la parte arrendataria entrega a la firma ${euros(t.additional_guarantee)} como garantía adicional del cumplimiento de sus obligaciones. Esta garantía adicional no es fianza. Se devolverá en el mismo plazo que la fianza, un mes desde la entrega de llaves, y con la misma liquidación: descontando, en su caso, los daños causados o las cantidades pendientes de pago, debidamente justificados.`,
      ],
    });
  }
  clauses.push({
    heading: "Conservación y uso",
    paragraphs: [
      ...(seasonal
        ? [
            "La parte arrendataria cuidará la vivienda con diligencia. Corresponden a la parte arrendadora la conservación de la vivienda en condiciones de habitabilidad y las pequeñas reparaciones que exija el desgaste por el uso ordinario (artículo 21 bis de la Ley de Arrendamientos Urbanos).",
            "La parte arrendataria avisará de cualquier avería cuanto antes. La parte arrendadora responderá en un máximo de cinco días hábiles; si no lo hace, la parte arrendataria podrá hacer las reparaciones necesarias y reclamar su importe o, previa justificación, descontarlo de la renta del mes siguiente.",
          ]
        : [
            "La parte arrendataria cuidará la vivienda con diligencia y se hará cargo de las pequeñas reparaciones que exija el desgaste por el uso ordinario. Las reparaciones necesarias para conservar la vivienda en condiciones de habitabilidad corresponden a la parte arrendadora.",
          ]),
      "La parte arrendataria no podrá realizar obras sin el consentimiento por escrito de la parte arrendadora, ni subarrendar o ceder el contrato sin su consentimiento por escrito.",
      "La parte arrendadora solo podrá acceder a la vivienda o a la habitación con el consentimiento de la parte arrendataria, salvo urgencia justificada.",
    ],
  });
  if (t.house_rules) clauses.push({ heading: "Normas de convivencia", paragraphs: [t.house_rules] });
  clauses.push({
    heading: "Inventario y estado",
    paragraphs: [
      "Las partes podrán documentar el estado de la vivienda y el mobiliario con fotografías fechadas al inicio del contrato. A falta de inventario, se presume que la parte arrendataria recibe la vivienda en buen estado.",
    ],
  });
  clauses.push({
    heading: "Notificaciones",
    paragraphs: [
      "Las comunicaciones entre las partes se harán en los domicilios y correos electrónicos que figuran en este contrato. Cada parte avisará a la otra si cambian.",
      "Para las comunicaciones importantes, como no renovar el contrato, desistir de él o reclamar una cantidad, se recomienda el burofax con acuse de recibo y certificación de contenido, para que quede constancia de lo que se envía y de cuándo se recibe.",
    ],
  });
  clauses.push({
    heading: "Régimen jurídico",
    paragraphs: [
      `Es un arrendamiento de vivienda ${regime} (Ley 29/1994, de 24 de noviembre, de Arrendamientos Urbanos, en adelante LAU).`,
      "Este contrato se rige por la LAU, por lo pactado por las partes dentro de sus límites y, supletoriamente, por el Código Civil.",
    ],
  });

  const coTenants = meta.coTenants ?? [];
  if (coTenants.length) {
    clauses.push({
      heading: "Varios arrendatarios",
      paragraphs: [
        "La parte arrendataria la forman todas las personas identificadas como tales, que responden solidariamente de las obligaciones del contrato.",
        `Designan a ${t.tenant_name} para recibir las comunicaciones, confirmar el inventario, declarar la entrega de llaves y recibir la fianza en nombre de todas, sin perjuicio de los acuerdos entre ellas.`,
      ],
    });
  }

  const sections: ContractSection[] = [
    { heading: "Aviso", paragraphs: [DRAFT_NOTICE] },
    {
      heading: "Reunidos",
      paragraphs: [
        `En ${place}, en la fecha de la última firma electrónica que figura al final de este documento.`,
        `De una parte, ${t.landlord_is_company ? companyLine(t, meta.landlord, meta.landlordId) : partyLine("como PARTE ARRENDADORA", t.landlord_name, meta.landlord, meta.landlordId)}`,
        `De otra parte, ${partyLine("como PARTE ARRENDATARIA", t.tenant_name, meta.tenant, meta.tenantId)}`,
        ...coTenants.map((k) => `Y ${partyLine("también como PARTE ARRENDATARIA", k.fullName ?? PENDING("el nombre del otro inquilino"), k.details, k.userId)}`),
        "Ambas partes se reconocen capacidad legal suficiente para celebrar este contrato y declaran que los datos que constan en él son ciertos.",
      ],
    },
    ...clauses.map((c, i) => ({ heading: `${ORDINALS[i]}. ${c.heading}`, paragraphs: c.paragraphs })),
    ...(t.extra_clauses ? [{ heading: "Cláusulas adicionales pactadas por las partes", paragraphs: [t.extra_clauses] }] : []),
    {
      heading: "Firma electrónica",
      paragraphs: [
        "Las partes firman este contrato electrónicamente en Hommie escribiendo su nombre completo. Hommie deja constancia de la fecha y hora de cada firma y de la huella digital (SHA-256) del texto firmado, de modo que cualquier cambio posterior del texto se puede detectar. Cada parte puede descargar una copia.",
        `Tipo de contrato: ${CONTRACT_KIND_LABELS[kind]}. Plantilla ${TEMPLATE_VERSION}, revisada el ${longDate(TEMPLATE_REVIEWED_ON[kind])}. Referencia ${meta.contractId}.`,
      ],
    },
    ...(seasonal
      ? [
          {
            heading: "Anexo I. Causa del arrendamiento temporal",
            paragraphs: [
              causeAnnexLine(t, meta.city),
              // Dato de salud (RGPD art. 9.2.a): consentimiento expreso que queda firmado.
              ...(t.seasonal_cause === "medical"
                ? [
                    "La parte arrendataria consiente expresamente que conste en este contrato, y que Hommie trate para prepararlo, firmarlo y conservarlo, que la causa del arrendamiento es un tratamiento médico. No se indica ningún diagnóstico ni se entrega a Hommie ningún documento médico.",
                  ]
                : []),
            ],
          },
        ]
      : []),
    { heading: `Anexo ${seasonal ? "II" : "I"}. Certificado de eficiencia energética`, paragraphs: [energyParagraph(t)] },
  ];

  const title = `CONTRATO DE ARRENDAMIENTO DE ${isRoom ? "HABITACIÓN COMO " : ""}VIVIENDA ${seasonal ? "TEMPORAL" : "HABITUAL"}`;
  return { title, sections };
}

/** ¿Falta algún dato en el texto (huecos «[falta …]»)? Con huecos no se envía. */
export function hasPendingGaps(text: string): boolean {
  return /\[falta [^\]]+\]/.test(text);
}

/** Texto plano canónico (lo que se guarda, se sella y se firma). */
export function contractToText(doc: ContractDocument): string {
  return [doc.title, ...doc.sections.map((s) => [s.heading.toUpperCase(), ...s.paragraphs].join("\n\n"))].join("\n\n\n");
}

/** Para mostrar un texto guardado: bloques separados por línea en blanco. */
export function textToBlocks(text: string) {
  return text.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
}
