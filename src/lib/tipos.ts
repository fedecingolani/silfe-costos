export type TipoProducto = "TERMINADO" | "SUBGRUPO";
export type TipoComponente = "MATERIA_PRIMA" | "SUBGRUPO";
export type ModoCosteo = "TIEMPO" | "FIJO";
export type Magnitud = "MASA" | "LONGITUD" | "SUPERFICIE" | "VOLUMEN" | "UNIDAD";

export type UnidadMedida = {
  id: string;
  codigo: string;
  nombre: string;
  magnitud: Magnitud;
};

export type Proveedor = {
  id: string;
  nombre: string;
  /** 11 dígitos, sin guiones (lo normaliza la base). Único entre proveedores. */
  cuit: string | null;
  contacto: string | null;
  email: string | null;
  telefono: string | null;
  notas: string | null;
  activo: boolean;
  condicion_iva: CondicionIva | null;
  domicilio: string | null;
  /** 22 dígitos, sin espacios. */
  cbu: string | null;
  alias: string | null;
};

/** Artículo del catálogo de un proveedor, tal como lo factura. */
export type ProveedorArticulo = {
  id: string;
  proveedor_id: string;
  codigo: string | null;
  descripcion: string;
  unidad: string | null;
  /** Unidades de compra de la materia prima que equivale una unidad del proveedor. */
  factor_conversion: number;
  materia_prima_id: string | null;
  activo: boolean;
};

export const TIPOS_COMPROBANTE_COMPRA = ["factura", "nota_credito", "nota_debito"] as const;

export type TipoComprobanteCompra = (typeof TIPOS_COMPROBANTE_COMPRA)[number];

/** A y M discriminan IVA; B y C no (el precio lo incluye). */
export const LETRAS_COMPRA = ["A", "B", "C", "M"] as const;

export type LetraCompra = (typeof LETRAS_COMPRA)[number];

export const ESTADOS_COMPROBANTE_COMPRA = ["borrador", "confirmado", "anulado"] as const;

export type EstadoComprobanteCompra = (typeof ESTADOS_COMPROBANTE_COMPRA)[number];

export const TIPOS_PERCEPCION_COMPRA = ["iva", "iibb", "otro"] as const;

export type TipoPercepcionCompra = (typeof TIPOS_PERCEPCION_COMPRA)[number];

/** Factura, nota de crédito o de débito de un proveedor. Los totales los calcula la base. */
export type ComprobanteCompra = {
  id: string;
  proveedor_id: string;
  tipo: TipoComprobanteCompra;
  letra: LetraCompra;
  punto_venta: number;
  numero: number;
  fecha: string;
  fecha_vencimiento: string | null;
  observaciones: string | null;
  neto_gravado: number;
  no_gravado: number;
  exento: number;
  iva: number;
  percepcion_iva: number;
  percepcion_iibb: number;
  otros_impuestos: number;
  total: number;
  estado: EstadoComprobanteCompra;
  confirmado_en: string | null;
  anulado_en: string | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
  /** Nota de crédito o débito: factura que corrige (confirmada, mismo proveedor y letra). Vacía: suelta. */
  comprobante_asociado_id: string | null;
  /** CAE (o CAI) del comprobante del proveedor, si se conoce. */
  cae: string | null;
  cae_vencimiento: string | null;
  origen: OrigenComprobanteCompra;
};

/** manual: cargado en la pantalla; api: enviado por una integración (Factura Digital). */
export type OrigenComprobanteCompra = "manual" | "api";

/** Renglón de un comprobante de compra: un artículo del proveedor o un renglón libre. */
export type ComprobanteCompraItem = {
  id: string;
  comprobante_compra_id: string;
  orden: number;
  proveedor_articulo_id: string | null;
  /** Copiada del artículo por la base; vacía en un renglón libre. */
  materia_prima_id: string | null;
  codigo_proveedor: string | null;
  descripcion: string;
  unidad: string | null;
  cantidad: number;
  precio_unitario: number;
  descuento_pct: number;
  /** Vacía: no gravado (y siempre en B y C). */
  alicuota_iva: AlicuotaIva | null;
  exento: boolean;
  importe: number;
  iva: number;
  /** Renglón de remito de compra que factura (sólo en facturas); vacío sin remito. */
  remito_compra_item_id: string | null;
};

export type ComprobanteCompraPercepcion = {
  id: string;
  comprobante_compra_id: string;
  tipo: TipoPercepcionCompra;
  /** Provincia; obligatoria en iibb. */
  jurisdiccion: string | null;
  descripcion: string | null;
  importe: number;
};

/**
 * Un renglón con materia prima de un comprobante de compra, con el precio
 * de la factura y el vigente del proveedor (precios_comprobante_compra).
 */
export type PrecioComprobanteCompra = {
  comprobante_compra_item_id: string;
  orden: number;
  descripcion: string;
  materia_prima_id: string;
  materia_prima_codigo: string;
  materia_prima_nombre: string;
  unidad_compra: string;
  /** Por unidad de compra; sin IVA en A y M, con el IVA no computable en B y C. */
  precio_factura: number;
  /** Último precio del proveedor a la fecha del comprobante; null si no tiene. */
  precio_vigente: number | null;
  incluye_iva: boolean | null;
  cambio: boolean;
};

export const ESTADOS_REMITO_COMPRA = ["borrador", "recibido", "anulado"] as const;

export type EstadoRemitoCompra = (typeof ESTADOS_REMITO_COMPRA)[number];

/** Estado de facturación de un remito de compra (v_remito_compra_estado). */
export const ESTADOS_FACTURACION_REMITO_COMPRA = ["pendiente", "parcial", "facturado"] as const;

export type EstadoFacturacionRemitoCompra = (typeof ESTADOS_FACTURACION_REMITO_COMPRA)[number];

/** Remito de un proveedor: la mercadería recibida, con su número de remito. No mueve stock. */
export type RemitoCompra = {
  id: string;
  proveedor_id: string;
  punto_venta: number;
  numero: number;
  /** yyyy-mm-dd */
  fecha: string;
  observaciones: string | null;
  estado: EstadoRemitoCompra;
  recibido_en: string | null;
  anulado_en: string | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
};

/** Renglón de un remito de compra: siempre un artículo del proveedor. */
export type RemitoCompraItem = {
  id: string;
  remito_compra_id: string;
  orden: number;
  proveedor_articulo_id: string;
  /** Copiada del artículo por la base. */
  materia_prima_id: string | null;
  codigo_proveedor: string | null;
  descripcion: string;
  unidad: string | null;
  /** 4 decimales, en la unidad del proveedor. */
  cantidad: number;
};

/** Fila de v_remito_compra_item_pendiente: lo facturado y lo pendiente de cada renglón de remito de compra. */
export type RemitoCompraItemPendiente = {
  remito_compra_item_id: string;
  remito_compra_id: string;
  proveedor_id: string;
  punto_venta: number;
  numero: number;
  /** yyyy-mm-dd, del remito. */
  fecha: string;
  estado_remito: EstadoRemitoCompra;
  orden: number;
  proveedor_articulo_id: string;
  materia_prima_id: string | null;
  codigo_proveedor: string | null;
  descripcion: string;
  unidad: string | null;
  cantidad: number;
  /** Suma de los renglones de comprobantes no anulados que lo apuntan, borradores incluidos. */
  facturada: number;
  /** cantidad − facturada */
  pendiente: number;
};

/** Fila de v_remito_compra_estado. */
export type RemitoCompraEstado = {
  remito_compra_id: string;
  proveedor_id: string;
  punto_venta: number;
  numero: number;
  fecha: string;
  estado: EstadoRemitoCompra;
  estado_facturacion: EstadoFacturacionRemitoCompra;
  cantidad: number;
  facturada: number;
  pendiente: number;
};

export const ESTADOS_ORDEN_PAGO = ["borrador", "confirmado", "anulado"] as const;

export type EstadoOrdenPago = (typeof ESTADOS_ORDEN_PAGO)[number];

/** Sin retenciones. Efectivo y transferencia van sin banco ni caja. */
export const TIPOS_MEDIO_PAGO_COMPRA = ["efectivo", "transferencia", "cheque_tercero", "cheque_propio"] as const;

export type TipoMedioPagoCompra = (typeof TIPOS_MEDIO_PAGO_COMPRA)[number];

export const NOMBRES_MEDIO_PAGO_COMPRA: Record<TipoMedioPagoCompra, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  cheque_tercero: "Cheque de terceros",
  cheque_propio: "Cheque propio",
};

/** Fila de orden_pago. Una confirmada no se modifica: se anula. */
export type OrdenPago = {
  id: string;
  /** Vacío en borrador. */
  numero: number | null;
  /** OP-00000001; vacío en borrador. */
  numero_texto: string | null;
  /** yyyy-mm-dd */
  fecha: string;
  proveedor_id: string;
  /** Suma de los medios de pago. */
  total: number;
  estado: EstadoOrdenPago;
  motivo_anulacion: string | null;
  observaciones: string | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
  confirmado_en: string | null;
  anulado_en: string | null;
};

/** Fila de orden_pago_medio. */
export type OrdenPagoMedio = {
  id: string;
  orden_pago_id: string;
  orden: number;
  tipo: TipoMedioPagoCompra;
  importe: number;
  /** Efectivo: la caja; transferencia y cheque propio: la cuenta bancaria. Null en cheques de terceros y órdenes históricas. */
  cuenta_id: string | null;
  /** Transferencia: referencia de la operación. */
  referencia: string | null;
  /** Cheque de terceros de la cartera. */
  cheque_id: string | null;
  /** Cheque propio: banco (desde Finanzas, el de la cuenta), número y fecha de pago. */
  banco: string | null;
  numero: string | null;
  fecha_pago: string | null;
};

/** Fila de imputacion_compra: sale de una orden de pago o de una nota de crédito de compra. */
export type ImputacionCompra = {
  id: string;
  orden_pago_id: string | null;
  nota_credito_id: string | null;
  /** Débito (factura o nota de débito de compra confirmada). */
  comprobante_compra_id: string;
  importe: number;
  fecha: string;
  automatica: boolean;
  creado_por: string | null;
  creado_en: string;
};

/** Fila de v_comprobante_compra_saldo: facturas y notas de débito de compra confirmadas. */
export type ComprobanteCompraSaldo = {
  comprobante_compra_id: string;
  proveedor_id: string;
  tipo: Exclude<TipoComprobanteCompra, "nota_credito">;
  letra: LetraCompra;
  punto_venta: number;
  numero: number;
  /** FC A 00003-00012345 */
  numero_texto: string;
  fecha: string;
  fecha_vencimiento: string | null;
  total: number;
  imputado: number;
  saldo: number;
  estado_pago: EstadoPago;
};

/** Fila de v_proveedor_saldo_a_favor: créditos del proveedor con algo sin imputar. */
export type ProveedorSaldoAFavor = {
  origen: "orden_pago" | "nota_credito";
  orden_pago_id: string | null;
  nota_credito_id: string | null;
  proveedor_id: string;
  fecha: string;
  creado_en: string;
  numero_texto: string;
  total: number;
  imputado: number;
  disponible: number;
};

/**
 * Medio de pago para guardar_orden_pago (p_medios). cuenta_id: la caja o la
 * cuenta bancaria (obligatoria al confirmar, no en el borrador). En el cheque
 * propio con cuenta, la base pone como banco el de la cuenta.
 */
export type MedioOrdenPagoGuardar =
  | { tipo: "efectivo"; importe: number; cuenta_id: string | null }
  | { tipo: "transferencia"; importe: number; cuenta_id: string | null; referencia?: string | null }
  /** El importe lo pone la base: el del cheque. */
  | { tipo: "cheque_tercero"; cheque_id: string; importe?: number }
  | {
      tipo: "cheque_propio";
      importe: number;
      cuenta_id: string | null;
      banco: string | null;
      numero: string;
      fecha_pago: string;
    };

/** Imputación para guardar_orden_pago (p_imputaciones). Los importes en cero se ignoran. */
export type ImputacionOrdenPagoGuardar = { comprobante_compra_id: string; importe: number };

export type ProveedorContacto = {
  id: string;
  proveedor_id: string;
  nombre: string;
  cargo: string | null;
  telefono: string | null;
  email: string | null;
  orden: number;
};

export type Zona = {
  id: string;
  nombre: string;
};

export type Cliente = {
  id: string;
  codigo_legado: number | null;
  razon_social: string;
  cuit: string | null;
  /** Sólo los dígitos del CUIT: columna generada, de sólo lectura, para buscar con o sin guiones. */
  cuit_digitos: string | null;
  direccion: string | null;
  localidad: string | null;
  provincia: string | null;
  codigo_postal: string | null;
  telefono: string | null;
  zona_id: string | null;
  activo: boolean;
  condicion_iva: CondicionIva | null;
  /** 22 dígitos; la base valida el formato y la app avisa si los verificadores no cierran. */
  cbu: string | null;
  /** 22 dígitos, empieza con 000. */
  cvu: string | null;
  alias_bancario: string | null;
  /** Transporte habitual; una sucursal puede tener uno propio. */
  transporte_id: string | null;
  observaciones: string | null;
};

export const CONDICIONES_IVA = [
  "Responsable Inscripto",
  "Monotributista",
  "Exento",
  "Consumidor Final",
] as const;

export type CondicionIva = (typeof CONDICIONES_IVA)[number];

export type Transporte = {
  id: string;
  nombre: string;
  telefono: string | null;
  observaciones: string | null;
  activo: boolean;
};

/** Sucursal o dirección de entrega de un cliente. */
export type ClienteSucursal = {
  id: string;
  cliente_id: string;
  nombre: string;
  direccion: string | null;
  localidad: string | null;
  provincia: string | null;
  codigo_postal: string | null;
  telefono: string | null;
  observaciones: string | null;
  recibe_entregas: boolean;
  /** Dirección de entrega principal; una sola por cliente. */
  principal: boolean;
  /** Transporte propio; null = el habitual del cliente. */
  transporte_id: string | null;
  orden: number;
};

export type ClienteContacto = {
  id: string;
  cliente_id: string;
  nombre: string;
  cargo: string | null;
  telefono: string | null;
  email: string | null;
  whatsapp: string | null;
  observaciones: string | null;
  /** Sucursal del mismo cliente donde trabaja el contacto. */
  sucursal_id: string | null;
  orden: number;
};

export const TIPOS_INTERACCION = ["LLAMADO", "VISITA", "WHATSAPP", "EMAIL", "OTRO"] as const;
export type TipoInteraccion = (typeof TIPOS_INTERACCION)[number];

export const ETIQUETAS_TIPO_INTERACCION: Record<TipoInteraccion, string> = {
  LLAMADO: "Llamado",
  VISITA: "Visita",
  WHATSAPP: "WhatsApp",
  EMAIL: "Email",
  OTRO: "Otro",
};

export const SENTIDOS_INTERACCION = ["SALIENTE", "ENTRANTE"] as const;
export type SentidoInteraccion = (typeof SENTIDOS_INTERACCION)[number];

export const ETIQUETAS_SENTIDO_INTERACCION: Record<SentidoInteraccion, string> = {
  SALIENTE: "Saliente (lo iniciamos nosotros)",
  ENTRANTE: "Entrante (nos contactó el cliente)",
};

/** Contacto con un cliente (llamado, visita, mensaje) y el próximo paso. */
export type ClienteInteraccion = {
  id: string;
  cliente_id: string;
  /** Contacto del mismo cliente; null si no se eligió o se borró. */
  contacto_id: string | null;
  tipo: TipoInteraccion;
  sentido: SentidoInteraccion;
  /** timestamptz (ISO). */
  fecha: string;
  resumen: string;
  notas: string | null;
  /** YYYY-MM-DD. La agenda del cliente es la de su interacción cargada más recientemente. */
  proximo_contacto: string | null;
  proxima_accion: string | null;
  realizado_por: string | null;
  realizado_por_email: string | null;
  creado_en: string;
  actualizado_en: string;
};

/** Estado de seguimiento, calculado en v_cliente_seguimiento contra la fecha de Argentina. */
export type EstadoSeguimiento = "atrasado" | "hoy" | "proximo" | "mas_adelante" | "sin_agenda";

/** Fila de v_cliente_seguimiento: un cliente con su último y su próximo contacto. */
export type ClienteSeguimiento = {
  cliente_id: string;
  codigo_legado: number | null;
  razon_social: string;
  cuit: string | null;
  cuit_digitos: string | null;
  localidad: string | null;
  telefono: string | null;
  zona_id: string | null;
  /** Nombre de la zona. */
  zona: string | null;
  transporte_id: string | null;
  activo: boolean;
  ultima_interaccion_id: string | null;
  ultima_interaccion_fecha: string | null;
  ultima_interaccion_tipo: TipoInteraccion | null;
  ultimo_resumen: string | null;
  proximo_contacto: string | null;
  proxima_accion: string | null;
  estado_seguimiento: EstadoSeguimiento;
};

export type MateriaPrima = {
  id: string;
  codigo: string;
  nombre: string;
  categoria: string | null;
  unidad_compra_id: string;
  unidad_uso_id: string;
  factor_conversion: number;
  merma_pct: number;
  activo: boolean;
  notas: string | null;
};

export type MateriaPrimaCosto = {
  id: string;
  codigo: string;
  nombre: string;
  categoria: string | null;
  activo: boolean;
  factor_conversion: number;
  merma_pct: number;
  unidad_compra_id: string;
  unidad_compra: string;
  unidad_uso_id: string;
  unidad_uso: string;
  precio_id: string | null;
  proveedor_id: string | null;
  proveedor: string | null;
  precio_compra: number | null;
  moneda: string | null;
  vigente_desde: string | null;
  costo_unitario_uso: number | null;
  costo_unitario_uso_con_merma: number | null;
};

export type PrecioMateriaPrima = {
  id: string;
  materia_prima_id: string;
  proveedor_id: string | null;
  precio: number;
  moneda: string;
  incluye_iva: boolean;
  vigente_desde: string;
  es_preferido: boolean;
  observaciones: string | null;
};

export type CategoriaManoObra = {
  id: string;
  nombre: string;
  costo_hora: number;
  cargas_sociales_pct: number;
  activo: boolean;
};

export type Proceso = {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
};

export type Producto = {
  id: string;
  codigo: string;
  nombre: string;
  tipo: TipoProducto;
  descripcion: string | null;
  unidad_id: string | null;
  activo: boolean;
  /** Alícuota de IVA en porcentaje (ej. 10.5, 21). */
  alicuota_iva: number;
  /** Unidad de la presentación de venta; null = igual a unidad_id. */
  unidad_venta_id: string | null;
  /** Unidades de costeo por presentación de venta. */
  factor_venta: number;
};

export type ProductoCosto = {
  id: string;
  codigo: string;
  nombre: string;
  tipo: TipoProducto;
  activo: boolean;
  descripcion: string | null;
  materiales_directos: number;
  materiales_subgrupos: number;
  mano_obra_directa: number;
  mano_obra_subgrupos: number;
  minutos_totales: number;
  moneda: string;
  gastos_generales_pct: number;
  margen_pct: number;
  costo_materiales: number;
  costo_mano_obra: number;
  costo_directo: number;
  gastos_generales: number;
  costo_total: number;
  precio_sugerido: number;
  alicuota_iva: number;
  /** Ya resuelta: unidad_venta_id del producto o, si falta, su unidad_id. */
  unidad_venta_id: string | null;
  factor_venta: number;
  /** precio_sugerido × factor_venta. */
  precio_presentacion: number;
};

export type ComponenteDetalle = {
  id: string;
  producto_id: string;
  tipo: TipoComponente;
  orden: number;
  cantidad: number;
  merma_pct: number;
  notas: string | null;
  materia_prima_id: string | null;
  subgrupo_id: string | null;
  codigo: string;
  nombre: string;
  unidad: string;
  proveedor: string | null;
  merma_material_pct: number | null;
  costo_unitario: number | null;
  cantidad_con_merma: number;
  costo_total: number | null;
  sin_precio: boolean;
};

export type ProcesoCosto = {
  id: string;
  producto_id: string;
  proceso_id: string;
  proceso_codigo: string;
  proceso: string;
  orden: number;
  modo: ModoCosteo;
  minutos: number | null;
  categoria_mano_obra_id: string | null;
  categoria: string | null;
  costo_hora: number | null;
  cargas_sociales_pct: number | null;
  costo_hora_cargado: number | null;
  costo_fijo: number | null;
  cantidad_por_ciclo: number;
  notas: string | null;
  costo: number | null;
  minutos_por_unidad: number;
};

export type ExplosionMaterial = {
  producto_id: string;
  subgrupo_id: string | null;
  subgrupo_nombre: string | null;
  materia_prima_id: string;
  codigo: string;
  nombre: string;
  unidad: string;
  proveedor: string | null;
  cantidad: number;
  costo: number;
};

export type UsoMateriaPrima = {
  materia_prima_id: string;
  producto_id: string;
  producto_codigo: string;
  producto_nombre: string;
  producto_tipo: TipoProducto;
  subgrupo_nombre: string | null;
  cantidad: number;
  costo: number;
};

export type ParametroCosteo = {
  id: boolean;
  moneda: string;
  gastos_generales_pct: number;
  margen_pct: number;
  /** Texto grande y centrado del pie de la lista en PDF. null: no se imprime. */
  lista_texto_destacado: string | null;
  /** Contacto del pie de la lista en PDF, en varias líneas. null: no se imprime. */
  lista_contacto: string | null;
};

/** Versión de una lista de precios. Inmutable: para cambiarla se guarda la versión siguiente de su familia. */
export type ListaPrecio = {
  id: string;
  /** Familia (ej. "Mayorista") que agrupa las versiones. */
  familia_id: string;
  /** 1, 2, 3…; la vigente es la de mayor número de su familia. */
  version: number;
  /** Nombre de la familia al guardar la versión. */
  nombre: string;
  /** Encabezado impreso (ej. "LISTA DE PRECIOS DICIEMBRE 2023"). */
  titulo: string | null;
  notas: string | null;
  creado_en: string;
  creado_por: string | null;
};

/** Ítem de una lista guardada: foto de los datos al crear la lista. */
export type ListaPrecioItem = {
  id: string;
  lista_id: string;
  orden: number;
  es_repuesto: boolean;
  /** null en los ítems manuales. */
  producto_id: string | null;
  codigo: string | null;
  descripcion: string;
  /** Nombre de la unidad de la presentación de venta (ej. "Docena"). */
  presentacion: string | null;
  alicuota_iva: number;
  /** Precio de la presentación calculado, sin redondear; null en los manuales. */
  precio_sugerido: number | null;
  precio_final: number;
};

/** Fila de v_lista_precio_base: punto de partida de una lista nueva. */
export type ListaPrecioBase = {
  orden: number;
  es_repuesto: boolean;
  producto_id: string;
  /** TERMINADO debajo del cual va el repuesto; null en productos y otros repuestos. */
  padre_producto_id: string | null;
  codigo: string;
  descripcion: string;
  presentacion: string | null;
  alicuota_iva: number;
  /** precio_presentacion de v_producto_costo. */
  precio_sugerido: number | null;
  /** precio_sugerido redondeado hacia arriba a la centena. */
  precio_redondeado: number | null;
  /**
   * Falta el precio vigente de alguna materia prima (propia o de un subgrupo)
   * o el precio sugerido es 0: hace falta un precio manual.
   */
  costos_incompletos: boolean;
};

// ---------------------------------------------------------------------
// ARCA (facturación electrónica)
// ---------------------------------------------------------------------

export const AMBIENTES_ARCA = ["homologacion", "produccion"] as const;

export type AmbienteArca = (typeof AMBIENTES_ARCA)[number];

export const NOMBRES_AMBIENTE_ARCA: Record<AmbienteArca, string> = {
  homologacion: "Homologación",
  produccion: "Producción",
};

export const CONDICIONES_IVA_EMISOR = ["Responsable Inscripto", "Monotributista", "Exento"] as const;

export type CondicionIvaEmisor = (typeof CONDICIONES_IVA_EMISOR)[number];

/** Fila única de arca_emisor. */
export type ArcaEmisor = {
  id: true;
  /** 11 dígitos sin guiones; null hasta configurarla. */
  cuit: string | null;
  razon_social: string | null;
  condicion_iva: CondicionIvaEmisor | null;
  ambiente: AmbienteArca;
  /** Datos que se imprimen en los comprobantes. */
  domicilio_comercial: string | null;
  ingresos_brutos: string | null;
  /** yyyy-mm-dd */
  inicio_actividades: string | null;
  actualizado_en: string;
};

/**
 * Fila de arca_credencial. clave_cifrada y ta_cifrado son texto cifrado
 * (AES-256-GCM, "v1.<iv>.<datos>") y no deben salir hacia el navegador.
 */
export type ArcaCredencial = {
  ambiente: AmbienteArca;
  certificado_pem: string;
  certificado_titular: string | null;
  certificado_cuit: string;
  certificado_vence: string;
  clave_cifrada: string;
  ta_cifrado: string | null;
  ta_expira: string | null;
  ta_bloqueado_hasta: string | null;
  creado_en: string;
  actualizado_en: string;
};

/**
 * Lo que la pantalla de ARCA lee de arca_credencial: nunca la clave cifrada
 * ni el ticket, sólo el vencimiento del ticket para mostrar si está vigente.
 */
export type ArcaCredencialVisible = Pick<
  ArcaCredencial,
  "ambiente" | "certificado_titular" | "certificado_cuit" | "certificado_vence" | "ta_expira" | "actualizado_en"
>;

/** Ticket de acceso de WSAA para un servicio (12 h de vigencia). */
export type TicketAcceso = {
  token: string;
  sign: string;
  expira: Date;
};

// ---------------------------------------------------------------------
// Comprobantes de venta
// ---------------------------------------------------------------------

/** Fila de punto_venta. */
export type PuntoVenta = {
  numero: number;
  nombre: string | null;
  /** true: numera y autoriza en ARCA (CAE). false: numeración propia, sin ARCA. */
  electronico: boolean;
  activo: boolean;
  creado_en: string;
};

export const ESTADOS_COMPROBANTE = ["borrador", "verificando", "autorizado", "rechazado"] as const;

export type EstadoComprobante = (typeof ESTADOS_COMPROBANTE)[number];

export const CLASES_COMPROBANTE = ["factura", "nota_credito", "nota_debito"] as const;

export type ClaseComprobante = (typeof CLASES_COMPROBANTE)[number];

export const NOMBRES_CLASE_COMPROBANTE: Record<ClaseComprobante, string> = {
  factura: "Factura",
  nota_credito: "Nota de crédito",
  nota_debito: "Nota de débito",
};

/** A y B en puntos de venta electrónicos; X en los no electrónicos (sin ARCA ni IVA). */
export type LetraComprobante = "A" | "B" | "X";

/** Letras que se autorizan en ARCA (tienen código de comprobante). */
export type LetraArca = Exclude<LetraComprobante, "X">;

/** Códigos de ARCA: A = 1 / 2 / 3, B = 6 / 7 / 8 (factura / nota de débito / nota de crédito). */
export type TipoComprobanteArca = 1 | 2 | 3 | 6 | 7 | 8;

export const CONDICIONES_PAGO = ["cuenta_corriente", "contado"] as const;

export type CondicionPago = (typeof CONDICIONES_PAGO)[number];

export const NOMBRES_CONDICION_PAGO: Record<CondicionPago, string> = {
  cuenta_corriente: "Cuenta corriente",
  contado: "Contado",
};

/** Alícuotas de IVA que acepta ARCA, en %. */
export const ALICUOTAS_IVA = [0, 2.5, 5, 10.5, 21, 27] as const;

export type AlicuotaIva = (typeof ALICUOTAS_IVA)[number];

/** Tasa de un ítem de comprobante: una alícuota de IVA o "no gravado" (va en ImpTotConc). */
export const NO_GRAVADO = "no_gravado";

export type TasaIva = AlicuotaIva | typeof NO_GRAVADO;

/** Código y mensaje tal como los devuelve ARCA (Obs o Err). */
export type MensajeArca = { code: number; msg: string };

/** IVA de una alícuota tal como se envió a ARCA (array Iva de FECAESolicitar). */
export type IvaAutorizado = { id: number; alicuota: number; base: number; importe: number };

/** Fila de comprobante. Los importes llegan de Postgres como números. */
export type Comprobante = {
  id: string;
  punto_venta: number;
  /** Vacío en puntos de venta no electrónicos. */
  ambiente: AmbienteArca | null;
  estado: EstadoComprobante;
  clase: ClaseComprobante;
  letra: LetraComprobante | null;
  tipo_arca: TipoComprobanteArca | null;
  /** Vacío hasta autorizar. */
  numero: number | null;
  /** yyyy-mm-dd */
  fecha: string;
  fecha_vencimiento_pago: string;
  cliente_id: string;
  lista_precio_id: string | null;
  condicion_pago: CondicionPago;
  observaciones: string | null;
  moneda: string;
  receptor_razon_social: string | null;
  receptor_doc_tipo: number | null;
  receptor_doc_nro: string | null;
  receptor_condicion_iva: CondicionIva | null;
  receptor_domicilio: string | null;
  receptor_provincia: string | null;
  /** Neto gravado. */
  neto: number;
  /** Suma de los ítems no gravados (ImpTotConc). */
  no_gravado: number;
  iva: number;
  /** neto + no_gravado + iva */
  total: number;
  /** IVA por alícuota enviado a ARCA. Vacío en los anteriores a guardarlo. */
  iva_detalle: IvaAutorizado[] | null;
  /** Período asociado de una nota (PeriodoAsoc), en lugar de comprobantes asociados. yyyy-mm-dd. */
  periodo_asoc_desde: string | null;
  periodo_asoc_hasta: string | null;
  cae: string | null;
  cae_vencimiento: string | null;
  arca_resultado: "A" | "R" | "P" | null;
  arca_observaciones: MensajeArca[] | null;
  arca_errores: MensajeArca[] | null;
  /** Número enviado a ARCA mientras el comprobante está en verificación. */
  intento_numero: number | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
  autorizado_en: string | null;
};

/** Fila de comprobante_item. producto_id vacío = ítem libre. */
export type ComprobanteItem = {
  id: string;
  comprobante_id: string;
  orden: number;
  producto_id: string | null;
  codigo: string | null;
  descripcion: string;
  observaciones: string | null;
  unidad: string | null;
  cantidad: number;
  /** Sin IVA, 4 decimales. */
  precio_unitario: number;
  descuento_pct: number;
  /** false: no gravado, sin alícuota ni IVA. */
  gravado: boolean;
  /** Vacía en un ítem no gravado. */
  alicuota_iva: AlicuotaIva | null;
  importe: number;
  iva: number;
};

/**
 * Fila de comprobante_asociado: apunta a un comprobante de la base
 * (asociado_id) o lleva a mano los datos de uno del sistema anterior.
 */
export type ComprobanteAsociado = {
  id: string;
  comprobante_id: string;
  asociado_id: string | null;
  tipo_arca: TipoComprobanteArca | null;
  punto_venta: number | null;
  numero: number | null;
  fecha: string | null;
  cuit: string | null;
};

// ---------------------------------------------------------------------
// Presupuestos de venta
// ---------------------------------------------------------------------

/** abierto: se edita y se convierte; convertido: ya generó su borrador de factura. */
export const ESTADOS_PRESUPUESTO = ["abierto", "convertido"] as const;

export type EstadoPresupuesto = (typeof ESTADOS_PRESUPUESTO)[number];

/** Días de validez de un presupuesto nuevo. */
export const DIAS_VALIDEZ_PRESUPUESTO = 15;

/** Fila de presupuesto. Los importes llegan de Postgres como números. */
export type Presupuesto = {
  id: string;
  /** Correlativo interno: se muestra como P-00000001. */
  numero: number;
  cliente_id: string;
  /** yyyy-mm-dd */
  fecha: string;
  /** yyyy-mm-dd, no anterior a la fecha. */
  valido_hasta: string;
  fecha_vencimiento_pago: string;
  condicion_pago: CondicionPago;
  lista_precio_id: string | null;
  observaciones: string | null;
  /** Neto gravado. */
  neto: number;
  no_gravado: number;
  iva: number;
  /** neto + no_gravado + iva */
  total: number;
  estado: EstadoPresupuesto;
  /** Borrador de factura generado al convertir. */
  comprobante_id: string | null;
  convertido_en: string | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
};

/** Fila de presupuesto_item: las mismas columnas que comprobante_item. */
export type PresupuestoItem = Omit<ComprobanteItem, "comprobante_id"> & { presupuesto_id: string };

// ---------------------------------------------------------------------
// Remitos de venta
// ---------------------------------------------------------------------

/** Estados que se guardan en la tabla remito. */
export const ESTADOS_REMITO_GUARDADO = ["borrador", "emitido", "anulado"] as const;

export type EstadoRemitoGuardado = (typeof ESTADOS_REMITO_GUARDADO)[number];

/**
 * Estado de un remito tal como se muestra (v_remito_estado.estado): parcial
 * y facturado se derivan de lo facturado de un emitido, no se guardan.
 */
export const ESTADOS_REMITO = ["borrador", "emitido", "parcial", "facturado", "anulado"] as const;

export type EstadoRemito = (typeof ESTADOS_REMITO)[number];

export const NOMBRES_ESTADO_REMITO: Record<EstadoRemito, string> = {
  borrador: "Borrador",
  emitido: "Emitido",
  parcial: "Facturado parcial",
  facturado: "Facturado",
  anulado: "Anulado",
};

/** Fila de remito. Los importes llegan de Postgres como números. */
export type Remito = {
  id: string;
  /** Punto de venta del remito: define su serie de numeración. */
  punto_venta: number;
  /** Vacío hasta emitir. Se muestra como R-00001-00000001. */
  numero: number | null;
  cliente_id: string;
  /** yyyy-mm-dd */
  fecha: string;
  fecha_vencimiento_pago: string;
  condicion_pago: CondicionPago;
  lista_precio_id: string | null;
  transporte_id: string | null;
  /** Texto libre; arranca con el domicilio del cliente. */
  domicilio_entrega: string | null;
  /** Enlace a la ubicación de entrega (Google Maps). El PDF lo imprime como QR. */
  ubicacion_url: string | null;
  observaciones: string | null;
  /** Neto gravado. */
  neto: number;
  no_gravado: number;
  iva: number;
  /** neto + no_gravado + iva */
  total: number;
  /** Se sugiere con la suma de los importes de los ítems y se puede cambiar. */
  valor_declarado: number;
  /** Suma de los bultos de los ítems (la mantiene la base). */
  bultos_total: number;
  estado: EstadoRemitoGuardado;
  emitido_en: string | null;
  anulado_en: string | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
};

/** Fila de remito_item: las mismas columnas que comprobante_item, más los bultos. */
export type RemitoItem = Omit<ComprobanteItem, "comprobante_id"> & {
  remito_id: string;
  /** Entero, 0 o más. */
  bultos: number;
};

/** Fila de v_remito_item_pendiente: lo facturado y lo pendiente de cada ítem de remito. */
export type RemitoItemPendiente = {
  remito_item_id: string;
  remito_id: string;
  cliente_id: string;
  punto_venta: number;
  numero: number | null;
  /** yyyy-mm-dd, del remito. */
  fecha: string;
  estado_remito: EstadoRemitoGuardado;
  orden: number;
  producto_id: string | null;
  codigo: string | null;
  descripcion: string;
  unidad: string | null;
  precio_unitario: number;
  descuento_pct: number;
  gravado: boolean;
  alicuota_iva: AlicuotaIva | null;
  bultos: number;
  /** 4 decimales. */
  cantidad: number;
  /** Suma de los ítems de factura que lo apuntan, borradores incluidos. */
  facturado: number;
  /** cantidad − facturado */
  pendiente: number;
};

/** Fila de v_remito_estado. */
export type RemitoEstado = {
  remito_id: string;
  cliente_id: string;
  punto_venta: number;
  numero: number | null;
  /** R-00001-00000001, o vacío en un borrador. */
  numero_texto: string | null;
  fecha: string;
  estado_guardado: EstadoRemitoGuardado;
  estado: EstadoRemito;
  cantidad: number;
  facturado: number;
  pendiente: number;
};

// ---------------------------------------------------------------------
// Cobranzas, cartera de cheques y cuenta corriente
// ---------------------------------------------------------------------

export const ESTADOS_RECIBO = ["borrador", "emitido", "anulado"] as const;

export type EstadoRecibo = (typeof ESTADOS_RECIBO)[number];

export const TIPOS_MEDIO_PAGO = ["efectivo", "transferencia", "cheque", "echeq", "retencion"] as const;

export type TipoMedioPago = (typeof TIPOS_MEDIO_PAGO)[number];

export const NOMBRES_MEDIO_PAGO: Record<TipoMedioPago, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia / depósito",
  cheque: "Cheque",
  echeq: "E-cheq",
  retencion: "Retención",
};

export const TIPOS_RETENCION = ["iibb", "ganancias", "iva", "suss"] as const;

export type TipoRetencion = (typeof TIPOS_RETENCION)[number];

export const NOMBRES_RETENCION: Record<TipoRetencion, string> = {
  iibb: "IIBB",
  ganancias: "Ganancias",
  iva: "IVA",
  suss: "SUSS",
};

export type TipoCheque = "fisico" | "echeq";

/** anulado: su recibo se anuló estando el cheque en cartera (ya no cuenta). */
export const ESTADOS_CHEQUE = ["en_cartera", "depositado", "entregado", "rechazado", "anulado"] as const;

export type EstadoCheque = (typeof ESTADOS_CHEQUE)[number];

export const NOMBRES_ESTADO_CHEQUE: Record<EstadoCheque, string> = {
  en_cartera: "En cartera",
  depositado: "Depositado",
  entregado: "Entregado",
  rechazado: "Rechazado",
  anulado: "Anulado",
};

/** Estado de pago de un débito (calculado en v_comprobante_saldo). */
export const ESTADOS_PAGO = ["pendiente", "parcial", "cancelado"] as const;

export type EstadoPago = (typeof ESTADOS_PAGO)[number];

/** Fila de recibo. */
export type Recibo = {
  id: string;
  punto_venta: number;
  /** Vacío en borrador. */
  numero: number | null;
  /** R-00001-00000001; vacío en borrador. */
  numero_texto: string | null;
  /** yyyy-mm-dd */
  fecha: string;
  cliente_id: string;
  total: number;
  estado: EstadoRecibo;
  motivo_anulacion: string | null;
  /** Pago de una factura o ND de contado. */
  comprobante_contado_id: string | null;
  observaciones: string | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
  emitido_en: string | null;
  anulado_en: string | null;
};

/** Fila de recibo_medio. */
export type ReciboMedio = {
  id: string;
  recibo_id: string;
  orden: number;
  tipo: TipoMedioPago;
  importe: number;
  /** Efectivo: la caja; transferencia: la cuenta bancaria. Null en cheques, retenciones y recibos históricos. */
  cuenta_id: string | null;
  banco: string | null;
  referencia: string | null;
  cheque_id: string | null;
  retencion_tipo: TipoRetencion | null;
  retencion_jurisdiccion: string | null;
  certificado: string | null;
  fecha_retencion: string | null;
};

/** Fila de cheque. */
export type Cheque = {
  id: string;
  recibo_id: string;
  cliente_id: string;
  tipo: TipoCheque;
  banco: string;
  numero: string;
  fecha_emision: string | null;
  fecha_pago: string;
  librador: string | null;
  librador_cuit: string | null;
  importe: number;
  estado: EstadoCheque;
  estado_fecha: string;
  estado_observacion: string | null;
  entregado_a: string | null;
  /** Nota de débito por el rechazo. */
  nd_comprobante_id: string | null;
  /** Proveedor al que se entregó con una orden de pago. */
  proveedor_id: string | null;
  /** Orden de pago con que se entregó (vuelve a la cartera si se anula). */
  orden_pago_id: string | null;
  /** Cuenta bancaria donde se depositó (null en los demás estados y en los depositados históricos). */
  deposito_cuenta_id: string | null;
  creado_en: string;
};

/** Fila de cheque_estado (historial). */
export type ChequeEstado = {
  id: number;
  cheque_id: string;
  estado: EstadoCheque;
  fecha: string;
  observacion: string | null;
  creado_por: string | null;
  creado_en: string;
};

/** Fila de imputacion: sale de un recibo o de una nota de crédito. */
export type Imputacion = {
  id: string;
  recibo_id: string | null;
  nota_credito_id: string | null;
  /** Débito (factura o nota de débito). */
  comprobante_id: string;
  importe: number;
  fecha: string;
  automatica: boolean;
  creado_por: string | null;
  creado_en: string;
};

/**
 * Clave de API de una integración (api_clave), como se lista en
 * Configuración → Integraciones. El hash nunca se lee en la pantalla.
 */
export type ApiClaveVisible = {
  id: string;
  nombre: string;
  prefijo: string;
  creado_en: string;
  revocada_en: string | null;
  ultimo_uso_en: string | null;
};

// ----- Finanzas: bancos y caja ---------------------------------------------

/** Fila de banco (Configuración → Bancos). Se referencia por nombre. */
export type Banco = {
  id: string;
  nombre: string;
  activo: boolean;
  creado_en: string;
};

export const TIPOS_CUENTA_FONDOS = ["banco", "caja"] as const;

export type TipoCuentaFondos = (typeof TIPOS_CUENTA_FONDOS)[number];

/** Fila de cuenta_fondos. Los datos bancarios son siempre null en una caja. */
export type CuentaFondos = {
  id: string;
  tipo: TipoCuentaFondos;
  nombre: string;
  banco: string | null;
  numero_cuenta: string | null;
  /** 22 dígitos. */
  cbu: string | null;
  alias: string | null;
  activa: boolean;
  observacion: string | null;
  creado_en: string;
  actualizado_en: string;
};

/** Fila de v_cuenta_fondos_saldo. Saldo actual: movimientos hasta hoy. */
export type SaldoCuentaFondos = {
  cuenta_id: string;
  saldo_actual: number;
  /** Suma de los movimientos con fecha posterior a hoy. */
  movimientos_futuros: number;
  ultimo_movimiento: string | null;
};

export type TipoAjusteFondos = "ingreso" | "egreso";

/** Fila de ajuste_fondos: no se edita ni se borra, se anula con motivo. */
export type AjusteFondos = {
  id: string;
  cuenta_id: string;
  fecha: string;
  tipo: TipoAjusteFondos;
  importe: number;
  concepto: string;
  observacion: string | null;
  estado: "vigente" | "anulado";
  anulado_en: string | null;
  motivo_anulacion: string | null;
  creado_en: string;
};

/**
 * Origen de un movimiento de fondos. recibo: origen_id es el id del recibo;
 * orden_pago: el de la orden (puede dar más de un movimiento por cuenta, uno
 * por fecha: los cheques propios salen en su fecha de pago).
 * cheque_deposito y cheque_rechazo: el del cheque de terceros (ingreso al
 * depositarlo, egreso si se rechaza después). transferencia: el de la
 * transferencia entre cuentas propias (egreso en el origen, ingreso en el
 * destino; una pata por cuenta).
 */
export type OrigenMovimientoFondos =
  | "ajuste"
  | "recibo"
  | "orden_pago"
  | "cheque_deposito"
  | "cheque_rechazo"
  | "transferencia";

/** Fila de v_movimiento_fondos. importe: positivo = ingreso. */
export type MovimientoFondos = {
  cuenta_id: string;
  fecha: string;
  origen: OrigenMovimientoFondos;
  origen_id: string;
  descripcion: string;
  observacion: string | null;
  ingreso: number;
  egreso: number;
  importe: number;
  saldo: number;
  creado_en: string;
};

// ----- Stock (20261231000001_stock.sql) ------------------------------------

/** De qué se lleva stock. Un subgrupo es un producto (tipo_producto). */
export type TipoArticuloStock = "materia_prima" | "producto";

/** Fila de v_stock_saldo. Materias primas en su unidad de uso; productos en la suya. */
export type SaldoStock = {
  tipo: TipoArticuloStock;
  articulo_id: string;
  codigo: string;
  nombre: string;
  categoria: string | null;
  /** null en una materia prima. */
  tipo_producto: TipoProducto | null;
  unidad: string;
  /** Unidad de compra y su factor: sólo en una materia prima. */
  unidad_compra: string | null;
  factor_conversion: number | null;
  stock_minimo: number | null;
  activo: boolean;
  stock: number;
  ultimo_movimiento: string | null;
  bajo_minimo: boolean;
};

export type OrigenMovimientoStock =
  | "remito_compra"
  | "factura_compra"
  | "produccion"
  | "consumo"
  | "remito_venta"
  | "factura_venta"
  | "ajuste";

/** Fila de v_movimiento_stock. cantidad: positiva = entrada. */
export type MovimientoStock = {
  tipo: TipoArticuloStock;
  articulo_id: string;
  fecha: string;
  creado_en: string;
  origen: OrigenMovimientoStock;
  origen_id: string;
  descripcion: string;
  observacion: string | null;
  cantidad: number;
  entrada: number;
  salida: number;
  saldo: number;
};

/** Fila de v_receta_consumo: lo que lleva fabricar una unidad, con mermas. */
export type RecetaConsumo = {
  producto_id: string;
  tipo: TipoArticuloStock;
  articulo_id: string;
  codigo: string;
  nombre: string;
  unidad: string;
  orden: number;
  cantidad: number;
};

export type Produccion = {
  id: string;
  numero: number;
  fecha: string;
  producto_id: string;
  cantidad: number;
  observacion: string | null;
  estado: "vigente" | "anulado";
  anulado_en: string | null;
  motivo_anulacion: string | null;
  creado_en: string;
};
