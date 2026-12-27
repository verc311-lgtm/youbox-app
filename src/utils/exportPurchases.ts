import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { CompraCliente, EstadoCompra } from '../services/purchasesService';

const STATUS_LABELS: Record<EstadoCompra, string> = {
  pendiente_compra: 'Pendiente de Compra',
  comprado: 'Comprado',
  en_transito: 'En Tránsito',
  en_bodega: 'En Bodega',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

export function exportPurchasesExcel(purchases: CompraCliente[]) {
  const active = purchases.filter((p) => p.estado !== 'cancelado');

  const rows = purchases.map((p) => ({
    'No. Compra': p.numero_compra,
    Fecha: format(new Date(p.created_at), 'dd/MM/yyyy HH:mm'),
    Cliente: p.cliente_nombre,
    Casillero: p.locker_id || '',
    Teléfono: p.cliente_telefono || '',
    Tienda: p.tienda,
    Descripción: p.descripcion,
    'Cobrado Cliente (Q)': p.monto_cobrado_q,
    'Anticipo Recibido (Q)': p.anticipo_q,
    'Saldo Cliente (Q)': p.saldo_cliente_q,
    'Productos (USD)': p.costo_productos_usd,
    'Tax / Envío Tienda (USD)': p.tax_envio_usd,
    'Pago Real (USD)': p.pago_real_usd,
    'Tasa Cambio Real': p.tasa_cambio_real,
    'Comisión Banco (Q)': p.comision_banco_q,
    'Pago Neto Real (Q)': p.pago_neto_real_q,
    'Ganancia Neta (Q)': p.ganancia_neta_q,
    'Tarjeta / Cuenta': p.tarjeta_usada || '',
    'No. Orden Tienda': p.numero_orden_tienda || '',
    Tracking: p.tracking_compra || '',
    Estado: STATUS_LABELS[p.estado] || p.estado,
    Notas: p.notas || '',
  }));

  const totalsRow = {
    'No. Compra': 'TOTALES (Activas)',
    Fecha: `${active.length} compras`,
    Cliente: '',
    Casillero: '',
    Teléfono: '',
    Tienda: '',
    Descripción: '',
    'Cobrado Cliente (Q)': active.reduce((s, p) => s + p.monto_cobrado_q, 0),
    'Anticipo Recibido (Q)': active.reduce((s, p) => s + p.anticipo_q, 0),
    'Saldo Cliente (Q)': active.reduce((s, p) => s + p.saldo_cliente_q, 0),
    'Productos (USD)': active.reduce((s, p) => s + p.costo_productos_usd, 0),
    'Tax / Envío Tienda (USD)': active.reduce((s, p) => s + p.tax_envio_usd, 0),
    'Pago Real (USD)': active.reduce((s, p) => s + p.pago_real_usd, 0),
    'Tasa Cambio Real': '',
    'Comisión Banco (Q)': active.reduce((s, p) => s + p.comision_banco_q, 0),
    'Pago Neto Real (Q)': active.reduce((s, p) => s + p.pago_neto_real_q, 0),
    'Ganancia Neta (Q)': active.reduce((s, p) => s + p.ganancia_neta_q, 0),
    'Tarjeta / Cuenta': '',
    'No. Orden Tienda': '',
    Tracking: '',
    Estado: '',
    Notas: '',
  };

  const ws = XLSX.utils.json_to_sheet([...rows, totalsRow]);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 16 },
    { wch: 22 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 34 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 15 },
    { wch: 20 },
    { wch: 16 },
    { wch: 15 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
    { wch: 22 },
    { wch: 18 },
    { wch: 28 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Compras y Pago Neto');
  const dateStr = format(new Date(), 'yyyy-MM-dd');
  XLSX.writeFile(wb, `Reporte_Compras_PagoNeto_${dateStr}.xlsx`);
}

export function generatePurchasesReportPDF(purchases: CompraCliente[]) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();

  const active = purchases.filter((p) => p.estado !== 'cancelado');
  const totalCobrado = active.reduce((s, p) => s + p.monto_cobrado_q, 0);
  const totalPagoRealUsd = active.reduce((s, p) => s + p.pago_real_usd, 0);
  const totalPagoNetoQ = active.reduce((s, p) => s + p.pago_neto_real_q, 0);
  const totalGananciaQ = active.reduce((s, p) => s + p.ganancia_neta_q, 0);

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, W, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('YOUBOX GT — REPORTE DE COMPRAS Y PAGO NETO REAL', 12, 11);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Generado el ${format(new Date(), "dd 'de' MMMM yyyy, HH:mm", { locale: es })}  •  ${active.length} compras activas`,
    12,
    18
  );

  // Summary KPI Strip
  const kpis = [
    { label: 'TOTAL COBRADO (Q)', value: `Q ${totalCobrado.toLocaleString('es-GT', { minimumFractionDigits: 2 })}` },
    { label: 'PAGO REAL (USD)', value: `$ ${totalPagoRealUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}` },
    { label: 'PAGO NETO REAL (Q)', value: `Q ${totalPagoNetoQ.toLocaleString('es-GT', { minimumFractionDigits: 2 })}` },
    { label: 'GANANCIA NETA (Q)', value: `Q ${totalGananciaQ.toLocaleString('es-GT', { minimumFractionDigits: 2 })}` },
  ];

  const cardW = (W - 24 - 12) / 4;
  kpis.forEach((k, idx) => {
    const x = 12 + idx * (cardW + 4);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, 29, cardW, 16, 2, 2, 'FD');
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x + 4, 35);
    doc.setFontSize(11);
    doc.setTextColor(idx === 3 ? (totalGananciaQ >= 0 ? 5 : 185) : 15, idx === 3 ? (totalGananciaQ >= 0 ? 150 : 28) : 23, idx === 3 ? (totalGananciaQ >= 0 ? 105 : 28) : 42);
    doc.text(k.value, x + 4, 42);
  });

  // Table
  autoTable(doc, {
    startY: 50,
    head: [[
      'No. Compra',
      'Fecha',
      'Cliente',
      'Tienda / Producto',
      'Cobrado (Q)',
      'Pago Real (USD)',
      'Pago Neto Real (Q)',
      'Ganancia Neta (Q)',
      'Tarjeta',
      'Estado',
    ]],
    body: purchases.map((p) => [
      p.numero_compra,
      format(new Date(p.created_at), 'dd/MM/yy'),
      `${p.cliente_nombre}${p.locker_id ? `\n${p.locker_id}` : ''}`,
      `${p.tienda}\n${p.descripcion.slice(0, 48)}`,
      `Q ${p.monto_cobrado_q.toFixed(2)}`,
      `$ ${p.pago_real_usd.toFixed(2)}`,
      `Q ${p.pago_neto_real_q.toFixed(2)}`,
      `Q ${p.ganancia_neta_q.toFixed(2)}`,
      p.tarjeta_usada || '—',
      STATUS_LABELS[p.estado] || p.estado,
    ]),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 12, right: 12, bottom: 14 },
    didDrawPage: () => {
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text('YouBox GT — Control de Compras y Pago Neto Real', 12, H - 6);
    },
  });

  const dateStr = format(new Date(), 'yyyy-MM-dd');
  doc.save(`Reporte_Compras_PagoNeto_${dateStr}.pdf`);
}
