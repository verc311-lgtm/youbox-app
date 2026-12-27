import { supabase } from '../lib/supabase';

export type EstadoCompra =
  | 'pendiente_compra'
  | 'comprado'
  | 'en_transito'
  | 'en_bodega'
  | 'entregado'
  | 'cancelado';

export interface CompraItem {
  id: string;
  nombre: string;
  enlace?: string;
  cantidad: number;
  precio_usd: number;
}

export interface CompraCliente {
  id: string;
  numero_compra: string;
  cliente_id?: string | null;
  cliente_nombre: string;
  cliente_telefono?: string | null;
  locker_id?: string | null;
  tienda: string;
  descripcion: string;
  items: CompraItem[];
  // Cobro al cliente (Q)
  monto_cobrado_q: number;
  anticipo_q: number;
  saldo_cliente_q: number;
  metodo_pago_cliente?: string | null;
  referencia_pago?: string | null;
  // Pago neto / real desembolsado por YouBox
  costo_productos_usd: number;
  tax_envio_usd: number;
  pago_real_usd: number;
  tasa_cambio_real: number;
  comision_banco_q: number;
  pago_neto_real_q: number;
  ganancia_neta_q: number;
  tarjeta_usada?: string | null;
  // Logística
  numero_orden_tienda?: string | null;
  tracking_compra?: string | null;
  estado: EstadoCompra;
  fecha_compra?: string | null;
  notas?: string | null;
  creado_por?: string | null;
  sucursal_id?: string | null;
  created_at: string;
  updated_at: string;
}

export type CompraCreateInput = Omit<
  CompraCliente,
  'id' | 'numero_compra' | 'saldo_cliente_q' | 'ganancia_neta_q' | 'created_at' | 'updated_at'
>;

export type CompraUpdateInput = Partial<
  Omit<CompraCliente, 'id' | 'numero_compra' | 'created_at'>
>;

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function normalizeRow(row: any): CompraCliente {
  const montoCobrado = round2(row.monto_cobrado_q);
  const anticipo = round2(row.anticipo_q);
  const pagoNetoReal = round2(row.pago_neto_real_q);
  return {
    ...row,
    items: Array.isArray(row.items) ? row.items : [],
    monto_cobrado_q: montoCobrado,
    anticipo_q: anticipo,
    saldo_cliente_q: round2(row.saldo_cliente_q ?? Math.max(0, montoCobrado - anticipo)),
    costo_productos_usd: round2(row.costo_productos_usd),
    tax_envio_usd: round2(row.tax_envio_usd),
    pago_real_usd: round2(row.pago_real_usd),
    tasa_cambio_real: Number(row.tasa_cambio_real) || 7.85,
    comision_banco_q: round2(row.comision_banco_q),
    pago_neto_real_q: pagoNetoReal,
    ganancia_neta_q: round2(row.ganancia_neta_q ?? (montoCobrado - pagoNetoReal)),
  };
}

export function generateNextPurchaseNumber(existing: CompraCliente[]): string {
  let maxNum = 0;
  const regex = /CMP-(\d+)/i;
  for (const item of existing) {
    const match = item.numero_compra?.match(regex);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `CMP-${String(maxNum + 1).padStart(4, '0')}`;
}

export const purchasesService = {
  async list(): Promise<CompraCliente[]> {
    const { data, error } = await supabase
      .from('compras_clientes')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message || 'No se pudieron cargar las compras');
    }
    return (data || []).map(normalizeRow);
  },

  async create(input: CompraCreateInput): Promise<CompraCliente> {
    const existing = await this.list();
    const numeroCompra = generateNextPurchaseNumber(existing);

    const montoCobrado = round2(input.monto_cobrado_q);
    const anticipo = round2(input.anticipo_q);
    const saldoCliente = round2(Math.max(0, montoCobrado - anticipo));
    const costoProductosUsd = round2(input.costo_productos_usd);
    const taxEnvioUsd = round2(input.tax_envio_usd);
    const pagoRealUsd = round2(input.pago_real_usd);
    const tasaCambioReal = Number(input.tasa_cambio_real) > 0 ? Number(input.tasa_cambio_real) : 7.85;
    const comisionBanco = round2(input.comision_banco_q);
    const pagoNetoReal = round2(input.pago_neto_real_q);
    const gananciaNeta = round2(montoCobrado - pagoNetoReal);

    const payload = {
      numero_compra: numeroCompra,
      cliente_id: input.cliente_id || null,
      cliente_nombre: input.cliente_nombre.trim(),
      cliente_telefono: input.cliente_telefono?.trim() || null,
      locker_id: input.locker_id?.trim() || null,
      tienda: input.tienda.trim() || 'Amazon',
      descripcion: input.descripcion.trim(),
      items: input.items || [],
      monto_cobrado_q: montoCobrado,
      anticipo_q: anticipo,
      saldo_cliente_q: saldoCliente,
      metodo_pago_cliente: input.metodo_pago_cliente || 'transferencia',
      referencia_pago: input.referencia_pago?.trim() || null,
      costo_productos_usd: costoProductosUsd,
      tax_envio_usd: taxEnvioUsd,
      pago_real_usd: pagoRealUsd,
      tasa_cambio_real: tasaCambioReal,
      comision_banco_q: comisionBanco,
      pago_neto_real_q: pagoNetoReal,
      ganancia_neta_q: gananciaNeta,
      tarjeta_usada: input.tarjeta_usada?.trim() || null,
      numero_orden_tienda: input.numero_orden_tienda?.trim() || null,
      tracking_compra: input.tracking_compra?.trim() || null,
      estado: input.estado || 'pendiente_compra',
      fecha_compra: input.fecha_compra || (input.estado !== 'pendiente_compra' ? new Date().toISOString() : null),
      notas: input.notas?.trim() || null,
      creado_por: input.creado_por || null,
      sucursal_id: input.sucursal_id || null,
    };

    const { data, error } = await supabase
      .from('compras_clientes')
      .insert(payload)
      .select()
      .single();

    if (error) {
      throw new Error(error.message || 'No se pudo guardar la compra');
    }
    return normalizeRow(data);
  },

  async update(id: string, input: CompraUpdateInput): Promise<CompraCliente> {
    const updatePayload: Record<string, any> = {
      ...input,
      updated_at: new Date().toISOString(),
    };

    if (
      input.monto_cobrado_q !== undefined ||
      input.anticipo_q !== undefined ||
      input.pago_neto_real_q !== undefined
    ) {
      const montoCobrado = round2(input.monto_cobrado_q ?? 0);
      const anticipo = round2(input.anticipo_q ?? 0);
      const pagoNetoReal = round2(input.pago_neto_real_q ?? 0);
      updatePayload.monto_cobrado_q = montoCobrado;
      updatePayload.anticipo_q = anticipo;
      updatePayload.saldo_cliente_q = round2(Math.max(0, montoCobrado - anticipo));
      updatePayload.pago_neto_real_q = pagoNetoReal;
      updatePayload.ganancia_neta_q = round2(montoCobrado - pagoNetoReal);
    }

    if (input.costo_productos_usd !== undefined) updatePayload.costo_productos_usd = round2(input.costo_productos_usd);
    if (input.tax_envio_usd !== undefined) updatePayload.tax_envio_usd = round2(input.tax_envio_usd);
    if (input.pago_real_usd !== undefined) updatePayload.pago_real_usd = round2(input.pago_real_usd);
    if (input.comision_banco_q !== undefined) updatePayload.comision_banco_q = round2(input.comision_banco_q);

    const { data, error } = await supabase
      .from('compras_clientes')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw new Error(error.message || 'No se pudo actualizar la compra');
    }
    return normalizeRow(data);
  },

  async remove(id: string): Promise<void> {
    const { error } = await supabase.from('compras_clientes').delete().eq('id', id);
    if (error) {
      throw new Error(error.message || 'No se pudo eliminar la compra');
    }
  },
};
