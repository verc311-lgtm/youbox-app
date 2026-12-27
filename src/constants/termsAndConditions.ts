export interface TermsClause {
  num: string;
  title: string;
  text: string;
  category?: 'general' | 'tarifas' | 'cobertura' | 'aduanas' | 'prohibidos' | 'aceptacion';
}

/**
 * Las 7 cláusulas oficiales utilizadas en la Constancia de Prealerta (PDF legal).
 */
export const PREALERT_CLAUSES: TermsClause[] = [
  {
    num: '1',
    title: 'DATOS DE LA PREALERTA',
    category: 'general',
    text: 'Declaro que la información proporcionada para identificar el paquete es correcta, completa y corresponde a la mercancía enviada. Autorizo a YOUBOXGT a registrar estos datos para gestionar el servicio.',
  },
  {
    num: '2',
    title: 'COBERTURA SELECCIONADA',
    category: 'cobertura',
    text: 'La cobertura total es opcional y tiene un costo del 5% del valor declarado. Si no la contrato, cualquier compensación por pérdida, cuando corresponda, tendrá un máximo de USD 50, siempre que el paquete haya sido prealertado y de acuerdo con los términos vigentes del servicio.',
  },
  {
    num: '3',
    title: 'RESPONSABILIDAD EN ENVÍOS SIN COBERTURA TOTAL',
    category: 'cobertura',
    text: 'Reconozco que el transporte y los trámites aduaneros pueden estar sujetos a pérdida, retención, decomiso o incidentes. Al elegir una modalidad sin cobertura total, acepto los límites de responsabilidad establecidos.',
  },
  {
    num: '4',
    title: 'TRÁNSITO POR ADUANAS Y REVISIONES',
    category: 'aduanas',
    text: 'El cliente reconoce que, durante su traslado, el paquete puede pasar por una o varias aduanas, puestos fronterizos o centros de inspección en el país de origen, tránsito o destino. Las autoridades podrán abrir, revisar, retener, reclasificar o solicitar documentación adicional. YOUBOXGT no controla estos procedimientos ni sus tiempos y no responderá por atrasos, inspecciones, retenciones o decomisos.\n\nLa retención o el decomiso no se considerará pérdida y no estará cubierto por el seguro.',
  },
  {
    num: '5',
    title: 'CONDICIÓN FÍSICA DE LA MERCANCÍA',
    category: 'aduanas',
    text: 'YOUBOXGT no será responsable por defectos de fábrica, golpes, roturas, rayones, derrames, faltantes del proveedor, embalaje inadecuado ni daños derivados de revisiones o manipulaciones aduaneras.',
  },
  {
    num: '6',
    title: 'MERCANCÍA NO ADMITIDA',
    category: 'prohibidos',
    text: 'Declaro conocer que no se aceptan armas, municiones, explosivos, sustancias ilícitas, productos inflamables, corrosivos o químicos peligrosos, cigarrillos, vapeadores, bebidas alcohólicas, medicamentos controlados, dinero en efectivo, animales, perecederos que requieran refrigeración ni artículos prohibidos por la ley.\n\nRESPONSABILIDAD POR ARTÍCULOS PROHIBIDOS O RESTRINGIDOS:\nSi el paquete contiene mercancía prohibida o restringida y, por esta causa, es retenido, decomisado, confiscado, destruido o devuelto por la aduana o cualquier autoridad competente, YOUBOXGT no asumirá responsabilidad por el paquete, el valor de la mercancía ni los gastos ocasionados. No procederá ningún reembolso o compensación.\n\nEl cliente asume las consecuencias derivadas del envío de mercancía prohibida o restringida.',
  },
  {
    num: '7',
    title: 'CONFIRMACIÓN DEL CLIENTE',
    category: 'aceptacion',
    text: 'Con mi firma confirmo que leí, comprendí y acepto estas condiciones, y que la información consignada es verdadera.\n\nACEPTO LAS CONDICIONES OPERATIVAS Y DE COBERTURA DE YOUBOXGT.',
  },
];

/**
 * Términos y Condiciones completos del sistema YOUBOX GT (página /terminos y registro).
 */
export const SYSTEM_TERMS_SECTIONS: TermsClause[] = [
  {
    num: '1',
    title: 'USO DEL CASILLERO Y DATOS DE LA PREALERTA',
    category: 'general',
    text: 'El registro y mantenimiento de tu casillero YOUBOX GT (código YBG) es gratuito y de uso personal. El cliente es responsable de colocar correctamente su nombre y código de casillero en cada compra internacional y de realizar la prealerta correspondiente con el número de tracking y factura real antes de la llegada del paquete a bodega.\n\nDeclaro que la información proporcionada para identificar el paquete es correcta, completa y corresponde a la mercancía enviada. Autorizo a YOUBOXGT a registrar estos datos para gestionar el servicio.',
  },
  {
    num: '2',
    title: 'TARIFAS TODO INCLUIDO Y ENVÍOS EN GUATEMALA',
    category: 'tarifas',
    text: 'Tarifas Todo Incluido vigentes a partir del 1 de enero de 2027:\n• Laredo (Vía Terrestre USA): Q70.00 por libra.\n• Carolina del Norte (Greensboro, NC): Q59.00 por libra.\n• México (Tapachula, Chiapas): Q35.00 por libra (y tarifa fija única de Q35.00 por bolsa para pedidos de Shein México).\n\nCondiciones de entrega local en Guatemala:\n• Retiro sin costo adicional (Q0.00) en nuestra Sede Central en Quetzaltenango (13 Avenida 4-60 Zona 3, Local 106, Plaza Monterrey).\n• Envío departamental a los 22 departamentos de Guatemala por Q35.00.\n• Laredo terrestre: incluye envío por Cargo Expreso a partir de 5 lb.',
  },
  {
    num: '3',
    title: 'COBERTURA SELECCIONADA Y SEGURO OPCIONAL',
    category: 'cobertura',
    text: 'La cobertura total es opcional y tiene un costo del 5% del valor declarado. Si no la contrato, cualquier compensación por pérdida, cuando corresponda, tendrá un máximo de USD 50, siempre que el paquete haya sido prealertado y de acuerdo con los términos vigentes del servicio.\n\nPara activar la cobertura total (5%), el cliente debe seleccionar el seguro al registrar su prealerta y enviar su comprobante de pago correspondiente por WhatsApp.',
  },
  {
    num: '4',
    title: 'RESPONSABILIDAD EN ENVÍOS SIN COBERTURA TOTAL',
    category: 'cobertura',
    text: 'Reconozco que el transporte y los trámites aduaneros pueden estar sujetos a pérdida, retención, decomiso o incidentes. Al elegir una modalidad sin cobertura total, acepto los límites de responsabilidad establecidos.',
  },
  {
    num: '5',
    title: 'TRÁNSITO POR ADUANAS Y REVISIONES',
    category: 'aduanas',
    text: 'El cliente reconoce que, durante su traslado, el paquete puede pasar por una o varias aduanas, puestos fronterizos o centros de inspección en el país de origen, tránsito o destino. Las autoridades podrán abrir, revisar, retener, reclasificar o solicitar documentación adicional. YOUBOXGT no controla estos procedimientos ni sus tiempos y no responderá por atrasos, inspecciones, retenciones o decomisos.\n\nLa retención o el decomiso no se considerará pérdida y no estará cubierto por el seguro.',
  },
  {
    num: '6',
    title: 'CONDICIÓN FÍSICA DE LA MERCANCÍA',
    category: 'aduanas',
    text: 'YOUBOXGT no será responsable por defectos de fábrica, golpes, roturas, rayones, derrames, faltantes del proveedor, embalaje inadecuado ni daños derivados de revisiones o manipulaciones aduaneras.',
  },
  {
    num: '7',
    title: 'MERCANCÍA NO ADMITIDA',
    category: 'prohibidos',
    text: 'Declaro conocer que no se aceptan armas, municiones, explosivos, sustancias ilícitas, productos inflamables, corrosivos o químicos peligrosos, cigarrillos, vapeadores, bebidas alcohólicas, medicamentos controlados, dinero en efectivo, animales, perecederos que requieran refrigeración ni artículos prohibidos por la ley.\n\nRESPONSABILIDAD POR ARTÍCULOS PROHIBIDOS O RESTRINGIDOS:\nSi el paquete contiene mercancía prohibida o restringida y, por esta causa, es retenido, decomisado, confiscado, destruido o devuelto por la aduana o cualquier autoridad competente, YOUBOXGT no asumirá responsabilidad por el paquete, el valor de la mercancía ni los gastos ocasionados. No procederá ningún reembolso o compensación.\n\nEl cliente asume las consecuencias derivadas del envío de mercancía prohibida o restringida.',
  },
  {
    num: '8',
    title: 'CONFIRMACIÓN Y ACEPTACIÓN DEL CLIENTE',
    category: 'aceptacion',
    text: 'Al crear una cuenta, utilizar cualquiera de nuestras direcciones de casillero o firmar una Constancia de Prealerta, el cliente confirma que leyó, comprendió y acepta estas condiciones operativas, tarifarias y de cobertura de YOUBOXGT, y que toda la información consignada es verdadera.',
  },
];
