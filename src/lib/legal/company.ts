/**
 * Datos de la sociedad que presta Hommie (LSSI art. 10, RGPD art. 13). Sergio todavía no los ha
 * dado: rellenar SOLO este fichero. Salen en el aviso legal, las condiciones, la privacidad y el
 * pie de los emails.
 */
export const COMPANY = {
  name: "[POR COMPLETAR: razón social]",
  taxId: "[POR COMPLETAR: NIF]",
  address: "[POR COMPLETAR: domicilio]",
  registry: "[POR COMPLETAR: datos del Registro Mercantil]",
  email: "[POR COMPLETAR: correo de contacto]",
};

/** Línea de identificación para el pie de los emails. */
export const COMPANY_LINE = `Hommie es un servicio de ${COMPANY.name}, NIF ${COMPANY.taxId}, ${COMPANY.address}. Contacto: ${COMPANY.email}.`;
