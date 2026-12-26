import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
    X,
    Upload,
    FileUp,
    AlertCircle,
    CheckCircle2,
    Loader2,
    FileText,
    ExternalLink,
    ShieldCheck,
    Check,
    Plus,
    Trash2,
    Package,
    Copy,
    Paperclip,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { SignaturePad } from './SignaturePad';
import { format } from 'date-fns';

interface PreAlertModalProps {
    isOpen: boolean;
    onClose: () => void;
}

interface PreAlertDraftItem {
    id: string;
    tracking: string;
    bodegaId: string;
    valorFactura: string;
    file: File | null;
    conSeguro: boolean;
}

const createEmptyItem = (defaultBodegaId = ''): PreAlertDraftItem => ({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    tracking: '',
    bodegaId: defaultBodegaId,
    valorFactura: '',
    file: null,
    conSeguro: false,
});

const CLAUSES = [
    {
        num: '1',
        title: 'DATOS DE LA PREALERTA',
        text: 'Declaro que la información proporcionada para identificar el paquete es correcta, completa y corresponde a la mercancía enviada. Autorizo a YOUBOXGT a registrar estos datos para gestionar el servicio.'
    },
    {
        num: '2',
        title: 'COBERTURA SELECCIONADA',
        text: 'La cobertura total es opcional y tiene un costo del 5% del valor declarado. Si no la contrato, cualquier compensación por pérdida, cuando corresponda, tendrá un máximo de USD 50, siempre que el paquete haya sido prealertado y de acuerdo con los términos vigentes del servicio.'
    },
    {
        num: '3',
        title: 'RESPONSABILIDAD EN ENVÍOS SIN COBERTURA TOTAL',
        text: 'Reconozco que el transporte y los trámites aduaneros pueden estar sujetos a pérdida, retención, decomiso o incidentes. Al elegir una modalidad sin cobertura total, acepto los límites de responsabilidad establecidos.'
    },
    {
        num: '4',
        title: 'TRÁNSITO POR ADUANAS Y REVISIONES',
        text: 'El cliente reconoce que, durante su traslado, el paquete puede pasar por una o varias aduanas, puestos fronterizos o centros de inspección en el país de origen, tránsito o destino. Las autoridades podrán abrir, revisar, retener, reclasificar o solicitar documentación adicional. YOUBOXGT no controla estos procedimientos ni sus tiempos y no responderá por atrasos, inspecciones, retenciones o decomisos.\n\nLa retención o el decomiso no se considerará pérdida y no estará cubierto por el seguro.'
    },
    {
        num: '5',
        title: 'CONDICIÓN FÍSICA DE LA MERCANCÍA',
        text: 'YOUBOXGT no será responsable por defectos de fábrica, golpes, roturas, rayones, derrames, faltantes del proveedor, embalaje inadecuado ni daños derivados de revisiones o manipulaciones aduaneras.'
    },
    {
        num: '6',
        title: 'MERCANCÍA NO ADMITIDA',
        text: 'Declaro conocer que no se aceptan armas, municiones, explosivos, sustancias ilícitas, productos inflamables, corrosivos o químicos peligrosos, cigarrillos, vapeadores, bebidas alcohólicas, medicamentos controlados, dinero en efectivo, animales, perecederos que requieran refrigeración ni artículos prohibidos por la ley.\n\nRESPONSABILIDAD POR ARTÍCULOS PROHIBIDOS O RESTRINGIDOS:\nSi el paquete contiene mercancía prohibida o restringida y, por esta causa, es retenido, decomisado, confiscado, destruido o devuelto por la aduana o cualquier autoridad competente, YOUBOXGT no asumirá responsabilidad por el paquete, el valor de la mercancía ni los gastos ocasionados. No procederá ningún reembolso o compensación.\n\nEl cliente asume las consecuencias derivadas del envío de mercancía prohibida o restringida.'
    },
    {
        num: '7',
        title: 'CONFIRMACIÓN DEL CLIENTE',
        text: 'Con mi firma confirmo que leí, comprendí y acepto estas condiciones, y que la información consignada es verdadera.\n\nACEPTO LAS CONDICIONES OPERATIVAS Y DE COBERTURA DE YOUBOXGT.'
    }
];

async function generateConstanciaPDF(
    user: any,
    tracking: string,
    valorFactura: string,
    conSeguro: boolean,
    signature: string
): Promise<Blob> {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'letter'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 14;
    const contentWidth = pageWidth - (margin * 2);
    let y = 11;

    // Header: YOUBOXGT
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(30, 64, 175);
    doc.text('YOUBOXGT', pageWidth / 2, y, { align: 'center' });
    y += 5.5;

    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('CONSTANCIA DE PREALERTA', pageWidth / 2, y, { align: 'center' });
    y += 4;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text('REGISTRO DEL ENVÍO • COBERTURA • ACEPTACIÓN DE CONDICIONES', pageWidth / 2, y, { align: 'center' });
    y += 4.5;

    // Line
    doc.setDrawColor(30, 64, 175);
    doc.setLineWidth(0.6);
    doc.line(margin, y, pageWidth - margin, y);
    y += 3.5;

    // DATOS DEL ENVÍO
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(margin, y, contentWidth, 26, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 64, 175);
    doc.text('DATOS DEL ENVÍO', margin + 3.5, y + 4.5);

    doc.setFontSize(7.2);
    doc.setTextColor(15, 23, 42);

    const fechaStr = format(new Date(), 'dd/MM/yyyy HH:mm');
    const col1X = margin + 3.5;
    const col2X = margin + (contentWidth / 2) + 2;

    // Row 1
    doc.setFont('helvetica', 'bold');
    doc.text('Nombre del cliente:', col1X, y + 9.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`${user?.nombre || ''} ${user?.apellido || ''}`.trim() || 'N/A', col1X + 28, y + 9.5);

    doc.setFont('helvetica', 'bold');
    doc.text('Código YBG:', col2X, y + 9.5);
    doc.setFont('helvetica', 'normal');
    doc.text(user?.locker_id || 'N/A', col2X + 20, y + 9.5);

    // Row 2
    doc.setFont('helvetica', 'bold');
    doc.text('Fecha de prealerta:', col1X, y + 14.5);
    doc.setFont('helvetica', 'normal');
    doc.text(fechaStr, col1X + 28, y + 14.5);

    doc.setFont('helvetica', 'bold');
    doc.text('Valor declarado:', col2X, y + 14.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`$${Number(valorFactura || 0).toFixed(2)} USD`, col2X + 24, y + 14.5);

    // Row 3
    doc.setFont('helvetica', 'bold');
    doc.text('Número de tracking:', col1X, y + 19.5);
    doc.setFont('helvetica', 'normal');
    doc.text(tracking.toUpperCase(), col1X + 28, y + 19.5);

    doc.setFont('helvetica', 'bold');
    doc.text('Contenido declarado:', col2X, y + 19.5);
    doc.setFont('helvetica', 'normal');
    doc.text('Mercancía declarada en factura', col2X + 30, y + 19.5);

    // Row 4 - Cobertura
    doc.setFont('helvetica', 'bold');
    doc.text('Cobertura:', col1X, y + 24.5);
    doc.setFont('helvetica', 'normal');
    const optBasica = !conSeguro ? '[ X ] Básica USD 50' : '[   ] Básica USD 50';
    const optTotal = conSeguro ? '[ X ] Total 5% (Con Seguro)' : '[   ] Total 5% (Con Seguro)';
    doc.text(`${optBasica}        ${optTotal}`, col1X + 17, y + 24.5);

    y += 29.5;

    // Intro text
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.2);
    doc.setTextColor(51, 65, 85);
    const introText = 'Por medio de este documento, el cliente confirma que ha solicitado el traslado de su paquete con YOUBOXGT y declara que conoce y acepta las condiciones siguientes:';
    const splitIntro = doc.splitTextToSize(introText, contentWidth);
    doc.text(splitIntro, margin, y);
    y += (splitIntro.length * 3.1) + 2;

    // Clauses 1 to 7
    for (const c of CLAUSES) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(15, 23, 42);
        doc.text(`${c.num}. ${c.title}`, margin, y);
        y += 3.2;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.6);
        doc.setTextColor(51, 65, 85);
        const splitBody = doc.splitTextToSize(c.text, contentWidth);
        doc.text(splitBody, margin, y);
        y += (splitBody.length * 2.65) + 1.8;
    }

    // Line before signature
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(margin, y, pageWidth - margin, y);
    y += 3.5;

    // Signature Block
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(30, 64, 175);
    doc.text('FIRMA / NOMBRE DE ACEPTACIÓN DEL CLIENTE', margin, y);
    y += 3.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(15, 23, 42);
    doc.text(`Nombre: ${user?.nombre || ''} ${user?.apellido || ''}`.trim() + `   •   Casillero: ${user?.locker_id || 'N/A'}   •   Fecha: ${fechaStr}`, margin, y);
    y += 3.5;
    doc.text('Firma digital registrada:', margin, y);
    y += 1.5;

    if (signature) {
        doc.addImage(signature, 'PNG', margin, y, 48, 15);
        y += 16.5;
    } else {
        y += 8;
    }

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.2);
    doc.setTextColor(100, 116, 139);
    doc.text('Documento firmado electrónicamente conforme a los términos de servicio de YOUBOXGT.', margin, y);

    return doc.output('blob');
}

function formatFileSize(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isAcceptedInvoiceFile(file: File) {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    return ['jpg', 'jpeg', 'png', 'pdf'].includes(ext) ||
        ['image/jpeg', 'image/png', 'application/pdf'].includes(file.type);
}

export function PreAlertModal({ isOpen, onClose }: PreAlertModalProps) {
    const { user } = useAuth();
    const [bodegas, setBodegas] = useState<{ id: string; nombre: string }[]>([]);
    const [items, setItems] = useState<PreAlertDraftItem[]>(() => [createEmptyItem()]);
    const [dragOverId, setDragOverId] = useState<string | null>(null);
    const [invalidItemIds, setInvalidItemIds] = useState<Set<string>>(new Set());

    const [signature, setSignature] = useState<string | null>(null);
    const [aceptoTerminos, setAceptoTerminos] = useState(false);
    const [showConditionsModal, setShowConditionsModal] = useState(false);

    const [loading, setLoading] = useState(false);
    const [progressText, setProgressText] = useState('');
    const [savedTrackings, setSavedTrackings] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    const scrollContainerRef = useRef<HTMLDivElement>(null);

    const defaultBodegaId = bodegas[0]?.id || '';

    useEffect(() => {
        if (error) {
            scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }, [error]);

    useEffect(() => {
        if (!isOpen) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !loading) {
                if (showConditionsModal) {
                    setShowConditionsModal(false);
                } else {
                    onClose();
                }
            }
        };
        window.addEventListener('keydown', onKeyDown);

        return () => {
            document.body.style.overflow = prevOverflow;
            window.removeEventListener('keydown', onKeyDown);
        };
    }, [isOpen, loading, showConditionsModal, onClose]);

    useEffect(() => {
        if (isOpen) {
            loadBodegas();
            resetForm();
        }
    }, [isOpen]);

    const loadBodegas = async () => {
        try {
            const { data, error: fetchErr } = await supabase
                .from('bodegas')
                .select('id, nombre')
                .eq('activo', true)
                .order('nombre');

            if (fetchErr) throw fetchErr;
            const list = data || [];
            setBodegas(list);
            if (list.length > 0) {
                setItems(prev => prev.map(item => (item.bodegaId ? item : { ...item, bodegaId: list[0].id })));
            }
        } catch (err: any) {
            console.error('Error loading bodegas:', err);
        }
    };

    const resetForm = (bodegaFallback = '') => {
        setItems([createEmptyItem(bodegaFallback || defaultBodegaId)]);
        setDragOverId(null);
        setInvalidItemIds(new Set());
        setSignature(null);
        setAceptoTerminos(false);
        setShowConditionsModal(false);
        setProgressText('');
        setSavedTrackings([]);
        setError(null);
    };

    const updateItem = (id: string, patch: Partial<PreAlertDraftItem>) => {
        setItems(prev => prev.map(item => (item.id === id ? { ...item, ...patch } : item)));
        if (invalidItemIds.has(id)) {
            setInvalidItemIds(prev => {
                const next = new Set(prev);
                next.delete(id);
                return next;
            });
        }
        if (error) setError(null);
    };

    const addItem = () => {
        const lastBodega = items[items.length - 1]?.bodegaId || defaultBodegaId;
        setItems(prev => [...prev, createEmptyItem(lastBodega)]);
    };

    const removeItem = (id: string) => {
        if (items.length <= 1) return;
        setItems(prev => prev.filter(item => item.id !== id));
        setInvalidItemIds(prev => {
            const next = new Set(prev);
            next.delete(id);
            return next;
        });
    };

    const attachFilesToItem = (id: string, fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        const filesArray = Array.from(fileList);
        const validFiles = filesArray.filter(isAcceptedInvoiceFile);
        if (validFiles.length === 0) {
            setError('Formato no soportado. Sube una imagen JPG, PNG o archivo PDF.');
            return;
        }
        if (validFiles.length < filesArray.length) {
            setError('Algunos archivos fueron omitidos porque no son JPG, PNG o PDF.');
        } else if (error) {
            setError(null);
        }

        const [firstFile, ...extraFiles] = validFiles;
        setItems(prev => {
            const target = prev.find(item => item.id === id);
            const fallbackBodega = target?.bodegaId || defaultBodegaId;
            const updated = prev.map(item => (item.id === id ? { ...item, file: firstFile } : item));
            if (extraFiles.length === 0) return updated;
            const extraItems = extraFiles.map(extraFile => ({
                ...createEmptyItem(fallbackBodega),
                file: extraFile,
            }));
            return [...updated, ...extraItems];
        });
        if (invalidItemIds.has(id)) {
            setInvalidItemIds(prev => {
                const next = new Set(prev);
                next.delete(id);
                return next;
            });
        }
    };

    const handleFileDrop = (id: string, e: React.DragEvent) => {
        e.preventDefault();
        setDragOverId(null);
        attachFilesToItem(id, e.dataTransfer.files);
    };

    const toggleAllInsurance = (checked: boolean) => {
        setItems(prev => prev.map(item => ({ ...item, conSeguro: checked })));
    };

    // Derived live stats & duplicate detection
    const summary = useMemo(() => {
        const trackingCounts = new Map<string, number>();
        let totalValor = 0;
        let totalSeguro = 0;
        let insuredCount = 0;
        let readyCount = 0;

        for (const item of items) {
            const clean = item.tracking.trim().toUpperCase();
            if (clean) {
                trackingCounts.set(clean, (trackingCounts.get(clean) || 0) + 1);
            }
            const val = parseFloat(item.valorFactura) || 0;
            totalValor += val;
            if (item.conSeguro) {
                insuredCount += 1;
                totalSeguro += val * 0.05;
            }
            if (clean && item.bodegaId && val > 0 && item.file) {
                readyCount += 1;
            }
        }

        const duplicateTrackings = new Set<string>();
        trackingCounts.forEach((count, key) => {
            if (count > 1) duplicateTrackings.add(key);
        });

        return {
            totalValor,
            totalSeguro,
            insuredCount,
            readyCount,
            allInsured: items.length > 0 && insuredCount === items.length,
            duplicateTrackings,
        };
    }, [items]);

    const firstUploadedFile = items[0]?.file || null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) return;

        // 1. Validate every package item
        const invalidIds = new Set<string>();
        let firstErrorMsg: string | null = null;

        items.forEach((item, index) => {
            const num = index + 1;
            const clean = item.tracking.trim().toUpperCase();
            const val = parseFloat(item.valorFactura);

            if (!clean) {
                invalidIds.add(item.id);
                if (!firstErrorMsg) firstErrorMsg = `Paquete #${num}: ingresa el número de tracking.`;
            } else if (summary.duplicateTrackings.has(clean)) {
                invalidIds.add(item.id);
                if (!firstErrorMsg) firstErrorMsg = `El tracking "${clean}" está repetido en el formulario. Cada paquete debe tener un tracking único.`;
            }

            if (!item.bodegaId) {
                invalidIds.add(item.id);
                if (!firstErrorMsg) firstErrorMsg = `Paquete #${num}: selecciona una bodega de entrega.`;
            }

            if (!item.valorFactura || isNaN(val) || val <= 0) {
                invalidIds.add(item.id);
                if (!firstErrorMsg) firstErrorMsg = `Paquete #${num}: ingresa un valor de compra mayor a $0.00.`;
            }

            if (!item.file) {
                invalidIds.add(item.id);
                if (!firstErrorMsg) firstErrorMsg = `Paquete #${num}: sube la foto o PDF de la factura.`;
            }
        });

        if (invalidIds.size > 0) {
            setInvalidItemIds(invalidIds);
            setError(firstErrorMsg || 'Revisa los paquetes marcados antes de continuar.');
            return;
        }

        if (!signature) {
            setError('Por favor, ingresa tu firma digital en el recuadro para suscribir la Constancia de Prealerta.');
            return;
        }

        if (!aceptoTerminos) {
            setError('Debes marcar la casilla aceptando los términos y condiciones de la Constancia de Prealerta para continuar.');
            return;
        }

        setLoading(true);
        setError(null);
        setProgressText('Verificando trackings...');

        try {
            const cleanTrackings = items.map(item => item.tracking.trim().toUpperCase());

            // 2. Check if any tracking already exists in Supabase
            const { data: existingRows, error: checkError } = await supabase
                .from('prealertas')
                .select('tracking')
                .in('tracking', cleanTrackings);

            if (checkError) throw checkError;

            if (existingRows && existingRows.length > 0) {
                const existingSet = new Set(existingRows.map((r: any) => String(r.tracking).toUpperCase()));
                const badIds = new Set(
                    items
                        .filter(item => existingSet.has(item.tracking.trim().toUpperCase()))
                        .map(item => item.id)
                );
                setInvalidItemIds(badIds);
                const listText = Array.from(existingSet).join(', ');
                setError(
                    existingSet.size === 1
                        ? `El tracking ${listText} ya fue pre-alertado anteriormente y no se puede volver a registrar.`
                        : `Los siguientes trackings ya fueron pre-alertados anteriormente: ${listText}.`
                );
                setLoading(false);
                setProgressText('');
                return;
            }

            // 3. Upload invoices (deduplicating shared File instances) + generate individual Constancia PDFs
            const uploadedFileUrlCache = new Map<File, string>();
            const rowsToInsert: any[] = [];

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const cleanTracking = item.tracking.trim().toUpperCase();
                const file = item.file!;
                setProgressText(`Procesando paquete ${i + 1} de ${items.length}...`);

                // 3a. Upload invoice file if not already uploaded in this batch
                let facturaUrl = uploadedFileUrlCache.get(file);
                if (!facturaUrl) {
                    const rawExt = file.name.includes('.') ? file.name.split('.').pop() || 'bin' : 'bin';
                    const fileExt = rawExt.replace(/[^a-zA-Z0-9]/g, '') || 'bin';
                    const fileName = `${Math.random().toString(36).substring(2)}_${Date.now()}_${i}.${fileExt}`;
                    const filePath = `${user.id}/${fileName}`;

                    const { error: uploadError } = await supabase.storage
                        .from('prealertas')
                        .upload(filePath, file);

                    if (uploadError) throw uploadError;

                    const { data: { publicUrl } } = supabase.storage
                        .from('prealertas')
                        .getPublicUrl(filePath);

                    facturaUrl = publicUrl;
                    uploadedFileUrlCache.set(file, facturaUrl);
                }

                // 3b. Generate and upload official Constancia PDF for this tracking
                let constanciaUrl: string | null = null;
                try {
                    const pdfBlob = await generateConstanciaPDF(
                        user,
                        cleanTracking,
                        item.valorFactura,
                        item.conSeguro,
                        signature
                    );
                    const safeTrackingKey = cleanTracking.replace(/[^A-Z0-9_-]/g, '_');
                    const pdfFileName = `constancia_${safeTrackingKey}_${Date.now()}_${i}.pdf`;
                    const pdfPath = `${user.id}/${pdfFileName}`;

                    const { error: pdfUploadError } = await supabase.storage
                        .from('prealertas')
                        .upload(pdfPath, pdfBlob, { contentType: 'application/pdf' });

                    if (pdfUploadError) throw pdfUploadError;

                    const { data: { publicUrl: pdfUrl } } = supabase.storage
                        .from('prealertas')
                        .getPublicUrl(pdfPath);

                    constanciaUrl = pdfUrl;
                } catch (pdfErr) {
                    console.error('Error generando Constancia PDF:', pdfErr);
                    throw new Error(`Error al generar la constancia legal para el tracking ${cleanTracking}.`);
                }

                const valor = parseFloat(item.valorFactura);
                const seguroMonto = item.conSeguro ? valor * 0.05 : 0;

                rowsToInsert.push({
                    cliente_id: user.id,
                    tracking: cleanTracking,
                    bodega_id: item.bodegaId,
                    valor_factura: valor,
                    factura_url: facturaUrl,
                    con_seguro: item.conSeguro,
                    monto_seguro: seguroMonto,
                    estado: 'pendiente',
                    renuncia_url: constanciaUrl,
                    firma_url: constanciaUrl,
                });
            }

            // 4. Insert all pre-alerts into database
            setProgressText('Guardando pre-alertas...');
            const { error: dbError } = await supabase
                .from('prealertas')
                .insert(rowsToInsert);

            if (dbError) throw dbError;

            setSavedTrackings(cleanTrackings);
            setProgressText('');
        } catch (err: any) {
            console.error('Error submitting prealerts:', err);
            setError(err.message || 'Ocurrió un error al enviar las pre-alertas. Por favor intenta de nuevo.');
            setProgressText('');
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen || typeof document === 'undefined') return null;

    const isSuccess = savedTrackings.length > 0;

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4">
            <div
                className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
                onClick={!loading ? onClose : undefined}
            />

            <div className="relative bg-white w-full max-w-5xl rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] border border-slate-200/80 animate-in zoom-in-95 duration-200">
                {/* ─── TOP HEADER ──────────────────────────────────────────────── */}
                <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-3 bg-white shrink-0 z-20">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-9 w-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/25 shrink-0">
                            <FileUp className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                                    Pre-Alertar Paquetes
                                </h3>
                                {!isSuccess && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                                        <Package className="h-3 w-3" />
                                        {items.length} {items.length === 1 ? 'tracking' : 'trackings'}
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                                Agrega uno o varios trackings con sus facturas y firma una sola vez.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                        {/* Compact Client Pill */}
                        <div className="hidden sm:flex items-center gap-2.5 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-1">
                            <div>
                                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400 leading-none">
                                    Casillero
                                </p>
                                <p className="text-xs font-extrabold text-blue-700 leading-tight mt-0.5">
                                    {user?.locker_id || 'N/A'}
                                </p>
                            </div>
                            <div className="h-5 w-px bg-slate-200" />
                            <div>
                                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400 leading-none">
                                    Cliente
                                </p>
                                <p className="text-xs font-bold text-slate-800 leading-tight mt-0.5 max-w-[150px] truncate">
                                    {user?.nombre} {user?.apellido}
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                            className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
                            aria-label="Cerrar"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* ─── BODY ────────────────────────────────────────────────────── */}
                {isSuccess ? (
                    <div className="p-8 sm:p-10 overflow-y-auto flex flex-col items-center justify-center text-center">
                        <div className="h-16 w-16 bg-emerald-100 rounded-full flex items-center justify-center mb-4 text-emerald-600 shadow-sm">
                            <CheckCircle2 className="h-9 w-9" />
                        </div>
                        <h4 className="text-2xl font-extrabold text-slate-900 mb-2">
                            {savedTrackings.length === 1
                                ? '¡Pre-Alerta Registrada!'
                                : `¡${savedTrackings.length} Pre-Alertas Registradas!`}
                        </h4>
                        <p className="text-sm text-slate-500 max-w-md mb-5">
                            Tus facturas fueron cargadas y las constancias de prealerta fueron firmadas y guardadas correctamente en nuestro sistema.
                        </p>

                        <div className="flex flex-wrap justify-center gap-2 max-w-lg mb-7">
                            {savedTrackings.map((code) => (
                                <span
                                    key={code}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 border border-slate-200 px-3 py-1.5 text-xs font-mono font-bold text-slate-800"
                                >
                                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                                    {code}
                                </span>
                            ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-center gap-3">
                            <button
                                type="button"
                                onClick={() => resetForm(defaultBodegaId)}
                                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-5 py-2.5 text-sm font-bold text-slate-700 transition-colors cursor-pointer"
                            >
                                <Plus className="h-4 w-4" />
                                Pre-alertar más paquetes
                            </button>
                            <button
                                type="button"
                                onClick={onClose}
                                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition-colors cursor-pointer"
                            >
                                Listo
                            </button>
                        </div>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                        <div
                            ref={scrollContainerRef}
                            className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden flex flex-col bg-slate-50/60 p-3.5 sm:p-4 lg:p-5"
                        >
                            {/* Mobile Client Info Strip */}
                            <div className="sm:hidden bg-white p-2.5 rounded-xl border border-slate-200/80 flex items-center justify-between mb-3 shrink-0">
                                <div>
                                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Tu Casillero</p>
                                    <p className="text-sm font-extrabold text-blue-700">{user?.locker_id}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Cliente</p>
                                    <p className="text-xs font-bold text-slate-800">{user?.nombre} {user?.apellido}</p>
                                </div>
                            </div>

                            {error && (
                                <div className="mb-3 bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl text-xs sm:text-sm font-medium flex items-start gap-2 shrink-0">
                                    <AlertCircle className="h-4.5 w-4.5 shrink-0 text-red-500 mt-0.5" />
                                    <p>{error}</p>
                                </div>
                            )}

                            {/* ─── 2-COLUMN REORGANIZED WORKSPACE ──────────── */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:flex-1 lg:min-h-0">
                                {/* LEFT COLUMN (7 cols): Multi-Tracking Cards */}
                                <div className="lg:col-span-7 flex flex-col gap-3 lg:min-h-0 lg:overflow-y-auto lg:pr-1.5 custom-scrollbar">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                                                1. Detalle de Trackings y Facturas
                                            </h4>
                                            <p className="text-[11px] text-slate-500 mt-0.5">
                                                {summary.readyCount} de {items.length} {items.length === 1 ? 'paquete completo' : 'paquetes completos'}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            {items.length > 1 && (
                                                <label className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 cursor-pointer hover:border-blue-300 transition-colors">
                                                    <input
                                                        type="checkbox"
                                                        checked={summary.allInsured}
                                                        onChange={(e) => toggleAllInsurance(e.target.checked)}
                                                        className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                                    />
                                                    Asegurar todos
                                                </label>
                                            )}
                                            <button
                                                type="button"
                                                onClick={addItem}
                                                disabled={loading}
                                                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-bold shadow-sm transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                Agregar tracking
                                            </button>
                                        </div>
                                    </div>

                                    {/* Package Cards List */}
                                    <div className="space-y-3">
                                        {items.map((item, idx) => {
                                            const clean = item.tracking.trim().toUpperCase();
                                            const isDuplicate = Boolean(clean && summary.duplicateTrackings.has(clean));
                                            const valNum = parseFloat(item.valorFactura) || 0;
                                            const itemSeguro = item.conSeguro ? valNum * 0.05 : 0;
                                            const isComplete = Boolean(clean && !isDuplicate && item.bodegaId && valNum > 0 && item.file);
                                            const hasError = invalidItemIds.has(item.id) || isDuplicate;
                                            const isDragOver = dragOverId === item.id;

                                            return (
                                                <div
                                                    key={item.id}
                                                    className={`bg-white rounded-2xl border p-4 shadow-xs transition-all ${
                                                        hasError
                                                            ? 'border-red-300 ring-2 ring-red-100'
                                                            : isComplete
                                                            ? 'border-emerald-200/90'
                                                            : 'border-slate-200/90'
                                                    }`}
                                                >
                                                    {/* Card Header */}
                                                    <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
                                                        <div className="flex items-center gap-2">
                                                            <span className="inline-flex items-center justify-center h-6 px-2.5 rounded-lg bg-slate-900 text-white text-[11px] font-extrabold">
                                                                Paquete #{idx + 1}
                                                            </span>
                                                            {isDuplicate ? (
                                                                <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-[10px] font-bold text-red-700">
                                                                    <AlertCircle className="h-3 w-3" />
                                                                    Tracking duplicado
                                                                </span>
                                                            ) : isComplete ? (
                                                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                                                    <Check className="h-3 w-3" />
                                                                    Listo
                                                                </span>
                                                            ) : (
                                                                <span className="text-[11px] font-medium text-slate-400">
                                                                    Completa los datos
                                                                </span>
                                                            )}
                                                        </div>

                                                        {items.length > 1 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => removeItem(item.id)}
                                                                disabled={loading}
                                                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50"
                                                                title="Eliminar este tracking"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                                Quitar
                                                            </button>
                                                        )}
                                                    </div>

                                                    {/* Fields Grid */}
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                        {/* Tracking Number */}
                                                        <div>
                                                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                                                                Tracking Number <span className="text-red-500">*</span>
                                                            </label>
                                                            <input
                                                                type="text"
                                                                required
                                                                value={item.tracking}
                                                                onChange={(e) => updateItem(item.id, { tracking: e.target.value })}
                                                                className={`w-full bg-slate-50 border rounded-xl px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
                                                                    isDuplicate
                                                                        ? 'border-red-300 focus:ring-red-400'
                                                                        : 'border-slate-200 focus:ring-blue-500'
                                                                }`}
                                                                placeholder="Ej. 9274893150..."
                                                            />
                                                        </div>

                                                        {/* Bodega */}
                                                        <div>
                                                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                                                                Bodega de Entrega <span className="text-red-500">*</span>
                                                            </label>
                                                            <select
                                                                required
                                                                value={item.bodegaId}
                                                                onChange={(e) => updateItem(item.id, { bodegaId: e.target.value })}
                                                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                                            >
                                                                <option value="" disabled>Selecciona una bodega</option>
                                                                {bodegas.map(b => (
                                                                    <option key={b.id} value={b.id}>{b.nombre}</option>
                                                                ))}
                                                            </select>
                                                        </div>

                                                        {/* Valor Factura */}
                                                        <div>
                                                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                                                                Valor de Compra (USD) <span className="text-red-500">*</span>
                                                            </label>
                                                            <div className="relative">
                                                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                                    <span className="text-slate-400 font-bold text-sm">$</span>
                                                                </div>
                                                                <input
                                                                    type="number"
                                                                    required
                                                                    min="0.01"
                                                                    step="0.01"
                                                                    value={item.valorFactura}
                                                                    onChange={(e) => updateItem(item.id, { valorFactura: e.target.value })}
                                                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-7 pr-3 py-2 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                                                    placeholder="0.00"
                                                                />
                                                            </div>
                                                        </div>

                                                        {/* Archivo Factura */}
                                                        <div>
                                                            <div className="flex items-center justify-between mb-1 gap-1">
                                                                <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                                                    Factura (Foto / PDF) <span className="text-red-500">*</span>
                                                                </label>
                                                                {idx > 0 && firstUploadedFile && !item.file && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => updateItem(item.id, { file: firstUploadedFile })}
                                                                        className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                                                                    >
                                                                        <Copy className="h-3 w-3" />
                                                                        Usar factura #1
                                                                    </button>
                                                                )}
                                                            </div>

                                                            <label
                                                                onDragOver={(e) => {
                                                                    e.preventDefault();
                                                                    setDragOverId(item.id);
                                                                }}
                                                                onDragLeave={() => setDragOverId(null)}
                                                                onDrop={(e) => handleFileDrop(item.id, e)}
                                                                className={`flex items-center justify-between gap-2 w-full min-h-[38px] px-3 py-1.5 border-2 border-dashed rounded-xl cursor-pointer transition-all ${
                                                                    isDragOver
                                                                        ? 'border-blue-500 bg-blue-50'
                                                                        : item.file
                                                                        ? 'border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50'
                                                                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-blue-300'
                                                                }`}
                                                            >
                                                                <div className="flex items-center gap-2 min-w-0">
                                                                    {item.file ? (
                                                                        <Paperclip className="h-4 w-4 text-emerald-600 shrink-0" />
                                                                    ) : (
                                                                        <Upload className="h-4 w-4 text-blue-600 shrink-0" />
                                                                    )}
                                                                    <div className="min-w-0">
                                                                        {item.file ? (
                                                                            <p className="text-xs font-bold text-emerald-800 truncate">
                                                                                {item.file.name}
                                                                            </p>
                                                                        ) : (
                                                                            <p className="text-xs text-slate-600 font-medium truncate">
                                                                                <span className="font-bold text-blue-600">Subir</span> o arrastrar (JPG/PNG/PDF)
                                                                            </p>
                                                                        )}
                                                                    </div>
                                                                </div>

                                                                {item.file && (
                                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                                        <span className="text-[10px] font-semibold text-emerald-700">
                                                                            {formatFileSize(item.file.size)}
                                                                        </span>
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                e.preventDefault();
                                                                                e.stopPropagation();
                                                                                updateItem(item.id, { file: null });
                                                                            }}
                                                                            className="h-5 w-5 rounded-full bg-emerald-100 hover:bg-red-100 text-emerald-700 hover:text-red-600 flex items-center justify-center transition-colors cursor-pointer"
                                                                            title="Quitar archivo"
                                                                        >
                                                                            <X className="h-3 w-3" />
                                                                        </button>
                                                                    </div>
                                                                )}

                                                                <input
                                                                    type="file"
                                                                    multiple
                                                                    className="hidden"
                                                                    accept=".jpg,.jpeg,.png,.pdf"
                                                                    onChange={(e) => {
                                                                        attachFilesToItem(item.id, e.target.files);
                                                                        e.target.value = '';
                                                                    }}
                                                                />
                                                            </label>
                                                        </div>
                                                    </div>

                                                    {/* Per-Package Insurance Toggle */}
                                                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                                                        <label className="inline-flex items-center gap-2 cursor-pointer">
                                                            <input
                                                                type="checkbox"
                                                                checked={item.conSeguro}
                                                                onChange={(e) => updateItem(item.id, { conSeguro: e.target.checked })}
                                                                className="w-4 h-4 text-blue-600 bg-white border-slate-300 rounded focus:ring-blue-500 cursor-pointer"
                                                            />
                                                            <span className="text-xs font-bold text-slate-700">
                                                                Seguro Total (5%)
                                                            </span>
                                                        </label>

                                                        {item.conSeguro ? (
                                                            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-extrabold text-blue-700">
                                                                <ShieldCheck className="h-3.5 w-3.5" />
                                                                Prima: ${itemSeguro.toFixed(2)} USD
                                                            </span>
                                                        ) : (
                                                            <span className="text-[11px] font-medium text-slate-400">
                                                                Cobertura básica (máx. USD 50)
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Bottom Quick Add Button */}
                                    <button
                                        type="button"
                                        onClick={addItem}
                                        disabled={loading}
                                        className="w-full py-2.5 px-4 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/40 hover:bg-blue-50 hover:border-blue-400 text-blue-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 shrink-0"
                                    >
                                        <Plus className="h-4 w-4" />
                                        Agregar otro tracking y factura
                                    </button>
                                </div>

                                {/* RIGHT COLUMN (5 cols): Summary, Insurance Instructions & Single Signature */}
                                <div className="lg:col-span-5 flex flex-col gap-3 lg:min-h-0 lg:overflow-y-auto lg:pr-0.5 custom-scrollbar">
                                    {/* Summary & Coverage Card */}
                                    <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-xs space-y-2.5">
                                        <div className="flex items-center justify-between">
                                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                                                2. Resumen y Cobertura
                                            </h4>
                                            <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg">
                                                {items.length} {items.length === 1 ? 'paquete' : 'paquetes'}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2">
                                            <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2">
                                                <p className="text-[10px] font-bold uppercase text-slate-400">Valor declarado</p>
                                                <p className="text-sm sm:text-base font-extrabold text-slate-900 mt-0.5">
                                                    ${summary.totalValor.toFixed(2)} <span className="text-[10px] font-bold text-slate-400">USD</span>
                                                </p>
                                            </div>
                                            <div className={`rounded-xl border px-3 py-2 ${summary.insuredCount > 0 ? 'bg-blue-50/70 border-blue-200' : 'bg-slate-50 border-slate-200/70'}`}>
                                                <p className="text-[10px] font-bold uppercase text-slate-500">Prima Seguro (5%)</p>
                                                <p className={`text-sm sm:text-base font-extrabold mt-0.5 ${summary.insuredCount > 0 ? 'text-blue-700' : 'text-slate-700'}`}>
                                                    ${summary.totalSeguro.toFixed(2)} <span className="text-[10px] font-bold opacity-70">USD</span>
                                                </p>
                                            </div>
                                        </div>

                                        {summary.insuredCount > 0 ? (
                                            <div className="bg-amber-50 text-amber-900 p-2.5 rounded-xl text-[11px] border border-amber-200 leading-snug">
                                                <strong className="block mb-0.5">
                                                    INSTRUCCIONES DE PAGO ({summary.insuredCount} {summary.insuredCount === 1 ? 'asegurado' : 'asegurados'}):
                                                </strong>
                                                • <b>Banco Industrial Q:</b> 2583245172 (Victor Rosado)<br />
                                                • <b>Banco Industrial $:</b> 2583245230 (Victor Rosado)<br />
                                                • Envía tu comprobante por WhatsApp al registrar tus pre-alertas.
                                            </div>
                                        ) : (
                                            <div className="flex items-start gap-2 text-amber-800 bg-amber-50/90 p-2.5 rounded-xl border border-amber-200 text-[11px] leading-snug">
                                                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
                                                <p>
                                                    <strong>Cobertura Básica seleccionada:</strong> En envíos sin cobertura total, cualquier compensación por pérdida tendrá un <strong>máximo de USD 50</strong> por paquete.
                                                </p>
                                            </div>
                                        )}
                                    </div>

                                    {/* Legal Constancia + Signature Pad */}
                                    <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-xs space-y-2.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                                                <FileText className="w-4 h-4 text-blue-600" />
                                                3. Constancia y Firma
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setShowConditionsModal(true)}
                                                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                                            >
                                                <ExternalLink className="w-3.5 h-3.5" />
                                                Leer Condiciones
                                            </button>
                                        </div>

                                        <p className="text-[11px] text-slate-500 leading-snug">
                                            Tu firma digital aplica para {items.length === 1 ? 'este paquete' : `los ${items.length} paquetes`} y genera su constancia oficial en PDF.
                                        </p>

                                        {/* Signature Pad */}
                                        <div>
                                            <div className="flex items-center justify-between mb-1">
                                                <span className="text-xs font-bold text-slate-700">
                                                    Firma del Cliente: <span className="text-red-500">*</span>
                                                </span>
                                                {signature ? (
                                                    <span className="text-[10px] text-emerald-600 font-bold inline-flex items-center gap-1">
                                                        <Check className="w-3 h-3" /> Firmado
                                                    </span>
                                                ) : (
                                                    <span className="text-[10px] text-slate-400">Firma en el recuadro</span>
                                                )}
                                            </div>
                                            <SignaturePad
                                                heightClass="h-24"
                                                onSave={setSignature}
                                                onClear={() => setSignature(null)}
                                            />
                                        </div>

                                        {/* Checkbox Acepto */}
                                        <label className="flex items-start gap-2 cursor-pointer group">
                                            <input
                                                type="checkbox"
                                                required
                                                checked={aceptoTerminos}
                                                onChange={(e) => setAceptoTerminos(e.target.checked)}
                                                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 transition-all cursor-pointer shrink-0"
                                            />
                                            <span className="text-[11px] font-medium text-slate-700 group-hover:text-blue-600 transition-colors leading-snug">
                                                He leído, comprendo y <strong className="font-bold text-slate-900">acepto las condiciones operativas y de cobertura de YOUBOXGT</strong> establecidas en la Constancia de Prealerta.
                                            </span>
                                        </label>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* ─── STICKY FOOTER ACTION BAR ────────────────────────── */}
                        <div className="px-4 sm:px-5 py-3 border-t border-slate-200/80 bg-white flex flex-col sm:flex-row items-center justify-between gap-2.5 shrink-0 z-20">
                            <div className="text-xs text-slate-500 flex items-center gap-2">
                                {loading && progressText ? (
                                    <span className="font-bold text-blue-700 inline-flex items-center gap-1.5">
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        {progressText}
                                    </span>
                                ) : (
                                    <span>
                                        Total: <strong className="text-slate-800">{items.length} {items.length === 1 ? 'paquete' : 'paquetes'}</strong> · Valor declarado <strong className="text-slate-800">${summary.totalValor.toFixed(2)} USD</strong>
                                    </span>
                                )}
                            </div>

                            <div className="flex items-center gap-2.5 w-full sm:w-auto">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    disabled={loading}
                                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-600 transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="flex-1 sm:flex-initial bg-blue-700 hover:bg-blue-800 text-white font-bold py-2 px-5 rounded-xl transition-all shadow-md shadow-blue-700/20 active:scale-[0.98] flex items-center justify-center gap-2 text-xs sm:text-sm disabled:opacity-70 disabled:active:scale-100 cursor-pointer"
                                >
                                    {loading ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            {progressText || 'Guardando...'}
                                        </>
                                    ) : (
                                        <>
                                            <FileUp className="h-4 w-4" />
                                            {items.length === 1
                                                ? 'Enviar Pre-Alerta'
                                                : `Enviar ${items.length} Pre-Alertas`}
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </form>
                )}
            </div>

            {/* MODAL DE TÉRMINOS Y CONDICIONES (CONSTANCIA DE PREALERTA) */}
            {showConditionsModal && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white w-full max-w-2xl rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-2rem)] border border-slate-200">
                        {/* Header del documento */}
                        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50 sticky top-0 z-10">
                            <div>
                                <h3 className="text-base sm:text-lg font-bold text-blue-700 flex items-center gap-2">
                                    <FileText className="w-5 h-5 text-blue-600" />
                                    CONSTANCIA DE PREALERTA
                                </h3>
                                <p className="text-[11px] text-slate-500 font-semibold tracking-wide">
                                    REGISTRO DEL ENVÍO • COBERTURA • ACEPTACIÓN DE CONDICIONES
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowConditionsModal(false)}
                                className="h-8 w-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {/* Cuerpo scrollable del documento */}
                        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs text-slate-700 leading-relaxed">
                            {/* Tarjeta de Datos del Envío llenados automáticamente */}
                            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2.5">
                                <p className="text-xs font-bold text-blue-800 uppercase tracking-wider">DATOS DEL ENVÍO</p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                    <div>
                                        <span className="font-semibold text-slate-500">Nombre del cliente:</span>{' '}
                                        <b className="text-slate-800">{user?.nombre} {user?.apellido || ''}</b>
                                    </div>
                                    <div>
                                        <span className="font-semibold text-slate-500">Código YBG:</span>{' '}
                                        <b className="text-blue-700">{user?.locker_id || 'N/A'}</b>
                                    </div>
                                    <div>
                                        <span className="font-semibold text-slate-500">Fecha de prealerta:</span>{' '}
                                        <b className="text-slate-800">{format(new Date(), 'dd/MM/yyyy HH:mm')}</b>
                                    </div>
                                    <div>
                                        <span className="font-semibold text-slate-500">Valor declarado total:</span>{' '}
                                        <b className="text-slate-800">${summary.totalValor.toFixed(2)} USD</b>
                                    </div>
                                </div>

                                {/* Lista de paquetes incluidos */}
                                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                                    <p className="text-[11px] font-bold text-slate-600 uppercase">
                                        Paquetes incluidos ({items.length}):
                                    </p>
                                    <div className="space-y-1">
                                        {items.map((item, idx) => (
                                            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-lg px-2.5 py-1.5 border border-slate-200/80 text-[11px]">
                                                <span className="font-mono font-bold text-slate-800">
                                                    #{idx + 1} · {item.tracking.trim().toUpperCase() || '(Pendiente)'}
                                                </span>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-slate-700">
                                                        ${(parseFloat(item.valorFactura) || 0).toFixed(2)} USD
                                                    </span>
                                                    <span className={`px-2 py-0.5 rounded font-bold ${item.conSeguro ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-500'}`}>
                                                        {item.conSeguro ? 'Total 5%' : 'Básica $50'}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <p className="italic text-slate-600 bg-blue-50/50 p-2.5 rounded-xl border border-blue-100">
                                Por medio de este documento, el cliente confirma que ha solicitado el traslado de su paquete con YOUBOXGT y declara que conoce y acepta las condiciones siguientes:
                            </p>

                            {/* Las 7 cláusulas oficiales */}
                            <div className="space-y-3 divide-y divide-slate-100">
                                {CLAUSES.map((c) => (
                                    <div key={c.num} className="pt-3 first:pt-0 space-y-1">
                                        <h4 className="font-bold text-slate-800 text-xs">
                                            {c.num}. {c.title}
                                        </h4>
                                        <p className="text-[11px] text-slate-600 whitespace-pre-line leading-relaxed text-justify">
                                            {c.text}
                                        </p>
                                    </div>
                                ))}
                            </div>

                            {/* Sección de Firma */}
                            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2 mt-4">
                                <p className="text-xs font-bold text-blue-800 uppercase tracking-wider">
                                    FIRMA / NOMBRE DE ACEPTACIÓN DEL CLIENTE
                                </p>
                                <div className="text-xs text-slate-700 flex flex-wrap gap-4">
                                    <div>Nombre: <b>{user?.nombre} {user?.apellido}</b></div>
                                    <div>Casillero: <b>{user?.locker_id}</b></div>
                                    <div>Fecha: <b>{format(new Date(), 'dd/MM/yyyy')}</b></div>
                                </div>
                                <div className="pt-2">
                                    <span className="text-[11px] text-slate-500 font-semibold">Estado de la firma: </span>
                                    {signature ? (
                                        <span className="text-emerald-700 font-bold text-xs inline-flex items-center gap-1">
                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                            Firma digital registrada en el formulario
                                        </span>
                                    ) : (
                                        <span className="text-amber-700 font-medium text-xs">
                                            Ingresa tu firma en el recuadro del formulario de prealerta.
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Footer con botones */}
                        <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={() => setShowConditionsModal(false)}
                                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                                Cerrar
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setAceptoTerminos(true);
                                    setShowConditionsModal(false);
                                }}
                                className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
                            >
                                Acepto las Condiciones Operativas y de Cobertura
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>,
        document.body
    );
}
