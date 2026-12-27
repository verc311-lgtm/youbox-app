import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ShoppingBag,
  Plus,
  Search,
  RefreshCw,
  FileText,
  FileSpreadsheet,
  DollarSign,
  TrendingUp,
  CreditCard,
  Clock,
  CheckCircle2,
  Truck,
  Package,
  XCircle,
  Edit3,
  Trash2,
  X,
  ExternalLink,
  Sparkles,
  Loader2,
  User,
  Link2,
  Calculator,
  Wallet,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { format, isToday, isWithinInterval, startOfMonth, subDays } from 'date-fns';
import { es } from 'date-fns/locale';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
  CompraCliente,
  CompraItem,
  EstadoCompra,
  purchasesService,
} from '../services/purchasesService';
import { exportPurchasesExcel, generatePurchasesReportPDF } from '../utils/exportPurchases';

const TIENDAS = [
  'Amazon',
  'Shein',
  'Walmart',
  'eBay',
  'Apple',
  'Best Buy',
  'Zara',
  'Temu',
  'Target',
  'Sephora',
  'Nike',
  'Otra',
];

const TARJETAS = [
  'Visa BI',
  'BAC USD',
  'BAC GTQ',
  'Mastercard',
  'Amex',
  'PayPal',
  'Transferencia / Efectivo',
  'Otra',
];

const METODOS_PAGO = [
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'deposito', label: 'Depósito' },
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'tarjeta', label: 'Tarjeta / POS' },
  { value: 'visalink', label: 'VisaLink / Cuotas' },
];

const STATUS_META: Record<
  EstadoCompra,
  { label: string; bg: string; text: string; border: string; icon: React.ComponentType<{ className?: string }> }
> = {
  pendiente_compra: {
    label: 'Pendiente de compra',
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    icon: Clock,
  },
  comprado: {
    label: 'Comprado',
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
    icon: CreditCard,
  },
  en_transito: {
    label: 'En tránsito',
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
    icon: Truck,
  },
  en_bodega: {
    label: 'En bodega',
    bg: 'bg-cyan-50',
    text: 'text-cyan-700',
    border: 'border-cyan-200',
    icon: Package,
  },
  entregado: {
    label: 'Entregado',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    icon: CheckCircle2,
  },
  cancelado: {
    label: 'Cancelado',
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
    icon: XCircle,
  },
};

function makeItemId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `itm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function emptyItem(): CompraItem {
  return { id: makeItemId(), nombre: '', enlace: '', cantidad: 1, precio_usd: 0 };
}

function fmtQ(n: number) {
  return `Q ${(Number(n) || 0).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtUsd(n: number) {
  return `$${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

interface PurchaseFormState {
  cliente_id: string | null;
  cliente_nombre: string;
  cliente_telefono: string;
  locker_id: string;
  tienda: string;
  items: CompraItem[];
  monto_cobrado_q: string;
  anticipo_q: string;
  metodo_pago_cliente: string;
  referencia_pago: string;
  tax_envio_usd: string;
  pago_real_usd_manual: boolean;
  pago_real_usd: string;
  tasa_cambio_real: string;
  comision_banco_q: string;
  pago_neto_real_q_manual: boolean;
  pago_neto_real_q: string;
  tarjeta_usada: string;
  numero_orden_tienda: string;
  tracking_compra: string;
  estado: EstadoCompra;
  notas: string;
}

function createInitialForm(): PurchaseFormState {
  return {
    cliente_id: null,
    cliente_nombre: '',
    cliente_telefono: '',
    locker_id: '',
    tienda: 'Amazon',
    items: [emptyItem()],
    monto_cobrado_q: '',
    anticipo_q: '',
    metodo_pago_cliente: 'transferencia',
    referencia_pago: '',
    tax_envio_usd: '0',
    pago_real_usd_manual: false,
    pago_real_usd: '',
    tasa_cambio_real: '7.85',
    comision_banco_q: '0',
    pago_neto_real_q_manual: false,
    pago_neto_real_q: '',
    tarjeta_usada: 'Visa BI',
    numero_orden_tienda: '',
    tracking_compra: '',
    estado: 'pendiente_compra',
    notas: '',
  };
}

export function Purchases() {
  const { user } = useAuth();
  const [purchases, setPurchases] = useState<CompraCliente[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStore, setFilterStore] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | EstadoCompra>('all');
  const [filterPeriod, setFilterPeriod] = useState<'all' | 'today' | '7d' | 'month'>('all');

  // Modal state (unified Create / Edit)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<CompraCliente | null>(null);
  const [form, setForm] = useState<PurchaseFormState>(createInitialForm());
  const [saving, setSaving] = useState(false);
  const [extractingItemId, setExtractingItemId] = useState<string | null>(null);

  // Client search inside modal
  const [clientQuery, setClientQuery] = useState('');
  const [clientResults, setClientResults] = useState<any[]>([]);
  const [searchingClients, setSearchingClients] = useState(false);
  const searchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    void loadPurchases();
  }, []);

  // Escape key & scroll lock for modal
  useEffect(() => {
    if (!modalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [modalOpen, saving]);

  async function loadPurchases() {
    setLoading(true);
    try {
      const list = await purchasesService.list();
      setPurchases(list);
    } catch (err: any) {
      console.error('Error cargando compras:', err);
      toast.error(err?.message || 'Error al cargar el listado de compras');
    } finally {
      setLoading(false);
    }
  }

  // Search clients in Supabase
  useEffect(() => {
    if (!modalOpen) return;
    const q = clientQuery.trim();
    if (q.length < 2) {
      setClientResults([]);
      return;
    }
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    searchTimerRef.current = window.setTimeout(async () => {
      setSearchingClients(true);
      try {
        const { data } = await supabase
          .from('clientes')
          .select('id, nombre, apellido, telefono, locker_id')
          .or(`nombre.ilike.%${q}%,apellido.ilike.%${q}%,locker_id.ilike.%${q}%,telefono.ilike.%${q}%`)
          .limit(6);
        setClientResults(data || []);
      } catch {
        setClientResults([]);
      } finally {
        setSearchingClients(false);
      }
    }, 250);
    return () => {
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    };
  }, [clientQuery, modalOpen]);

  // Filtered purchases
  const filteredPurchases = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const now = new Date();
    return purchases.filter((p) => {
      if (filterStatus !== 'all' && p.estado !== filterStatus) return false;
      if (filterStore !== 'all' && p.tienda.toLowerCase() !== filterStore.toLowerCase()) return false;

      if (filterPeriod !== 'all') {
        const d = new Date(p.created_at);
        if (filterPeriod === 'today' && !isToday(d)) return false;
        if (filterPeriod === '7d' && !isWithinInterval(d, { start: subDays(now, 7), end: now })) return false;
        if (filterPeriod === 'month' && d < startOfMonth(now)) return false;
      }

      if (!q) return true;
      return (
        p.numero_compra.toLowerCase().includes(q) ||
        p.cliente_nombre.toLowerCase().includes(q) ||
        (p.locker_id || '').toLowerCase().includes(q) ||
        (p.cliente_telefono || '').toLowerCase().includes(q) ||
        p.tienda.toLowerCase().includes(q) ||
        p.descripcion.toLowerCase().includes(q) ||
        (p.numero_orden_tienda || '').toLowerCase().includes(q) ||
        (p.tracking_compra || '').toLowerCase().includes(q) ||
        (p.tarjeta_usada || '').toLowerCase().includes(q)
      );
    });
  }, [purchases, searchTerm, filterStore, filterStatus, filterPeriod]);

  // KPI metrics (excluding cancelled orders from financial totals)
  const kpis = useMemo(() => {
    const active = filteredPurchases.filter((p) => p.estado !== 'cancelado');
    const pendientes = active.filter((p) => p.estado === 'pendiente_compra').length;
    const totalCobradoQ = active.reduce((s, p) => s + p.monto_cobrado_q, 0);
    const totalSaldoClienteQ = active.reduce((s, p) => s + p.saldo_cliente_q, 0);
    const totalPagoRealUsd = active.reduce((s, p) => s + p.pago_real_usd, 0);
    const totalPagoNetoRealQ = active.reduce((s, p) => s + p.pago_neto_real_q, 0);
    const totalGananciaNetaQ = active.reduce((s, p) => s + p.ganancia_neta_q, 0);
    const margenPct = totalCobradoQ > 0 ? (totalGananciaNetaQ / totalCobradoQ) * 100 : 0;

    return {
      totalCompras: filteredPurchases.length,
      pendientes,
      totalCobradoQ,
      totalSaldoClienteQ,
      totalPagoRealUsd,
      totalPagoNetoRealQ,
      totalGananciaNetaQ,
      margenPct,
    };
  }, [filteredPurchases]);

  // Computed live financials inside the modal form
  const formCalc = useMemo(() => {
    const costoProductosUsd = form.items.reduce(
      (sum, it) => sum + (Number(it.precio_usd) || 0) * Math.max(1, Number(it.cantidad) || 1),
      0
    );
    const taxEnvioUsd = Math.max(0, parseFloat(form.tax_envio_usd) || 0);
    const pagoRealUsd = form.pago_real_usd_manual
      ? Math.max(0, parseFloat(form.pago_real_usd) || 0)
      : Math.round((costoProductosUsd + taxEnvioUsd) * 100) / 100;

    const tasaReal = Math.max(0.01, parseFloat(form.tasa_cambio_real) || 7.85);
    const comisionBancoQ = Math.max(0, parseFloat(form.comision_banco_q) || 0);
    const pagoNetoRealQ = form.pago_neto_real_q_manual
      ? Math.max(0, parseFloat(form.pago_neto_real_q) || 0)
      : Math.round((pagoRealUsd * tasaReal + comisionBancoQ) * 100) / 100;

    const montoCobradoQ = Math.max(0, parseFloat(form.monto_cobrado_q) || 0);
    const anticipoQ = Math.max(0, parseFloat(form.anticipo_q) || 0);
    const saldoClienteQ = Math.max(0, Math.round((montoCobradoQ - anticipoQ) * 100) / 100);
    const gananciaNetaQ = Math.round((montoCobradoQ - pagoNetoRealQ) * 100) / 100;
    const margenPct = montoCobradoQ > 0 ? (gananciaNetaQ / montoCobradoQ) * 100 : 0;
    const sugeridoCobroQ = Math.round(costoProductosUsd * 8 * 1.15 * 100) / 100;

    return {
      costoProductosUsd,
      taxEnvioUsd,
      pagoRealUsd,
      tasaReal,
      comisionBancoQ,
      pagoNetoRealQ,
      montoCobradoQ,
      anticipoQ,
      saldoClienteQ,
      gananciaNetaQ,
      margenPct,
      sugeridoCobroQ,
    };
  }, [form]);

  const openCreateModal = () => {
    setEditingPurchase(null);
    setForm(createInitialForm());
    setClientQuery('');
    setClientResults([]);
    setModalOpen(true);
  };

  const openEditModal = (purchase: CompraCliente) => {
    setEditingPurchase(purchase);
    const items: CompraItem[] =
      purchase.items && purchase.items.length > 0
        ? purchase.items.map((it) => ({
            id: it.id || makeItemId(),
            nombre: it.nombre || '',
            enlace: it.enlace || '',
            cantidad: Math.max(1, Number(it.cantidad) || 1),
            precio_usd: Number(it.precio_usd) || 0,
          }))
        : [{ id: makeItemId(), nombre: purchase.descripcion, enlace: '', cantidad: 1, precio_usd: purchase.costo_productos_usd }];

    const sumItems = items.reduce((s, it) => s + it.precio_usd * it.cantidad, 0);
    const expectedUsd = Math.round((sumItems + purchase.tax_envio_usd) * 100) / 100;
    const usdWasManual = Math.abs(purchase.pago_real_usd - expectedUsd) > 0.02;

    const expectedNetoQ = Math.round((purchase.pago_real_usd * purchase.tasa_cambio_real + purchase.comision_banco_q) * 100) / 100;
    const netoWasManual = Math.abs(purchase.pago_neto_real_q - expectedNetoQ) > 0.05;

    setForm({
      cliente_id: purchase.cliente_id || null,
      cliente_nombre: purchase.cliente_nombre,
      cliente_telefono: purchase.cliente_telefono || '',
      locker_id: purchase.locker_id || '',
      tienda: purchase.tienda || 'Amazon',
      items,
      monto_cobrado_q: String(purchase.monto_cobrado_q),
      anticipo_q: String(purchase.anticipo_q),
      metodo_pago_cliente: purchase.metodo_pago_cliente || 'transferencia',
      referencia_pago: purchase.referencia_pago || '',
      tax_envio_usd: String(purchase.tax_envio_usd),
      pago_real_usd_manual: usdWasManual,
      pago_real_usd: String(purchase.pago_real_usd),
      tasa_cambio_real: String(purchase.tasa_cambio_real || 7.85),
      comision_banco_q: String(purchase.comision_banco_q),
      pago_neto_real_q_manual: netoWasManual,
      pago_neto_real_q: String(purchase.pago_neto_real_q),
      tarjeta_usada: purchase.tarjeta_usada || 'Visa BI',
      numero_orden_tienda: purchase.numero_orden_tienda || '',
      tracking_compra: purchase.tracking_compra || '',
      estado: purchase.estado,
      notas: purchase.notas || '',
    });
    setClientQuery('');
    setClientResults([]);
    setModalOpen(true);
  };

  const handleExtractItemLink = async (itemId: string, rawLink: string) => {
    const link = rawLink.trim();
    if (!link) {
      toast.error('Pega primero el enlace del producto');
      return;
    }
    setExtractingItemId(itemId);
    try {
      const res = await fetch('/api/extract-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: link }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo leer el enlace');

      setForm((prev) => ({
        ...prev,
        tienda: data.store && TIENDAS.includes(data.store) ? data.store : prev.tienda,
        items: prev.items.map((it) =>
          it.id === itemId
            ? {
                ...it,
                nombre: data.title || it.nombre,
                precio_usd: Number(data.priceUsd) > 0 ? Number(data.priceUsd) : it.precio_usd,
                enlace: data.resolvedUrl || link,
              }
            : it
        ),
      }));
      toast.success('Datos del producto leídos automáticamente');
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo extraer el producto del enlace');
    } finally {
      setExtractingItemId(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.cliente_nombre.trim()) {
      toast.error('Ingresa o selecciona el nombre del cliente.');
      return;
    }

    const cleanItems = form.items.filter((it) => it.nombre.trim().length > 0);
    if (cleanItems.length === 0) {
      toast.error('Agrega al menos un producto con descripción.');
      return;
    }

    const descripcion =
      cleanItems.length === 1
        ? cleanItems[0].nombre.trim()
        : `${cleanItems.length} productos: ${cleanItems.map((i) => i.nombre.trim()).join(', ')}`.slice(0, 220);

    setSaving(true);
    try {
      const payload = {
        cliente_id: form.cliente_id,
        cliente_nombre: form.cliente_nombre.trim(),
        cliente_telefono: form.cliente_telefono.trim() || null,
        locker_id: form.locker_id.trim() || null,
        tienda: form.tienda,
        descripcion,
        items: cleanItems,
        monto_cobrado_q: formCalc.montoCobradoQ,
        anticipo_q: formCalc.anticipoQ,
        metodo_pago_cliente: form.metodo_pago_cliente,
        referencia_pago: form.referencia_pago.trim() || null,
        costo_productos_usd: formCalc.costoProductosUsd,
        tax_envio_usd: formCalc.taxEnvioUsd,
        pago_real_usd: formCalc.pagoRealUsd,
        tasa_cambio_real: formCalc.tasaReal,
        comision_banco_q: formCalc.comisionBancoQ,
        pago_neto_real_q: formCalc.pagoNetoRealQ,
        tarjeta_usada: form.tarjeta_usada,
        numero_orden_tienda: form.numero_orden_tienda.trim() || null,
        tracking_compra: form.tracking_compra.trim() || null,
        estado: form.estado,
        fecha_compra: form.estado !== 'pendiente_compra' ? editingPurchase?.fecha_compra || new Date().toISOString() : null,
        notas: form.notas.trim() || null,
        creado_por: editingPurchase?.creado_por || user?.nombre || user?.email || 'Operador',
        sucursal_id: editingPurchase?.sucursal_id || user?.sucursal_id || null,
      };

      if (editingPurchase) {
        await purchasesService.update(editingPurchase.id, payload);
        toast.success(`Compra ${editingPurchase.numero_compra} actualizada`);
      } else {
        const created = await purchasesService.create(payload);
        toast.success(`Compra ${created.numero_compra} registrada`);
      }

      setModalOpen(false);
      await loadPurchases();
    } catch (err: any) {
      console.error('Error guardando compra:', err);
      toast.error(err?.message || 'Error al guardar la compra');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (purchase: CompraCliente) => {
    if (!window.confirm(`¿Eliminar la compra ${purchase.numero_compra} de ${purchase.cliente_nombre}?`)) {
      return;
    }
    try {
      await purchasesService.remove(purchase.id);
      toast.success(`Compra ${purchase.numero_compra} eliminada`);
      setPurchases((prev) => prev.filter((p) => p.id !== purchase.id));
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo eliminar la compra');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/25 shrink-0">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Compras y Pago Neto Real
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Registra compras de clientes, controla el pago neto real desembolsado en USD/Q y la ganancia neta.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => generatePurchasesReportPDF(filteredPurchases)}
            disabled={filteredPurchases.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 px-3.5 py-2.5 text-xs font-bold text-slate-700 shadow-xs transition cursor-pointer"
          >
            <FileText className="h-4 w-4 text-rose-500" />
            Reporte PDF
          </button>
          <button
            type="button"
            onClick={() => exportPurchasesExcel(filteredPurchases)}
            disabled={filteredPurchases.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 px-3.5 py-2.5 text-xs font-bold text-slate-700 shadow-xs transition cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => void loadPurchases()}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 p-2.5 text-slate-600 shadow-xs transition cursor-pointer"
            title="Actualizar listado"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:brightness-110 px-4 py-2.5 text-xs font-black text-white shadow-lg shadow-blue-600/25 transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Nueva Compra
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Compras Registradas
            </span>
            <span className="h-8 w-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
              <ShoppingBag className="h-4 w-4" />
            </span>
          </div>
          <p className="text-3xl font-black text-slate-900 mt-2">{kpis.totalCompras}</p>
          <p className="text-xs font-semibold text-amber-600 mt-1">
            {kpis.pendientes} pendiente{kpis.pendientes === 1 ? '' : 's'} de comprar
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-blue-200/70 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-blue-600">
              Total Cobrado (Clientes)
            </span>
            <span className="h-8 w-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">{fmtQ(kpis.totalCobradoQ)}</p>
          <p className="text-xs font-semibold text-slate-500 mt-1">
            Saldo por cobrar: <span className="text-amber-600 font-bold">{fmtQ(kpis.totalSaldoClienteQ)}</span>
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-indigo-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-indigo-600">
              Pago Neto Real
            </span>
            <span className="h-8 w-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <CreditCard className="h-4 w-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-indigo-700 mt-2">{fmtQ(kpis.totalPagoNetoRealQ)}</p>
          <p className="text-xs font-bold text-slate-500 mt-1">
            Desembolso real: <span className="text-slate-800">{fmtUsd(kpis.totalPagoRealUsd)} USD</span>
          </p>
        </div>

        <div
          className={`rounded-2xl bg-white border p-5 shadow-xs ${
            kpis.totalGananciaNetaQ >= 0 ? 'border-emerald-200/80' : 'border-rose-200/80'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[11px] font-black uppercase tracking-wider ${
                kpis.totalGananciaNetaQ >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              Ganancia Neta Real
            </span>
            <span
              className={`h-8 w-8 rounded-xl flex items-center justify-center ${
                kpis.totalGananciaNetaQ >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
              }`}
            >
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p
            className={`text-2xl sm:text-3xl font-black mt-2 ${
              kpis.totalGananciaNetaQ >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {fmtQ(kpis.totalGananciaNetaQ)}
          </p>
          <p className="text-xs font-semibold text-slate-500 mt-1">
            Margen neto real: <span className="font-bold text-slate-700">{kpis.margenPct.toFixed(1)}%</span>
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 shadow-xs flex flex-col lg:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por cliente, casillero, No. compra, producto, orden, tracking o tarjeta..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white pl-10 pr-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 outline-none focus:border-blue-500 transition"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={filterStore}
            onChange={(e) => setFilterStore(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="all">Todas las Tiendas</option>
            {TIENDAS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'all' | EstadoCompra)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="all">Todos los Estados</option>
            {(Object.keys(STATUS_META) as EstadoCompra[]).map((st) => (
              <option key={st} value={st}>
                {STATUS_META[st].label}
              </option>
            ))}
          </select>

          <select
            value={filterPeriod}
            onChange={(e) => setFilterPeriod(e.target.value as 'all' | 'today' | '7d' | 'month')}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="all">Todo el Historial</option>
            <option value="today">Hoy</option>
            <option value="7d">Últimos 7 días</option>
            <option value="month">Este mes</option>
          </select>
        </div>
      </div>

      {/* Purchases Table */}
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center">
            <Loader2 className="h-8 w-8 text-blue-600 animate-spin mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-500">Cargando compras...</p>
          </div>
        ) : filteredPurchases.length === 0 ? (
          <div className="py-16 px-4 text-center">
            <div className="h-14 w-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
              <ShoppingBag className="h-7 w-7" />
            </div>
            <h3 className="text-base font-black text-slate-800">No hay compras registradas</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Registra tu primera compra para controlar el cobro al cliente, el pago neto real en USD/Q y la ganancia neta.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-xs font-black text-white shadow-md transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Registrar Primera Compra
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3.5">Compra / Fecha</th>
                  <th className="px-4 py-3.5">Cliente</th>
                  <th className="px-4 py-3.5">Tienda / Productos</th>
                  <th className="px-4 py-3.5 text-right">Cobrado Cliente</th>
                  <th className="px-4 py-3.5 text-right">Pago Neto Real</th>
                  <th className="px-4 py-3.5 text-right">Ganancia Neta</th>
                  <th className="px-4 py-3.5">Estado / Tracking</th>
                  <th className="px-4 py-3.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredPurchases.map((p) => {
                  const meta = STATUS_META[p.estado] || STATUS_META.pendiente_compra;
                  const StatusIcon = meta.icon;
                  const margin = p.monto_cobrado_q > 0 ? (p.ganancia_neta_q / p.monto_cobrado_q) * 100 : 0;

                  return (
                    <tr
                      key={p.id}
                      onClick={() => openEditModal(p)}
                      className="hover:bg-blue-50/40 transition cursor-pointer"
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-mono text-xs font-black text-slate-900">{p.numero_compra}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {format(new Date(p.created_at), 'dd MMM yyyy', { locale: es })}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900 text-xs">{p.cliente_nombre}</div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                          {p.locker_id && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                              {p.locker_id}
                            </span>
                          )}
                          {p.cliente_telefono && <span>{p.cliente_telefono}</span>}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 max-w-[260px]">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="rounded-md bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-black text-blue-700">
                            {p.tienda}
                          </span>
                          {p.items && p.items.length > 1 && (
                            <span className="rounded-md bg-purple-50 border border-purple-200 px-1.5 py-0.5 text-[10px] font-bold text-purple-700">
                              {p.items.length} ítems
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-slate-800 line-clamp-2">{p.descripcion}</p>
                        {p.numero_orden_tienda && (
                          <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                            Orden: {p.numero_orden_tienda}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="font-extrabold text-xs text-slate-900">{fmtQ(p.monto_cobrado_q)}</div>
                        {p.saldo_cliente_q > 0 ? (
                          <div className="text-[10px] font-bold text-amber-600 mt-0.5">
                            Saldo: {fmtQ(p.saldo_cliente_q)}
                          </div>
                        ) : (
                          <div className="text-[10px] font-bold text-emerald-600 mt-0.5">Pagado 100%</div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="font-black text-xs text-indigo-700">{fmtQ(p.pago_neto_real_q)}</div>
                        <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
                          {fmtUsd(p.pago_real_usd)} @ {p.tasa_cambio_real.toFixed(2)}
                        </div>
                        {p.tarjeta_usada && (
                          <div className="text-[10px] text-slate-400">{p.tarjeta_usada}</div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div
                          className={`font-black text-xs ${
                            p.ganancia_neta_q >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {p.ganancia_neta_q >= 0 ? '+' : ''}
                          {fmtQ(p.ganancia_neta_q)}
                        </div>
                        <div className="text-[10px] font-bold text-slate-400 mt-0.5">
                          {margin.toFixed(1)}% margen
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${meta.bg} ${meta.text} ${meta.border}`}
                        >
                          <StatusIcon className="h-3 w-3" />
                          {meta.label}
                        </span>
                        {p.tracking_compra && (
                          <div className="text-[10px] font-mono text-slate-500 mt-1 truncate max-w-[140px]">
                            TRK: {p.tracking_compra}
                          </div>
                        )}
                      </td>

                      <td
                        className="px-4 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                            title="Editar / Registrar Pago Neto Real"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(p)}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Eliminar compra"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Purchase Modal (Portal-mounted to fit full viewport cleanly) */}
      {modalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
            onClick={() => !saving && setModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-5xl max-h-[calc(100dvh-1.5rem)] bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
            >
              {/* Modal Header */}
              <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-slate-900 to-blue-950 text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-white/15 flex items-center justify-center">
                    <ShoppingBag className="h-5 w-5 text-sky-300" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-black">
                      {editingPurchase
                        ? `Editar Compra ${editingPurchase.numero_compra}`
                        : 'Registrar Nueva Compra'}
                    </h2>
                    <p className="text-[11px] text-blue-200/80">
                      Registra el cobro al cliente y el pago neto real desembolsado en la tienda
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !saving && setModalOpen(false)}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Scrollable Form Body */}
              <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                {/* 1. Cliente & Tienda */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5 text-blue-600" />
                        Datos del Cliente
                      </span>
                    </div>

                    {/* Quick Search existing client */}
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={clientQuery}
                        onChange={(e) => setClientQuery(e.target.value)}
                        placeholder="Buscar cliente registrado por nombre, casillero o teléfono..."
                        className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
                      />
                      {searchingClients && (
                        <Loader2 className="h-3.5 w-3.5 text-blue-500 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                      )}
                      {clientResults.length > 0 && (
                        <div className="absolute left-0 right-0 top-full mt-1 rounded-xl border border-slate-200 bg-white shadow-xl z-20 max-h-44 overflow-y-auto">
                          {clientResults.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setForm((prev) => ({
                                  ...prev,
                                  cliente_id: c.id,
                                  cliente_nombre: `${c.nombre || ''} ${c.apellido || ''}`.trim(),
                                  cliente_telefono: c.telefono || '',
                                  locker_id: c.locker_id || '',
                                }));
                                setClientQuery('');
                                setClientResults([]);
                              }}
                              className="w-full px-3 py-2 text-left hover:bg-blue-50 flex items-center justify-between text-xs border-b border-slate-100 last:border-0 cursor-pointer"
                            >
                              <span className="font-bold text-slate-800">
                                {c.nombre} {c.apellido}
                              </span>
                              <span className="font-mono text-[11px] font-bold text-blue-600">
                                {c.locker_id || c.telefono || ''}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-1">
                        <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                          Nombre Cliente *
                        </label>
                        <input
                          type="text"
                          required
                          value={form.cliente_nombre}
                          onChange={(e) => setForm({ ...form, cliente_nombre: e.target.value })}
                          placeholder="Ej. María López"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                          Casillero
                        </label>
                        <input
                          type="text"
                          value={form.locker_id}
                          onChange={(e) => setForm({ ...form, locker_id: e.target.value })}
                          placeholder="YBG-1234"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-800 outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                          Teléfono
                        </label>
                        <input
                          type="text"
                          value={form.cliente_telefono}
                          onChange={(e) => setForm({ ...form, cliente_telefono: e.target.value })}
                          placeholder="5555-5555"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Store & Logistics Quick Info */}
                  <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <Truck className="h-3.5 w-3.5 text-indigo-600" />
                      Tienda y Estado
                    </span>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Tienda</label>
                        <select
                          value={form.tienda}
                          onChange={(e) => setForm({ ...form, tienda: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                        >
                          {TIENDAS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Estado</label>
                        <select
                          value={form.estado}
                          onChange={(e) => setForm({ ...form, estado: e.target.value as EstadoCompra })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                        >
                          {(Object.keys(STATUS_META) as EstadoCompra[]).map((st) => (
                            <option key={st} value={st}>
                              {STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                          No. Orden Tienda
                        </label>
                        <input
                          type="text"
                          value={form.numero_orden_tienda}
                          onChange={(e) => setForm({ ...form, numero_orden_tienda: e.target.value })}
                          placeholder="114-5678901-..."
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-800 outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                          Tracking
                        </label>
                        <input
                          type="text"
                          value={form.tracking_compra}
                          onChange={(e) => setForm({ ...form, tracking_compra: e.target.value })}
                          placeholder="1Z999AA1..."
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-800 outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Productos de la Compra */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <Package className="h-3.5 w-3.5 text-blue-600" />
                      Productos ({form.items.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, items: [...prev.items, emptyItem()] }))}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 px-3 py-1.5 text-xs font-bold transition cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Agregar Producto
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {form.items.map((item, idx) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                          <div className="sm:col-span-6">
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              Producto #{idx + 1} *
                            </label>
                            <input
                              type="text"
                              value={item.nombre}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  items: prev.items.map((it) =>
                                    it.id === item.id ? { ...it, nombre: e.target.value } : it
                                  ),
                                }))
                              }
                              placeholder="Nombre / talla / color del artículo"
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-500"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              Cant.
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={item.cantidad}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  items: prev.items.map((it) =>
                                    it.id === item.id
                                      ? { ...it, cantidad: Math.max(1, parseInt(e.target.value, 10) || 1) }
                                      : it
                                  ),
                                }))
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              Precio Unit. (USD)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={item.precio_usd || ''}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  items: prev.items.map((it) =>
                                    it.id === item.id
                                      ? { ...it, precio_usd: Math.max(0, parseFloat(e.target.value) || 0) }
                                      : it
                                  ),
                                }))
                              }
                              placeholder="0.00"
                              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-emerald-700 outline-none focus:border-blue-500"
                            />
                          </div>

                          <div className="sm:col-span-1 flex justify-end">
                            {form.items.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setForm((prev) => ({
                                    ...prev,
                                    items: prev.items.filter((it) => it.id !== item.id),
                                  }))
                                }
                                className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                title="Quitar producto"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Optional URL + Auto-Extract */}
                        <div className="flex flex-col sm:flex-row gap-2">
                          <div className="relative flex-1">
                            <Link2 className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="url"
                              value={item.enlace || ''}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  items: prev.items.map((it) =>
                                    it.id === item.id ? { ...it, enlace: e.target.value } : it
                                  ),
                                }))
                              }
                              placeholder="Enlace del producto (opcional — pega y presiona Leer Link)"
                              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-8 py-1.5 text-[11px] text-slate-600 outline-none focus:border-blue-500"
                            />
                            {item.enlace && (
                              <a
                                href={item.enlace}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-500 hover:text-blue-700"
                                title="Abrir enlace"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={!item.enlace?.trim() || extractingItemId === item.id}
                            onClick={() => void handleExtractItemLink(item.id, item.enlace || '')}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 hover:bg-blue-700 disabled:opacity-40 px-3 py-1.5 text-[11px] font-bold text-white transition cursor-pointer shrink-0"
                          >
                            {extractingItemId === item.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                            )}
                            Leer Link
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. Financial Comparison: Cobro Cliente vs Pago Neto Real */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Left: Cobro al Cliente */}
                  <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-blue-800 flex items-center gap-1.5">
                        <Wallet className="h-4 w-4 text-blue-600" />
                        Cobro al Cliente (Q)
                      </span>
                      {formCalc.costoProductosUsd > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              monto_cobrado_q: String(formCalc.sugeridoCobroQ),
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 text-[10px] font-bold transition cursor-pointer"
                        >
                          <Calculator className="h-3 w-3" />
                          Sugerir {fmtQ(formCalc.sugeridoCobroQ)}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                          Total Cobrado (Q) *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          required
                          value={form.monto_cobrado_q}
                          onChange={(e) => setForm({ ...form, monto_cobrado_q: e.target.value })}
                          placeholder="0.00"
                          className="w-full rounded-xl border border-blue-200 bg-white px-3 py-2 text-sm font-black text-slate-900 outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[10px] font-black uppercase text-slate-600">
                            Anticipo (Q)
                          </label>
                          {formCalc.montoCobradoQ > 0 && (
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setForm((prev) => ({
                                    ...prev,
                                    anticipo_q: String(Math.round(formCalc.montoCobradoQ * 50) / 100),
                                  }))
                                }
                                className="text-[9px] font-black text-blue-600 hover:underline cursor-pointer"
                              >
                                50%
                              </button>
                              <span className="text-[9px] text-slate-300">|</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setForm((prev) => ({
                                    ...prev,
                                    anticipo_q: String(formCalc.montoCobradoQ),
                                  }))
                                }
                                className="text-[9px] font-black text-emerald-600 hover:underline cursor-pointer"
                              >
                                100%
                              </button>
                            </div>
                          )}
                        </div>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={form.anticipo_q}
                          onChange={(e) => setForm({ ...form, anticipo_q: e.target.value })}
                          placeholder="0.00"
                          className="w-full rounded-xl border border-blue-200 bg-white px-3 py-2 text-sm font-black text-emerald-700 outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                          Método de Pago
                        </label>
                        <select
                          value={form.metodo_pago_cliente}
                          onChange={(e) => setForm({ ...form, metodo_pago_cliente: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                        >
                          {METODOS_PAGO.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                          Referencia / Boleta
                        </label>
                        <input
                          type="text"
                          value={form.referencia_pago}
                          onChange={(e) => setForm({ ...form, referencia_pago: e.target.value })}
                          placeholder="No. autorización"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div className="rounded-xl bg-white border border-blue-100 px-3.5 py-2 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-500">Saldo pendiente cliente:</span>
                      <span className={`font-black ${formCalc.saldoClienteQ > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                        {fmtQ(formCalc.saldoClienteQ)}
                      </span>
                    </div>
                  </div>

                  {/* Right: Pago Neto / Real Desembolsado */}
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-indigo-800 flex items-center gap-1.5">
                        <DollarSign className="h-4 w-4 text-indigo-600" />
                        Pago Neto / Real de la Compra
                      </span>
                      <span className="text-[11px] font-bold text-indigo-600">
                        Productos: {fmtUsd(formCalc.costoProductosUsd)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                          Tax + Envío Tienda (USD)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={form.tax_envio_usd}
                          onChange={(e) => setForm({ ...form, tax_envio_usd: e.target.value })}
                          placeholder="0.00"
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[10px] font-black uppercase text-slate-600">
                            Pago Real (USD)
                          </label>
                          <label className="inline-flex items-center gap-1 text-[9px] font-bold text-indigo-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={form.pago_real_usd_manual}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  pago_real_usd_manual: e.target.checked,
                                  pago_real_usd: String(formCalc.pagoRealUsd),
                                })
                              }
                            />
                            Manual
                          </label>
                        </div>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          readOnly={!form.pago_real_usd_manual}
                          value={form.pago_real_usd_manual ? form.pago_real_usd : formCalc.pagoRealUsd}
                          onChange={(e) => setForm({ ...form, pago_real_usd: e.target.value })}
                          className={`w-full rounded-xl border px-3 py-2 text-sm font-black outline-none ${
                            form.pago_real_usd_manual
                              ? 'border-indigo-400 bg-white text-indigo-800'
                              : 'border-slate-200 bg-slate-100/80 text-slate-700'
                          }`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                          Tasa Real
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={1}
                          value={form.tasa_cambio_real}
                          onChange={(e) => setForm({ ...form, tasa_cambio_real: e.target.value })}
                          className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                          Comisión (Q)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={form.comision_banco_q}
                          onChange={(e) => setForm({ ...form, comision_banco_q: e.target.value })}
                          className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                          Tarjeta / Cuenta
                        </label>
                        <select
                          value={form.tarjeta_usada}
                          onChange={(e) => setForm({ ...form, tarjeta_usada: e.target.value })}
                          className="w-full rounded-xl border border-indigo-200 bg-white px-2 py-2 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500"
                        >
                          {TARJETAS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-black uppercase text-indigo-800">
                          Pago Neto Real Desembolsado (Q)
                        </label>
                        <label className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.pago_neto_real_q_manual}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                pago_neto_real_q_manual: e.target.checked,
                                pago_neto_real_q: String(formCalc.pagoNetoRealQ),
                              })
                            }
                          />
                          Ingresar débito exacto del banco
                        </label>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        readOnly={!form.pago_neto_real_q_manual}
                        value={form.pago_neto_real_q_manual ? form.pago_neto_real_q : formCalc.pagoNetoRealQ}
                        onChange={(e) => setForm({ ...form, pago_neto_real_q: e.target.value })}
                        className={`w-full rounded-xl border px-3 py-2.5 text-base font-black outline-none ${
                          form.pago_neto_real_q_manual
                            ? 'border-indigo-500 bg-white text-indigo-700 ring-2 ring-indigo-500/15'
                            : 'border-indigo-200 bg-white/90 text-indigo-700'
                        }`}
                      />
                    </div>
                  </div>
                </div>

                {/* Live Financial Summary Banner */}
                <div className="rounded-2xl bg-slate-900 text-white p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                      Cobrado al Cliente
                    </span>
                    <span className="text-lg font-black text-white">{fmtQ(formCalc.montoCobradoQ)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-sky-300 block">
                      Pago Neto Real ({fmtUsd(formCalc.pagoRealUsd)})
                    </span>
                    <span className="text-lg font-black text-sky-300">{fmtQ(formCalc.pagoNetoRealQ)}</span>
                  </div>
                  <div className="sm:text-right">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                      Ganancia Neta Real ({formCalc.margenPct.toFixed(1)}%)
                    </span>
                    <span
                      className={`text-xl font-black ${
                        formCalc.gananciaNetaQ >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formCalc.gananciaNetaQ >= 0 ? '+' : ''}
                      {fmtQ(formCalc.gananciaNetaQ)}
                    </span>
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                    Notas / Observaciones
                  </label>
                  <textarea
                    rows={2}
                    value={form.notas}
                    onChange={(e) => setForm({ ...form, notas: e.target.value })}
                    placeholder="Detalles de cupón, talla, confirmación de banco, etc."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
                  />
                </div>

                {/* Footer Actions */}
                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setModalOpen(false)}
                    className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-600 transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:brightness-110 disabled:opacity-50 px-6 py-2.5 text-xs font-black text-white shadow-lg shadow-blue-600/25 transition cursor-pointer"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {editingPurchase ? 'Guardar Cambios' : 'Registrar Compra'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
