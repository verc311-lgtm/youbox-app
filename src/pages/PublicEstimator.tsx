import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Plus,
    Minus,
    Loader2,
    Trash2,
    Edit3,
    Package,
    ShoppingCart,
    ArrowLeft,
    Check,
    AlertCircle,
    ChevronDown,
    Info,
    MessageCircle,
    Sparkles,
    Globe,
    CheckCircle2,
    ClipboardPaste,
    Truck,
    Ship,
    ExternalLink,
    ShieldCheck,
    Camera,
    Upload,
    Image as ImageIcon,
    Link2,
    X,
} from 'lucide-react';

const DEPARTAMENTOS = [
    { nombre: 'Alta Verapaz', envio: 35 },
    { nombre: 'Baja Verapaz', envio: 35 },
    { nombre: 'Chimaltenango', envio: 35 },
    { nombre: 'Chiquimula', envio: 35 },
    { nombre: 'El Progreso', envio: 35 },
    { nombre: 'Escuintla', envio: 35 },
    { nombre: 'Guatemala', envio: 35 },
    { nombre: 'Huehuetenango', envio: 35 },
    { nombre: 'Izabal', envio: 35 },
    { nombre: 'Jalapa', envio: 35 },
    { nombre: 'Jutiapa', envio: 35 },
    { nombre: 'Petén', envio: 35 },
    { nombre: 'Quetzaltenango', envio: 0, destacada: true },
    { nombre: 'Quiché', envio: 35 },
    { nombre: 'Retalhuleu', envio: 35 },
    { nombre: 'Sacatepéquez', envio: 35 },
    { nombre: 'San Marcos', envio: 35 },
    { nombre: 'Santa Rosa', envio: 35 },
    { nombre: 'Sololá', envio: 35 },
    { nombre: 'Suchitepéquez', envio: 35 },
    { nombre: 'Totonicapán', envio: 35 },
    { nombre: 'Zacapa', envio: 35 },
];

type RouteId = 'laredo' | 'greensboro' | 'tapachula';

const SHIPPING_ROUTES: Record<
    RouteId,
    {
        id: RouteId;
        flag: string;
        name: string;
        subtitle: string;
        rateQ: number;
        badge: string;
    }
> = {
    laredo: {
        id: 'laredo',
        flag: '🇺🇸',
        name: 'Laredo',
        subtitle: 'Terrestre USA · Cargo Expreso ≥ 5 lb',
        rateQ: 70,
        badge: 'Más rápido',
    },
    greensboro: {
        id: 'greensboro',
        flag: '🇺🇸',
        name: 'Carolina del Norte',
        subtitle: 'Greensboro, NC · Mejor ahorro',
        rateQ: 59,
        badge: 'Mejor ahorro',
    },
    tapachula: {
        id: 'tapachula',
        flag: '🇲🇽',
        name: 'México',
        subtitle: 'Tapachula · Shein y tiendas MX',
        rateQ: 35,
        badge: 'Tiendas MX',
    },
};

const TASA_CAMBIO = 8.0;
const CONCIERGE_MULTIPLIER = 1.17;
const LAREDO_CARGO_EXPRESO_MIN_LBS = 5;

type ExtractSource = 'screenshot_ai' | 'live_page' | 'web_search_ai' | 'ai_estimate' | 'manual';
type InputMode = 'screenshot' | 'link';

interface CartProduct {
    id: string;
    url: string;
    title: string;
    priceUsd: number;
    weightLbs: number;
    imageUrl: string | null;
    quantity: number;
    loading: boolean;
    loadingLabel?: string;
    store?: string;
    source?: ExtractSource;
    confidence?: 'high' | 'medium' | 'low';
    error?: string;
}

function randomId() {
    return Math.random().toString(36).substring(2, 9);
}

/** Always round billable weight UP to whole pounds (libras cuadradas: 0.3 -> 1, 1.3 -> 2, 2.2 -> 3) */
function roundUpLbs(val: number): number {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return 1;
    return Math.max(1, Math.ceil(Math.round(n * 100) / 100));
}

/**
 * Mobile-safe screenshot compressor:
 * - Uses ObjectURL + createImageBitmap (avoids loading 10MB+ base64 into JS heap on iOS/Android)
 * - Caps upload image at 1100px JPEG (~100KB) for fast 4G/LTE upload
 * - Generates a tiny 160px thumbnail (~5KB) for React state
 * - Immediately releases canvas backing buffers (prevents iOS Safari tab freeze/crash)
 */
async function prepareScreenshotPayload(file: Blob): Promise<{ uploadBase64: string; thumbDataUrl: string }> {
    const objectUrl = URL.createObjectURL(file);
    let bitmap: ImageBitmap | null = null;
    try {
        let src: CanvasImageSource;
        let width = 0;
        let height = 0;

        if (typeof createImageBitmap === 'function') {
            try {
                bitmap = await Promise.race([
                    createImageBitmap(file),
                    new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000)),
                ]);
                src = bitmap;
                width = bitmap.width;
                height = bitmap.height;
            } catch {
                bitmap = null;
                src = await loadImageWithTimeout(objectUrl, 8000);
                width = (src as HTMLImageElement).naturalWidth || (src as HTMLImageElement).width;
                height = (src as HTMLImageElement).naturalHeight || (src as HTMLImageElement).height;
            }
        } else {
            const img = await loadImageWithTimeout(objectUrl, 8000);
            src = img;
            width = img.naturalWidth || img.width;
            height = img.naturalHeight || img.height;
        }

        if (!width || !height) {
            throw new Error('Formato de imagen no compatible. Intenta con PNG o JPG.');
        }

        const renderResized = (maxDim: number, quality: number) => {
            let targetW = width;
            let targetH = height;
            if (width > maxDim || height > maxDim) {
                if (width >= height) {
                    targetW = maxDim;
                    targetH = Math.max(1, Math.round((height * maxDim) / width));
                } else {
                    targetH = maxDim;
                    targetW = Math.max(1, Math.round((width * maxDim) / height));
                }
            }
            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                canvas.width = 0;
                canvas.height = 0;
                throw new Error('Tu navegador no pudo procesar la imagen.');
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, targetW, targetH);
            ctx.drawImage(src, 0, 0, targetW, targetH);
            const dataUrl = canvas.toDataURL('image/jpeg', quality);
            // Release mobile GPU/canvas backing memory immediately
            canvas.width = 0;
            canvas.height = 0;
            return dataUrl;
        };

        const uploadBase64 = renderResized(1100, 0.78);
        const thumbDataUrl = renderResized(160, 0.7);
        return { uploadBase64, thumbDataUrl };
    } finally {
        if (bitmap && typeof bitmap.close === 'function') {
            try {
                bitmap.close();
            } catch {
                // ignore
            }
        }
        URL.revokeObjectURL(objectUrl);
    }
}

function loadImageWithTimeout(srcUrl: string, timeoutMs: number): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const timer = window.setTimeout(() => {
            img.onload = null;
            img.onerror = null;
            reject(new Error('La imagen tardó demasiado en cargarse. Intenta con una captura más ligera.'));
        }, timeoutMs);
        img.onload = () => {
            window.clearTimeout(timer);
            resolve(img);
        };
        img.onerror = () => {
            window.clearTimeout(timer);
            reject(new Error('No se pudo leer esta imagen. Si es formato HEIC, toma una captura de pantalla (PNG/JPG).'));
        };
        img.src = srcUrl;
    });
}

export function PublicEstimator() {
    const [selectedRoute, setSelectedRoute] = useState<RouteId>('laredo');
    const [routeSuggestion, setRouteSuggestion] = useState<{ route: RouteId; store: string } | null>(null);
    const [selectedDepto, setSelectedDepto] = useState('Quetzaltenango');
    const [deptoOpen, setDeptoOpen] = useState(false);
    const [deptoQuery, setDeptoQuery] = useState('');
    const [weBuyIt, setWeBuyIt] = useState(false);

    const [inputMode, setInputMode] = useState<InputMode>('link');
    const [urlInput, setUrlInput] = useState('');
    const [isDraggingImg, setIsDraggingImg] = useState(false);
    const [screenshotBanner, setScreenshotBanner] = useState<string | null>(null);
    const [clipboardHint, setClipboardHint] = useState<string | null>(null);
    const [urlPasteHint, setUrlPasteHint] = useState<string | null>(null);
    const [products, setProducts] = useState<CartProduct[]>([]);
    const [editingId, setEditingId] = useState<string | null>(null);

    const urlInputRef = useRef<HTMLInputElement | null>(null);
    const step2Ref = useRef<HTMLElement | null>(null);
    const activeControllersRef = useRef<Record<string, AbortController>>({});

    // Abort any pending requests if user navigates away
    useEffect(() => {
        return () => {
            Object.values(activeControllersRef.current).forEach((c) => c.abort());
            activeControllersRef.current = {};
        };
    }, []);

    const activeRoute = SHIPPING_ROUTES[selectedRoute];
    const depto = DEPARTAMENTOS.find((d) => d.nombre === selectedDepto);

    const validProducts = useMemo(
        () => products.filter((p) => !p.loading && !p.error),
        [products]
    );

    const totalWeightLbs = useMemo(
        () => validProducts.reduce((sum, p) => sum + roundUpLbs(p.weightLbs) * p.quantity, 0),
        [validProducts]
    );

    const cargoExpresoIncluded =
        selectedRoute === 'laredo' &&
        totalWeightLbs >= LAREDO_CARGO_EXPRESO_MIN_LBS &&
        (depto?.envio ?? 35) > 0;

    const costoEntrega =
        validProducts.length === 0
            ? 0
            : cargoExpresoIncluded
            ? 0
            : depto
            ? depto.envio
            : 35;

    const totalLogistica = useMemo(
        () => validProducts.reduce((sum, p) => sum + roundUpLbs(p.weightLbs) * p.quantity * activeRoute.rateQ, 0),
        [validProducts, activeRoute.rateQ]
    );

    const totalMercaderia = useMemo(
        () => validProducts.reduce((sum, p) => sum + p.priceUsd * p.quantity * TASA_CAMBIO, 0),
        [validProducts]
    );

    const subtotal = totalMercaderia + totalLogistica + costoEntrega;
    const conciergeFee = weBuyIt ? subtotal * (CONCIERGE_MULTIPLIER - 1) : 0;
    const grandTotal = subtotal + conciergeFee;

    const canOrder = validProducts.length > 0 && Boolean(selectedDepto);

    const filteredDeptos = useMemo(() => {
        const q = deptoQuery.trim().toLowerCase();
        if (!q) return DEPARTAMENTOS;
        return DEPARTAMENTOS.filter((d) => d.nombre.toLowerCase().includes(q));
    }, [deptoQuery]);

    const cancelPendingProduct = (id: string) => {
        const ctrl = activeControllersRef.current[id];
        if (ctrl) {
            ctrl.abort();
            delete activeControllersRef.current[id];
        }
        setProducts((prev) => prev.filter((p) => p.id !== id));
    };

    const handleScreenshotBlobs = async (blobs: Blob[]) => {
        // Cap to 4 screenshots per batch on mobile to keep memory & UI snappy
        const imageBlobs = blobs.filter((b) => !b.type || b.type.startsWith('image/')).slice(0, 4);
        if (imageBlobs.length === 0) return;

        setClipboardHint(null);
        setScreenshotBanner(null);

        for (const blob of imageBlobs) {
            const placeholderId = randomId();
            // Insert lightweight placeholder immediately so mobile UI gives instant visual feedback
            setProducts((prev) => [
                {
                    id: placeholderId,
                    url: '',
                    title: 'Optimizando captura...',
                    loadingLabel: 'Optimizando y leyendo precios exactos...',
                    priceUsd: 0,
                    weightLbs: 1,
                    imageUrl: null,
                    quantity: 1,
                    loading: true,
                },
                ...prev,
            ]);

            let uploadBase64 = '';
            let thumbDataUrl = '';
            try {
                const prepared = await prepareScreenshotPayload(blob);
                uploadBase64 = prepared.uploadBase64;
                thumbDataUrl = prepared.thumbDataUrl;
                setProducts((prev) =>
                    prev.map((p) =>
                        p.id === placeholderId
                            ? { ...p, imageUrl: thumbDataUrl, loadingLabel: 'Leyendo precios exactos con IA Vision...' }
                            : p
                    )
                );
            } catch (e: any) {
                setProducts((prev) =>
                    prev.map((p) =>
                        p.id === placeholderId
                            ? {
                                  ...p,
                                  loading: false,
                                  title: 'Error al leer imagen',
                                  error: e?.message || 'No se pudo procesar la imagen',
                              }
                            : p
                    )
                );
                continue;
            }

            const controller = new AbortController();
            activeControllersRef.current[placeholderId] = controller;
            const timeoutId = window.setTimeout(() => controller.abort(), 28000);

            try {
                const response = await fetch('/api/extract-screenshot', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ imageBase64: uploadBase64 }),
                    signal: controller.signal,
                });

                window.clearTimeout(timeoutId);
                delete activeControllersRef.current[placeholderId];

                const data = await response.json().catch(() => ({}));
                if (!response.ok) {
                    throw new Error(data.error || 'No se pudo analizar la captura de pantalla');
                }

                const extractedItems = Array.isArray(data.items) ? data.items : [];
                if (extractedItems.length === 0) {
                    throw new Error('No se encontraron productos con precio en esta captura.');
                }

                const recommended = data.recommendedRoute as RouteId | undefined;
                if (recommended === 'tapachula' && selectedRoute !== 'tapachula') {
                    setRouteSuggestion({ route: 'tapachula', store: data.store || 'México' });
                }

                const newCards: CartProduct[] = extractedItems.map((item: any) => ({
                    id: randomId(),
                    url: '',
                    title: item.title || 'Producto detectado',
                    priceUsd: Number(item.priceUsd) || 0,
                    weightLbs: roundUpLbs(Number(item.estimatedWeightLbs) || 1),
                    imageUrl: item.imageUrl || thumbDataUrl,
                    quantity: Math.min(20, Math.max(1, Number(item.quantity) || 1)),
                    loading: false,
                    store: item.store || data.store || 'Captura',
                    source: 'screenshot_ai',
                    confidence: item.confidence || 'high',
                }));

                setProducts((prev) => {
                    const idx = prev.findIndex((p) => p.id === placeholderId);
                    if (idx === -1) return prev; // User canceled while in flight
                    const copy = [...prev];
                    copy.splice(idx, 1, ...newCards);
                    return copy;
                });

                setScreenshotBanner(
                    extractedItems.length === 1
                        ? `Detectamos 1 producto de ${data.store || 'tu captura'} con precio exacto.`
                        : `Detectamos ${extractedItems.length} productos de ${data.store || 'tu carrito'} con precios exactos.`
                );
            } catch (err: any) {
                window.clearTimeout(timeoutId);
                delete activeControllersRef.current[placeholderId];
                const isAbort = err?.name === 'AbortError';
                setProducts((prev) =>
                    prev.map((p) =>
                        p.id === placeholderId
                            ? {
                                  ...p,
                                  loading: false,
                                  title: 'No se pudo leer la captura',
                                  error: isAbort
                                      ? 'La conexión tardó demasiado. Intenta de nuevo.'
                                      : err.message || 'Error al analizar la captura de pantalla',
                              }
                            : p
                    )
                );
            }
        }
    };

    // Global Ctrl+V / Cmd+V listener for desktop screenshot paste
    useEffect(() => {
        const onWindowPaste = (e: ClipboardEvent) => {
            const items = Array.from(e.clipboardData?.items || []);
            const imgFiles: Blob[] = [];
            for (const item of items) {
                if (item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    if (file) imgFiles.push(file);
                }
            }
            if (imgFiles.length > 0) {
                e.preventDefault();
                setInputMode('screenshot');
                void handleScreenshotBlobs(imgFiles);
            }
        };
        window.addEventListener('paste', onWindowPaste);
        return () => window.removeEventListener('paste', onWindowPaste);
    }, [selectedRoute]);

    const handlePasteScreenshotButton = async () => {
        setClipboardHint(null);
        try {
            if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
                setClipboardHint('Usa Ctrl+V (o Cmd+V) para pegar tu captura, o súbela desde tu galería.');
                return;
            }
            const clipItems = await navigator.clipboard.read();
            const foundBlobs: Blob[] = [];
            for (const item of clipItems) {
                const imgType = item.types.find((t) => t.startsWith('image/'));
                if (imgType) {
                    const blob = await item.getType(imgType);
                    foundBlobs.push(blob);
                }
            }
            if (foundBlobs.length > 0) {
                await handleScreenshotBlobs(foundBlobs);
            } else {
                setClipboardHint('No hay una imagen copiada en el portapapeles. Sube tu captura desde la galería.');
            }
        } catch {
            setClipboardHint('Presiona Ctrl+V (o Cmd+V) aquí, o toca "Subir Captura(s)" para elegir desde tu galería.');
        }
    };

    const handlePasteClipboard = async () => {
        setUrlPasteHint(null);
        try {
            if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
                throw new Error('unsupported');
            }
            const text = await navigator.clipboard.readText();
            if (text && text.trim()) {
                setUrlInput(text.trim());
            } else {
                urlInputRef.current?.focus();
                setUrlPasteHint('Tu portapapeles está vacío. Copia el enlace del producto y pégalo aquí.');
            }
        } catch {
            urlInputRef.current?.focus();
            setUrlPasteHint('Mantén presionado el campo de texto y toca "Pegar".');
        }
    };

    const addProduct = async (overrideUrl?: string) => {
        const rawUrl = (overrideUrl ?? urlInput).trim();
        if (!rawUrl) return;
        setUrlPasteHint(null);
        const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
        const id = randomId();
        const newProduct: CartProduct = {
            id,
            url: normalizedUrl,
            title: 'Leyendo página y verificando precio real...',
            loadingLabel: 'Analizando enlace en tiempo real...',
            priceUsd: 0,
            weightLbs: 1,
            imageUrl: null,
            quantity: 1,
            loading: true,
        };
        setProducts((prev) => [newProduct, ...prev]);
        setUrlInput('');

        const controller = new AbortController();
        activeControllersRef.current[id] = controller;
        const timeoutId = window.setTimeout(() => controller.abort(), 28000);

        try {
            const response = await fetch('/api/extract-link', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: normalizedUrl }),
                signal: controller.signal,
            });

            window.clearTimeout(timeoutId);
            delete activeControllersRef.current[id];

            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(data.error || 'No se pudo analizar el enlace');
            }

            const recommended = data.recommendedRoute as RouteId | undefined;
            if (recommended === 'tapachula' && selectedRoute !== 'tapachula') {
                setRouteSuggestion({ route: 'tapachula', store: data.store || 'México' });
            }

            setProducts((prev) =>
                prev.map((p) =>
                    p.id === id
                        ? {
                              ...p,
                              loading: false,
                              url: data.resolvedUrl || normalizedUrl,
                              title: data.title || 'Producto sin nombre',
                              priceUsd: Number(data.priceUsd) || 0,
                              weightLbs: roundUpLbs(Number(data.estimatedWeightLbs) || 1),
                              imageUrl: data.imageUrl || null,
                              store: data.store || undefined,
                              source: (data.source as ExtractSource) || 'ai_estimate',
                              confidence: data.confidence || 'medium',
                          }
                        : p
                )
            );

            // Auto-open edit panel if price could not be detected
            if (!Number(data.priceUsd)) {
                setEditingId(id);
            }
        } catch (err: any) {
            window.clearTimeout(timeoutId);
            delete activeControllersRef.current[id];
            const isAbort = err?.name === 'AbortError';
            setProducts((prev) =>
                prev.map((p) =>
                    p.id === id
                        ? {
                              ...p,
                              loading: false,
                              title: 'No se pudo leer el enlace automáticamente',
                              error: isAbort
                                  ? 'La tienda tardó demasiado en responder. Intenta de nuevo o sube una captura.'
                                  : err.message || 'Error al analizar el enlace',
                          }
                        : p
                )
            );
        }
    };

    const addManualProduct = () => {
        const id = randomId();
        const manual: CartProduct = {
            id,
            url: '',
            title: 'Nuevo producto',
            priceUsd: 25,
            weightLbs: 1,
            imageUrl: null,
            quantity: 1,
            loading: false,
            store: 'Manual',
            source: 'manual',
            confidence: 'high',
        };
        setProducts((prev) => [manual, ...prev]);
        setEditingId(id);
    };

    const removeProduct = (id: string) => {
        cancelPendingProduct(id);
        if (editingId === id) setEditingId(null);
    };

    const updateProduct = (id: string, field: keyof CartProduct, value: any) => {
        setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
    };

    const handleWhatsApp = () => {
        if (!canOrder) return;
        const lines = validProducts
            .map(
                (p, i) =>
                    `📦 *Producto ${i + 1}:* ${p.title}\n` +
                    (p.url ? `   🔗 ${p.url}\n` : '') +
                    `   💲 $${p.priceUsd.toFixed(2)} USD × ${p.quantity} ud(s) = Q${(p.priceUsd * p.quantity * TASA_CAMBIO).toFixed(2)}\n` +
                    `   ⚖️ ${roundUpLbs(p.weightLbs) * p.quantity} ${roundUpLbs(p.weightLbs) * p.quantity === 1 ? 'lb' : 'lbs'} × Q${activeRoute.rateQ.toFixed(2)}/lb = Q${(roundUpLbs(p.weightLbs) * p.quantity * activeRoute.rateQ).toFixed(2)}`
            )
            .join('\n\n');

        const deliveryText = cargoExpresoIncluded
            ? `${selectedDepto} (Cargo Expreso INCLUIDO · Laredo ≥ 5 lb)`
            : costoEntrega === 0
            ? `${selectedDepto} (GRATIS)`
            : `${selectedDepto} (+Q${costoEntrega.toFixed(2)})`;

        const message =
            `¡Hola YouBox GT! 👋 Hice una cotización en YouBox Smart:\n\n` +
            `🛣️ *Ruta:* ${activeRoute.name} (Q${activeRoute.rateQ.toFixed(2)}/lb Todo Incluido)\n` +
            `🚚 *Destino:* ${deliveryText}\n` +
            `🛠️ *Modalidad:* ${weBuyIt ? 'Lo compramos por ti (+17% gestión)' : 'Yo lo compro'}\n\n` +
            `${lines}\n\n` +
            `🔥 *TOTAL ESTIMADO: Q${grandTotal.toFixed(2)}*\n` +
            `_⚠️ Estimado sujeto a verificación de precio y peso real en bodega._`;

        window.open(`https://wa.me/50256466611?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
    };

    return (
        <div
            className="min-h-screen text-slate-200 font-sans selection:bg-blue-500/30"
            style={{
                backgroundColor: '#050a18',
                backgroundImage:
                    'radial-gradient(circle at 25% 0%, rgba(37, 99, 235, 0.22) 0%, transparent 45%), radial-gradient(circle at 85% 95%, rgba(79, 70, 229, 0.16) 0%, transparent 45%)',
            }}
        >
            {/* Top Navbar */}
            <header className="border-b border-white/10 bg-[#070f24]/95 md:backdrop-blur-md sticky top-0 z-30">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
                    <Link
                        to="/inicio"
                        className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 hover:text-white transition touch-manipulation"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Volver al Inicio</span>
                    </Link>

                    <div className="text-center">
                        <div className="inline-flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-sky-400" />
                            <h1 className="text-lg sm:text-2xl font-black tracking-tight text-white">
                                YouBox <span className="text-sky-400">Smart</span>
                            </h1>
                        </div>
                        <p className="text-[10px] text-slate-400 tracking-[0.22em] uppercase font-bold">
                            Cotizador en Tiempo Real · Tarifas 2027
                        </p>
                    </div>

                    <Link
                        to="/terminos"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-400/25 bg-blue-500/10 px-3 py-2 text-xs font-bold text-sky-300 hover:bg-blue-500/20 hover:text-white transition touch-manipulation"
                    >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Tarifas y T&C</span>
                    </Link>
                </div>
            </header>

            <main className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9">
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_390px] gap-6 sm:gap-7 items-start">
                    {/* LEFT COLUMN */}
                    <div className="space-y-5 sm:space-y-6">
                        {/* Step 1: Route & Destination */}
                        <section className="relative z-20 rounded-3xl bg-[#0a142d]/95 border border-white/10 p-4 sm:p-6 space-y-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-3">
                                    <span className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-sky-400 flex items-center justify-center text-xs font-black text-white shadow-md shadow-blue-500/30">
                                        1
                                    </span>
                                    <div>
                                        <span className="text-xs font-black uppercase tracking-widest text-white block">
                                            Elige tu ruta y destino
                                        </span>
                                        <span className="text-[11px] text-slate-400">
                                            Tarifas Todo Incluido vigentes a partir del 1 de enero de 2027
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* 3 Shipping Route Cards */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                {(['laredo', 'greensboro', 'tapachula'] as RouteId[]).map((id) => {
                                    const r = SHIPPING_ROUTES[id];
                                    const active = selectedRoute === id;
                                    const Icon = id === 'laredo' ? Truck : id === 'greensboro' ? Ship : Package;
                                    return (
                                        <button
                                            key={id}
                                            type="button"
                                            onClick={() => {
                                                setSelectedRoute(id);
                                                setRouteSuggestion(null);
                                            }}
                                            className={`rounded-2xl p-3.5 text-left border transition-colors cursor-pointer touch-manipulation ${
                                                active
                                                    ? 'bg-gradient-to-br from-blue-600/30 to-indigo-600/20 border-sky-400 shadow-lg shadow-blue-600/15'
                                                    : 'bg-white/[0.03] border-white/10 hover:border-white/25 hover:bg-white/[0.06]'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs font-extrabold text-white">
                                                    {r.flag} {r.name}
                                                </span>
                                                <Icon className={`w-3.5 h-3.5 ${active ? 'text-sky-300' : 'text-slate-500'}`} />
                                            </div>
                                            <div className="mt-1.5 flex items-baseline gap-1">
                                                <span className={`text-lg font-black ${active ? 'text-sky-300' : 'text-white'}`}>
                                                    Q{r.rateQ.toFixed(2)}
                                                </span>
                                                <span className="text-[10px] font-bold text-slate-400">/ libra</span>
                                            </div>
                                            <p className="text-[10px] text-slate-400 mt-1 leading-snug">{r.subtitle}</p>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Destination Selector */}
                            <div>
                                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                                    Departamento de entrega en Guatemala
                                </label>
                                <div className="relative">
                                    <button
                                        type="button"
                                        onClick={() => setDeptoOpen((v) => !v)}
                                        className="w-full flex items-center justify-between bg-[#070f24] hover:bg-[#0b1633] border border-white/15 hover:border-sky-400/50 rounded-xl px-4 py-3 text-left transition-colors cursor-pointer touch-manipulation"
                                    >
                                        <span className={selectedDepto ? 'text-white font-semibold text-sm' : 'text-slate-400 text-sm'}>
                                            {selectedDepto || 'Selecciona tu departamento...'}
                                        </span>
                                        <div className="flex items-center gap-2">
                                            {depto && (
                                                <span
                                                    className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                                        depto.envio === 0 || cargoExpresoIncluded
                                                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                                                            : 'bg-white/10 text-slate-300'
                                                    }`}
                                                >
                                                    {depto.envio === 0
                                                        ? 'GRATIS'
                                                        : cargoExpresoIncluded
                                                        ? 'CARGO EXPRESO GRATIS'
                                                        : `Q${depto.envio}`}
                                                </span>
                                            )}
                                            <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${deptoOpen ? 'rotate-180' : ''}`} />
                                        </div>
                                    </button>

                                    {deptoOpen && (
                                        <div className="absolute top-full left-0 right-0 mt-2 bg-[#0b1530] border border-blue-400/25 rounded-2xl overflow-hidden shadow-2xl z-40">
                                            <div className="p-2 border-b border-white/10">
                                                <input
                                                    type="text"
                                                    value={deptoQuery}
                                                    onChange={(e) => setDeptoQuery(e.target.value)}
                                                    placeholder="Buscar departamento..."
                                                    className="w-full bg-[#060c1f] border border-white/10 rounded-xl px-3 py-2 text-base sm:text-xs text-white placeholder:text-slate-500 outline-none focus:border-sky-400"
                                                />
                                            </div>
                                            <div className="max-h-56 overflow-y-auto">
                                                {filteredDeptos.map((d) => (
                                                    <button
                                                        key={d.nombre}
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedDepto(d.nombre);
                                                            setDeptoOpen(false);
                                                            setDeptoQuery('');
                                                        }}
                                                        className={`w-full px-4 py-2.5 text-left hover:bg-blue-500/15 flex items-center justify-between text-sm transition-colors cursor-pointer touch-manipulation ${
                                                            selectedDepto === d.nombre ? 'bg-blue-600/20 text-white font-bold' : 'text-slate-200'
                                                        }`}
                                                    >
                                                        <span>{d.nombre}</span>
                                                        {d.envio === 0 ? (
                                                            <span className="text-[10px] font-black text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded-full">
                                                                GRATIS
                                                            </span>
                                                        ) : (
                                                            <span className="text-[11px] text-slate-400">Q{d.envio}</span>
                                                        )}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2 mt-2.5">
                                    {DEPARTAMENTOS.filter((d) => d.destacada).map((d) => (
                                        <button
                                            key={d.nombre}
                                            type="button"
                                            onClick={() => {
                                                setSelectedDepto(d.nombre);
                                                setDeptoOpen(false);
                                            }}
                                            className={`text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full border transition-colors cursor-pointer touch-manipulation ${
                                                selectedDepto === d.nombre
                                                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                                                    : 'bg-white/[0.04] border-white/10 text-slate-400 hover:border-emerald-400/40 hover:text-emerald-300'
                                            }`}
                                        >
                                            {d.nombre} — GRATIS
                                        </button>
                                    ))}
                                    {selectedRoute === 'laredo' && (
                                        <span className="text-[10px] font-bold text-sky-300/90 ml-auto">
                                            Laredo ≥ 5 lb: Cargo Expreso incluido
                                        </span>
                                    )}
                                </div>
                            </div>
                        </section>

                        {/* Step 2: Add Products (100% Real Screenshot Vision OR Link) */}
                        <section
                            ref={step2Ref}
                            className="relative z-10 rounded-3xl bg-[#0a142d]/95 border border-white/10 p-4 sm:p-6 space-y-4"
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-3">
                                    <span className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-sky-400 flex items-center justify-center text-xs font-black text-white shadow-md shadow-blue-500/30">
                                        2
                                    </span>
                                    <div>
                                        <span className="text-xs font-black uppercase tracking-widest text-white block">
                                            Agrega tus productos
                                        </span>
                                        <span className="text-[11px] text-slate-400">
                                            Pega el enlace del producto o sube una captura de pantalla (100% exacto)
                                        </span>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={addManualProduct}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-200 transition cursor-pointer touch-manipulation"
                                >
                                    <Plus className="w-3.5 h-3.5 text-sky-400" />
                                    Agregar manual
                                </button>
                            </div>

                            {/* Mode Switcher Tabs: Link (default) vs Captura (100% Real) */}
                            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#060c1f] border border-white/10">
                                <button
                                    type="button"
                                    onClick={() => setInputMode('link')}
                                    className={`flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-2.5 sm:px-3 py-2.5 text-xs font-black transition-colors cursor-pointer touch-manipulation ${
                                        inputMode === 'link'
                                            ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-lg shadow-blue-600/20'
                                            : 'text-slate-300 hover:bg-white/5 hover:text-white'
                                    }`}
                                >
                                    <Link2 className="w-4 h-4 shrink-0" />
                                    <span>Pegar Enlace</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setInputMode('screenshot')}
                                    className={`flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-2.5 sm:px-3 py-2.5 text-xs font-black transition-colors cursor-pointer touch-manipulation ${
                                        inputMode === 'screenshot'
                                            ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-[#04131c] shadow-lg shadow-emerald-500/20'
                                            : 'text-slate-300 hover:bg-white/5 hover:text-white'
                                    }`}
                                >
                                    <Camera className="w-4 h-4 shrink-0" />
                                    <span>Captura</span>
                                    <span
                                        className={`hidden sm:inline-block rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wide ${
                                            inputMode === 'screenshot'
                                                ? 'bg-[#04131c]/20 text-[#04131c]'
                                                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                                        }`}
                                    >
                                        100% Real
                                    </span>
                                </button>
                            </div>

                            {/* MODE A: 100% Real Screenshot Upload / Paste / Drag & Drop */}
                            {inputMode === 'screenshot' ? (
                                <div className="space-y-3">
                                    {/* Native sr-only file input paired with <label htmlFor> for 100% iOS Safari / Android WebView reliability */}
                                    <input
                                        id="youbox-screenshot-input"
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        className="sr-only"
                                        onChange={(e) => {
                                            const files = Array.from(e.target.files || []);
                                            if (files.length > 0) {
                                                void handleScreenshotBlobs(files);
                                            }
                                            e.target.value = '';
                                        }}
                                    />

                                    <div
                                        onDragOver={(e) => {
                                            e.preventDefault();
                                            setIsDraggingImg(true);
                                        }}
                                        onDragLeave={() => setIsDraggingImg(false)}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            setIsDraggingImg(false);
                                            const files = Array.from(e.dataTransfer.files || []);
                                            if (files.length > 0) {
                                                void handleScreenshotBlobs(files);
                                            }
                                        }}
                                        className={`relative rounded-2xl border-2 border-dashed p-5 sm:p-6 text-center transition-colors ${
                                            isDraggingImg
                                                ? 'border-emerald-400 bg-emerald-500/15'
                                                : 'border-emerald-400/35 bg-[#070f24]'
                                        }`}
                                    >
                                        <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center mx-auto mb-3">
                                            {products.some((p) => p.loading) ? (
                                                <Loader2 className="w-6 h-6 text-emerald-300 animate-spin" />
                                            ) : (
                                                <Camera className="w-6 h-6 text-emerald-300" />
                                            )}
                                        </div>

                                        <p className="text-sm sm:text-base font-black text-white">
                                            Sube una captura del producto o de tu carrito completo
                                        </p>
                                        <p className="text-xs text-slate-300 mt-1 max-w-md mx-auto leading-relaxed">
                                            Lee el <strong className="text-emerald-300">precio exacto en pantalla</strong> de Amazon, Shein, Temu, Walmart, Zara o cualquier app.
                                        </p>

                                        <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4">
                                            <label
                                                htmlFor="youbox-screenshot-input"
                                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 active:scale-[0.98] hover:brightness-110 text-[#04131c] font-black uppercase tracking-wider text-xs px-5 py-3 shadow-lg shadow-emerald-500/20 transition cursor-pointer touch-manipulation"
                                            >
                                                <Upload className="w-4 h-4" />
                                                Elegir Captura(s)
                                            </label>

                                            <button
                                                type="button"
                                                onClick={handlePasteScreenshotButton}
                                                className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 text-white font-bold text-xs px-4 py-3 transition cursor-pointer touch-manipulation"
                                            >
                                                <ClipboardPaste className="w-4 h-4 text-sky-300" />
                                                Pegar (Ctrl+V)
                                            </button>
                                        </div>

                                        <p className="text-[10px] text-slate-400 mt-3 flex items-center justify-center gap-1.5">
                                            <ImageIcon className="w-3 h-3 text-emerald-400 shrink-0" />
                                            <span>PNG, JPG o WEBP · En PC también puedes pegar con Ctrl+V</span>
                                        </p>
                                    </div>

                                    {clipboardHint && (
                                        <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-400/25 px-3.5 py-2 text-xs text-amber-200">
                                            <Info className="w-4 h-4 text-amber-300 shrink-0" />
                                            <span>{clipboardHint}</span>
                                        </div>
                                    )}

                                    {screenshotBanner && (
                                        <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-4 py-2.5 text-xs text-emerald-200">
                                            <span className="flex items-center gap-2 font-bold">
                                                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                                                {screenshotBanner}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setScreenshotBanner(null)}
                                                className="text-[10px] font-bold text-emerald-300/80 hover:text-white cursor-pointer"
                                            >
                                                OK
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                /* MODE B: Paste Product Link */
                                <div className="space-y-3">
                                    <div className="flex flex-col sm:flex-row gap-2.5">
                                        <div className="relative flex-1 flex items-center">
                                            <Globe className="w-4 h-4 text-sky-400/70 absolute left-3.5 pointer-events-none" />
                                            <input
                                                ref={urlInputRef}
                                                type="url"
                                                inputMode="url"
                                                autoComplete="off"
                                                autoCorrect="off"
                                                spellCheck={false}
                                                value={urlInput}
                                                onChange={(e) => {
                                                    setUrlInput(e.target.value);
                                                    if (urlPasteHint) setUrlPasteHint(null);
                                                }}
                                                onKeyDown={(e) => e.key === 'Enter' && addProduct()}
                                                placeholder="https://www.amazon.com/dp/... o enlace de tienda"
                                                className="w-full bg-[#070f24] border border-white/15 focus:border-sky-400 rounded-xl pl-10 pr-24 py-3 text-base sm:text-sm text-white placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-sky-400/20"
                                            />
                                            <button
                                                type="button"
                                                onClick={handlePasteClipboard}
                                                className="absolute right-2 inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 transition cursor-pointer touch-manipulation"
                                                title="Pegar desde el portapapeles"
                                            >
                                                <ClipboardPaste className="w-3.5 h-3.5" />
                                                Pegar
                                            </button>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => addProduct()}
                                            disabled={!urlInput.trim()}
                                            className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 via-blue-500 to-sky-500 hover:brightness-110 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed text-white font-black uppercase tracking-wider text-xs px-6 py-3.5 rounded-xl shadow-lg shadow-blue-600/25 transition shrink-0 cursor-pointer touch-manipulation"
                                        >
                                            <Sparkles className="w-4 h-4" />
                                            Analizar Link
                                        </button>
                                    </div>

                                    {urlPasteHint && (
                                        <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-400/25 px-3.5 py-2 text-xs text-amber-200">
                                            <Info className="w-4 h-4 text-amber-300 shrink-0" />
                                            <span>{urlPasteHint}</span>
                                        </div>
                                    )}

                                    <div className="flex items-start gap-2.5 bg-blue-500/10 border border-blue-400/20 rounded-xl px-4 py-2.5">
                                        <Info className="w-4 h-4 text-sky-400 mt-0.5 shrink-0" />
                                        <p className="text-xs text-slate-300 leading-relaxed">
                                            Si una tienda bloquea el precio automático o estás desde una app móvil, usa{' '}
                                            <button
                                                type="button"
                                                onClick={() => setInputMode('screenshot')}
                                                className="font-bold text-emerald-300 underline hover:text-emerald-200 cursor-pointer"
                                            >
                                                Captura de Pantalla (100% real)
                                            </button>{' '}
                                            para leer el precio exacto al instante.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* Mexican Store Auto-Route Suggestion */}
                            {routeSuggestion && selectedRoute !== routeSuggestion.route && (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sky-500/10 border border-sky-400/30 px-4 py-2.5 text-xs">
                                    <span className="text-sky-200 font-medium">
                                        🇲🇽 Detectamos productos de <strong>{routeSuggestion.store}</strong>. Puedes traerlos por ruta <strong>México a Q35.00/lb</strong>.
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedRoute('tapachula');
                                            setRouteSuggestion(null);
                                        }}
                                        className="rounded-lg bg-sky-400 text-[#050a18] font-black px-3 py-1 text-[11px] hover:brightness-110 transition cursor-pointer touch-manipulation"
                                    >
                                        Cambiar a México (Q35/lb)
                                    </button>
                                </div>
                            )}

                            {/* Product Cards */}
                            {products.length > 0 ? (
                                <div className="space-y-3.5 pt-1">
                                    {products.map((product) => (
                                        <ProductCard
                                            key={product.id}
                                            product={product}
                                            routeRateQ={activeRoute.rateQ}
                                            isEditing={editingId === product.id}
                                            onEdit={() => setEditingId(editingId === product.id ? null : product.id)}
                                            onRemove={() => removeProduct(product.id)}
                                            onUpdate={(field, value) => updateProduct(product.id, field, value)}
                                            onSwitchToScreenshot={() => {
                                                setInputMode('screenshot');
                                                step2Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                            }}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <div className="py-7 text-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02]">
                                    <ShoppingCart className="w-9 h-9 text-slate-600 mx-auto mb-2" />
                                    <p className="text-slate-300 text-sm font-bold">Tu cotización está vacía</p>
                                    <p className="text-slate-500 text-xs mt-1 max-w-sm mx-auto">
                                        Sube una captura de pantalla de tu producto o carrito, o pega un enlace para calcular tu envío Todo Incluido.
                                    </p>
                                    <div className="flex flex-wrap justify-center gap-1.5 mt-3.5">
                                        {['Amazon', 'Shein MX', 'Temu', 'Walmart', 'Best Buy', 'Zara', 'eBay', 'Apple'].map((st) => (
                                            <span
                                                key={st}
                                                className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold text-slate-400"
                                            >
                                                {st}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </section>

                        {/* Step 3: Modality */}
                        {validProducts.length > 0 && (
                            <section className="rounded-3xl bg-[#0a142d]/95 border border-white/10 p-4 sm:p-6">
                                <div className="flex items-center gap-3 mb-4">
                                    <span className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-sky-400 flex items-center justify-center text-xs font-black text-white shadow-md shadow-blue-500/30">
                                        3
                                    </span>
                                    <span className="text-xs font-black uppercase tracking-widest text-white">
                                        Modalidad de compra
                                    </span>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setWeBuyIt(false)}
                                        className={`flex items-center gap-3.5 p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                                            !weBuyIt
                                                ? 'border-sky-400 bg-blue-500/15 text-white'
                                                : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/20'
                                        }`}
                                    >
                                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${!weBuyIt ? 'bg-sky-400 text-[#050a18]' : 'bg-white/10 text-slate-400'}`}>
                                            <Package className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <p className="font-black text-xs uppercase tracking-wide">Yo lo compro</p>
                                            <p className="text-[11px] text-slate-400 mt-0.5">Pagas en la tienda y lo envías a tu casillero</p>
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setWeBuyIt(true)}
                                        className={`flex items-center gap-3.5 p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                                            weBuyIt
                                                ? 'border-emerald-400 bg-emerald-500/15 text-white'
                                                : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/20'
                                        }`}
                                    >
                                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${weBuyIt ? 'bg-emerald-400 text-[#050a18]' : 'bg-white/10 text-slate-400'}`}>
                                            {weBuyIt ? <Check className="w-4 h-4" /> : <ShoppingCart className="w-4 h-4" />}
                                        </div>
                                        <div>
                                            <p className="font-black text-xs uppercase tracking-wide">Lo compramos por ti</p>
                                            <p className="text-[11px] text-slate-400 mt-0.5">Servicio asistido (+17% gestión de compra)</p>
                                        </div>
                                    </button>
                                </div>
                            </section>
                        )}
                    </div>

                    {/* RIGHT COLUMN — Modern Smart Receipt */}
                    <aside className="lg:sticky lg:top-20">
                        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden text-slate-800 border border-white/80">
                            {/* Receipt Header */}
                            <div className="bg-gradient-to-r from-[#071535] to-[#0d2252] px-6 py-5 text-white">
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-black uppercase tracking-[0.26em] text-sky-300">
                                        Resumen Inteligente
                                    </span>
                                    <span className="rounded-full bg-amber-400/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-black text-amber-300">
                                        TODO INCLUIDO
                                    </span>
                                </div>
                                <p className="text-base font-black tracking-tight mt-1.5">
                                    {activeRoute.flag} Ruta {activeRoute.name} · Q{activeRoute.rateQ.toFixed(2)}/lb
                                </p>
                                <p className="text-[11px] text-blue-200/80 mt-0.5">
                                    Destino: {selectedDepto || 'Sin seleccionar'} · Cambio Q{TASA_CAMBIO.toFixed(2)}
                                </p>
                            </div>

                            {/* Line Items */}
                            <div className="px-6 py-4 space-y-3">
                                {validProducts.length > 0 ? (
                                    <>
                                        <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                                            {validProducts.map((p, i) => (
                                                <div key={p.id} className="flex justify-between items-start gap-3 text-sm border-b border-slate-100 pb-2.5">
                                                    <div className="min-w-0">
                                                        <span className="text-[9px] font-black text-blue-600 uppercase tracking-wider">
                                                            Producto {i + 1} {p.store ? `· ${p.store}` : ''}
                                                        </span>
                                                        <p className="text-xs font-bold text-slate-800 leading-snug line-clamp-2 mt-0.5">
                                                            {p.title}
                                                        </p>
                                                        <span className="text-[10px] text-slate-500">
                                                            ${p.priceUsd.toFixed(2)} × {p.quantity} ud · {roundUpLbs(p.weightLbs) * p.quantity} {roundUpLbs(p.weightLbs) * p.quantity === 1 ? 'lb' : 'lbs'}
                                                        </span>
                                                    </div>
                                                    <span className="font-extrabold text-sm text-slate-900 shrink-0">
                                                        Q{(p.priceUsd * p.quantity * TASA_CAMBIO).toFixed(2)}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>

                                        {/* Logistics */}
                                        <div className="flex justify-between items-start border-b border-slate-100 pb-2.5 pt-1">
                                            <div>
                                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                                                    Flete Todo Incluido
                                                </span>
                                                <span className="text-[11px] text-slate-500">
                                                    {totalWeightLbs} {totalWeightLbs === 1 ? 'lb' : 'lbs'} @ Q{activeRoute.rateQ.toFixed(2)} / lb
                                                </span>
                                            </div>
                                            <span className="font-extrabold text-sm text-slate-900">
                                                Q{totalLogistica.toFixed(2)}
                                            </span>
                                        </div>

                                        {/* Delivery */}
                                        <div className="flex justify-between items-start border-b border-slate-100 pb-2.5">
                                            <div>
                                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                                                    Entrega en Guatemala
                                                </span>
                                                <span className="text-[11px] font-semibold text-emerald-600">
                                                    {cargoExpresoIncluded
                                                        ? `${selectedDepto} · Cargo Expreso ≥ 5 lb`
                                                        : selectedDepto || 'Sin destino'}
                                                </span>
                                            </div>
                                            <span className={`font-extrabold text-sm ${costoEntrega === 0 ? 'text-emerald-600' : 'text-slate-900'}`}>
                                                {costoEntrega === 0 ? 'GRATIS' : `Q${costoEntrega.toFixed(2)}`}
                                            </span>
                                        </div>

                                        {/* Concierge fee if active */}
                                        {weBuyIt && (
                                            <div className="flex justify-between items-start border-b border-slate-100 pb-2.5">
                                                <div>
                                                    <span className="text-[10px] font-black text-emerald-600 uppercase tracking-wider block">
                                                        Lo compramos por ti
                                                    </span>
                                                    <span className="text-[11px] text-slate-500">Gestión corporativa (+17%)</span>
                                                </div>
                                                <span className="font-extrabold text-sm text-slate-900">
                                                    Q{conciergeFee.toFixed(2)}
                                                </span>
                                            </div>
                                        )}
                                    </>
                                ) : (
                                    <div className="py-7 text-center space-y-1.5">
                                        <Package className="w-9 h-9 text-slate-300 mx-auto" />
                                        <p className="text-slate-500 text-xs font-semibold">
                                            Sube una captura o pega un enlace para calcular tu cotización
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Grand Total */}
                            <div className="px-6 pb-4">
                                <div className="rounded-2xl bg-gradient-to-br from-[#071535] to-[#0f2454] p-5 text-center text-white shadow-lg">
                                    <span className="text-[10px] font-black uppercase tracking-[0.25em] text-sky-300 block">
                                        Total Estimado
                                    </span>
                                    <span className="text-3xl sm:text-4xl font-black tracking-tight mt-1 block">
                                        Q{grandTotal.toFixed(2)}
                                    </span>
                                    {cargoExpresoIncluded && (
                                        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-400/20 border border-emerald-400/40 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                            <CheckCircle2 className="w-3 h-3" />
                                            Incluye envío Cargo Expreso (≥ 5 lb)
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Notice */}
                            <div className="mx-5 mb-4 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 flex items-start gap-2">
                                <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                                <p className="text-[10px] text-amber-800 leading-relaxed">
                                    <strong>Cotización referencial.</strong> El monto final se confirma según el precio real de factura y el peso físico recibido en bodega.
                                </p>
                            </div>

                            {/* CTA */}
                            <div className="px-5 pb-5 space-y-2">
                                <button
                                    type="button"
                                    onClick={handleWhatsApp}
                                    disabled={!canOrder}
                                    className="w-full flex items-center justify-center gap-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black uppercase tracking-wider text-xs py-3.5 rounded-xl shadow-lg shadow-blue-600/25 transition-all cursor-pointer"
                                >
                                    <MessageCircle className="w-4 h-4" />
                                    {!selectedDepto
                                        ? 'Selecciona un destino'
                                        : validProducts.length === 0
                                        ? 'Agrega un producto'
                                        : 'Realizar Pedido por WhatsApp'}
                                </button>
                                <Link
                                    to="/register"
                                    className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 py-2.5 text-[11px] font-extrabold text-slate-700 transition"
                                >
                                    ¿Aún no tienes casillero? Créalo gratis aquí
                                </Link>
                            </div>
                        </div>
                    </aside>
                </div>
            </main>
        </div>
    );
}

/* ─── Product Card Component ─────────────────────────────────── */
interface ProductCardProps {
    key?: string;
    product: CartProduct;
    routeRateQ: number;
    isEditing: boolean;
    onEdit: () => void;
    onRemove: () => void;
    onUpdate: (field: keyof CartProduct, value: any) => void;
    onSwitchToScreenshot?: () => void;
}

function ProductCard({
    product,
    routeRateQ,
    isEditing,
    onEdit,
    onRemove,
    onUpdate,
    onSwitchToScreenshot,
}: ProductCardProps) {
    if (product.loading) {
        return (
            <div className="flex items-center gap-3.5 p-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10">
                <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white/10 shrink-0 flex items-center justify-center overflow-hidden border border-white/10">
                    {product.imageUrl ? (
                        <>
                            <img src={product.imageUrl} alt="Analizando" className="w-full h-full object-cover opacity-55" />
                            <Loader2 className="w-6 h-6 text-emerald-300 animate-spin absolute" />
                        </>
                    ) : (
                        <Loader2 className="w-6 h-6 text-sky-400 animate-spin" />
                    )}
                </div>
                <div className="flex-1 min-w-0 space-y-2 py-1">
                    <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{product.loadingLabel || 'Analizando enlace en tiempo real...'}</span>
                    </div>
                    <div className="h-2.5 bg-white/10 rounded w-3/4" />
                    <div className="flex gap-2">
                        <div className="h-6 bg-white/10 rounded-lg w-20" />
                        <div className="h-6 bg-white/10 rounded-lg w-20" />
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onRemove}
                    className="p-2 rounded-xl bg-white/10 hover:bg-red-500/25 text-slate-300 hover:text-red-300 transition shrink-0 cursor-pointer touch-manipulation"
                    title="Cancelar"
                    aria-label="Cancelar búsqueda"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>
        );
    }

    if (product.error) {
        return (
            <div className="flex items-center gap-3.5 p-4 rounded-2xl border border-red-500/25 bg-red-500/10">
                <AlertCircle className="w-7 h-7 text-red-400 shrink-0" />
                <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-red-300">{product.error}</p>
                    {product.url && <p className="text-[11px] text-slate-400 mt-0.5 truncate">{product.url}</p>}
                </div>
                <button
                    type="button"
                    onClick={onRemove}
                    className="text-red-300 hover:text-red-200 p-2 rounded-lg hover:bg-red-500/20 transition cursor-pointer"
                    title="Eliminar"
                >
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>
        );
    }

    const sourceBadge =
        product.source === 'screenshot_ai'
            ? { label: 'Captura 100% Real', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' }
            : product.source === 'live_page'
            ? { label: 'Verificado en tienda', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30' }
            : product.source === 'web_search_ai'
            ? { label: 'Búsqueda Web IA', cls: 'bg-sky-500/15 text-sky-300 border-sky-400/30' }
            : product.source === 'manual'
            ? { label: 'Manual', cls: 'bg-white/10 text-slate-300 border-white/15' }
            : { label: 'Estimado IA', cls: 'bg-amber-500/15 text-amber-300 border-amber-400/30' };

    return (
        <div className="rounded-2xl border border-white/10 bg-[#070f24]/90 overflow-hidden transition-all hover:border-blue-400/30">
            <div className="flex gap-3.5 p-4">
                {/* Product Image */}
                <div className="w-20 h-20 rounded-xl bg-white overflow-hidden shrink-0 border border-white/10 flex items-center justify-center">
                    {product.imageUrl ? (
                        <img
                            src={product.imageUrl}
                            alt={product.title}
                            className="w-full h-full object-contain p-1"
                            onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                            }}
                        />
                    ) : (
                        <Package className="w-8 h-8 text-slate-400" />
                    )}
                </div>

                {/* Product Info */}
                <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        {product.store && product.source !== 'manual' && (
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-300 bg-white/10 px-2 py-0.5 rounded-md">
                                {product.store}
                            </span>
                        )}
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${sourceBadge.cls}`}>
                            {sourceBadge.label}
                        </span>
                    </div>

                    <p className="text-sm font-bold text-white leading-snug line-clamp-2">{product.title}</p>

                    {product.url && (
                        <a
                            href={product.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] text-sky-400/80 hover:text-sky-300 mt-0.5 max-w-full"
                        >
                            <span className="truncate max-w-[260px]">{product.url}</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        </a>
                    )}

                    {product.priceUsd === 0 && product.source !== 'manual' && onSwitchToScreenshot && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-400/25 px-2.5 py-1.5 text-[11px] text-amber-200">
                            <span>Esta tienda ocultó el precio automático.</span>
                            <button
                                type="button"
                                onClick={onSwitchToScreenshot}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-black text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                            >
                                <Camera className="w-3 h-3" />
                                Subir captura (100%)
                            </button>
                        </div>
                    )}

                    {!isEditing && (
                        <div className="flex flex-wrap items-center gap-2 mt-3">
                            <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-1.5">
                                <p className="text-[9px] text-emerald-300 uppercase font-bold">Precio USD</p>
                                <p className="text-sm font-black text-emerald-300">${product.priceUsd.toFixed(2)}</p>
                            </div>
                            <div className="bg-blue-500/10 border border-blue-400/25 rounded-xl px-3 py-1.5">
                                <p className="text-[9px] text-sky-300 uppercase font-bold">Peso · Flete</p>
                                <p className="text-sm font-black text-sky-300">
                                    {roundUpLbs(product.weightLbs)} {roundUpLbs(product.weightLbs) === 1 ? 'lb' : 'lbs'}{' '}
                                    <span className="text-[10px] font-bold text-slate-400">
                                        (Q{(roundUpLbs(product.weightLbs) * product.quantity * routeRateQ).toFixed(0)})
                                    </span>
                                </p>
                            </div>

                            {/* Inline Quantity Stepper */}
                            <div className="inline-flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-xl px-2 py-1.5">
                                <button
                                    type="button"
                                    onClick={() => onUpdate('quantity', Math.max(1, product.quantity - 1))}
                                    className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 cursor-pointer"
                                    aria-label="Disminuir cantidad"
                                >
                                    <Minus className="w-3 h-3" />
                                </button>
                                <span className="text-xs font-black text-white w-5 text-center">{product.quantity}</span>
                                <button
                                    type="button"
                                    onClick={() => onUpdate('quantity', Math.min(20, product.quantity + 1))}
                                    className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 cursor-pointer"
                                    aria-label="Aumentar cantidad"
                                >
                                    <Plus className="w-3 h-3" />
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Actions */}
                <div className="flex flex-col gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={onEdit}
                        className={`p-2 rounded-xl transition-all cursor-pointer ${
                            isEditing
                                ? 'bg-blue-600 text-white'
                                : 'bg-white/6 hover:bg-blue-500/20 hover:text-sky-300 text-slate-400'
                        }`}
                        title="Editar valores"
                    >
                        <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={onRemove}
                        className="p-2 rounded-xl bg-white/6 hover:bg-red-500/20 hover:text-red-400 text-slate-400 transition-all cursor-pointer"
                        title="Eliminar"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>

            {/* Edit Panel */}
            {isEditing && (
                <div className="border-t border-white/10 bg-white/[0.03] px-4 py-4 space-y-3">
                    <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black uppercase tracking-widest text-sky-300 flex items-center gap-1.5">
                            <Edit3 className="w-3 h-3" /> Editar producto
                        </p>
                        <button
                            type="button"
                            onClick={onEdit}
                            className="text-[11px] font-bold text-emerald-300 hover:underline cursor-pointer"
                        >
                            Listo
                        </button>
                    </div>
                    <div>
                        <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">
                            Nombre del producto
                        </label>
                        <input
                            type="text"
                            value={product.title}
                            onChange={(e) => onUpdate('title', e.target.value)}
                            className="w-full bg-white/8 border border-white/15 focus:border-sky-400 rounded-xl px-3 py-2 text-base sm:text-xs font-semibold text-white outline-none"
                        />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        <div>
                            <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">Precio USD ($)</label>
                            <input
                                type="number"
                                inputMode="decimal"
                                value={product.priceUsd}
                                onChange={(e) => onUpdate('priceUsd', Math.max(0, parseFloat(e.target.value) || 0))}
                                className="w-full bg-white/8 border border-white/15 focus:border-emerald-400 rounded-xl px-2.5 sm:px-3 py-2 text-base sm:text-sm font-bold text-emerald-300 outline-none"
                                step="0.01"
                                min="0"
                            />
                        </div>
                        <div>
                            <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">Peso (lbs)</label>
                            <input
                                type="number"
                                inputMode="numeric"
                                value={roundUpLbs(product.weightLbs)}
                                onChange={(e) => onUpdate('weightLbs', roundUpLbs(parseFloat(e.target.value) || 1))}
                                className="w-full bg-white/8 border border-white/15 focus:border-sky-400 rounded-xl px-2.5 sm:px-3 py-2 text-base sm:text-sm font-bold text-sky-300 outline-none"
                                step="1"
                                min="1"
                            />
                        </div>
                        <div>
                            <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">Cantidad</label>
                            <input
                                type="number"
                                inputMode="numeric"
                                value={product.quantity}
                                onChange={(e) => onUpdate('quantity', Math.max(1, parseInt(e.target.value, 10) || 1))}
                                className="w-full bg-white/8 border border-white/15 focus:border-white/40 rounded-xl px-2.5 sm:px-3 py-2 text-base sm:text-sm font-bold text-white outline-none"
                                min="1"
                                max="20"
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
