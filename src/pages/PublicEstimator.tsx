import React, { useMemo, useState } from 'react';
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
    { nombre: 'Suchitepéquez (Mazate)', envio: 0, destacada: true },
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

type ExtractSource = 'live_page' | 'web_search_ai' | 'ai_estimate' | 'manual';

interface CartProduct {
    id: string;
    url: string;
    title: string;
    priceUsd: number;
    weightLbs: number;
    imageUrl: string | null;
    quantity: number;
    loading: boolean;
    store?: string;
    source?: ExtractSource;
    confidence?: 'high' | 'medium' | 'low';
    error?: string;
}

function randomId() {
    return Math.random().toString(36).substring(2, 9);
}

export function PublicEstimator() {
    const [selectedRoute, setSelectedRoute] = useState<RouteId>('laredo');
    const [routeSuggestion, setRouteSuggestion] = useState<{ route: RouteId; store: string } | null>(null);
    const [selectedDepto, setSelectedDepto] = useState('Quetzaltenango');
    const [deptoOpen, setDeptoOpen] = useState(false);
    const [deptoQuery, setDeptoQuery] = useState('');
    const [weBuyIt, setWeBuyIt] = useState(false);

    const [urlInput, setUrlInput] = useState('');
    const [products, setProducts] = useState<CartProduct[]>([]);
    const [editingId, setEditingId] = useState<string | null>(null);

    const activeRoute = SHIPPING_ROUTES[selectedRoute];
    const depto = DEPARTAMENTOS.find((d) => d.nombre === selectedDepto);

    const validProducts = useMemo(
        () => products.filter((p) => !p.loading && !p.error),
        [products]
    );

    const totalWeightLbs = useMemo(
        () => validProducts.reduce((sum, p) => sum + p.weightLbs * p.quantity, 0),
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
        () => validProducts.reduce((sum, p) => sum + p.weightLbs * p.quantity * activeRoute.rateQ, 0),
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

    const handlePasteClipboard = async () => {
        try {
            const text = await navigator.clipboard.readText();
            if (text && text.trim()) {
                setUrlInput(text.trim());
            }
        } catch {
            // Clipboard permission denied — user can paste manually
        }
    };

    const addProduct = async (overrideUrl?: string) => {
        const rawUrl = (overrideUrl ?? urlInput).trim();
        if (!rawUrl) return;
        const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
        const id = randomId();
        const newProduct: CartProduct = {
            id,
            url: normalizedUrl,
            title: 'Leyendo página y verificando precio real...',
            priceUsd: 0,
            weightLbs: 1,
            imageUrl: null,
            quantity: 1,
            loading: true,
        };
        setProducts((prev) => [newProduct, ...prev]);
        setUrlInput('');

        try {
            const response = await fetch('/api/extract-link', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: normalizedUrl }),
            });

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
                              weightLbs: Number(data.estimatedWeightLbs) || 1,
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
            setProducts((prev) =>
                prev.map((p) =>
                    p.id === id
                        ? {
                              ...p,
                              loading: false,
                              title: 'No se pudo leer el enlace automáticamente',
                              error: err.message || 'Error al analizar el enlace',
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
        setProducts((prev) => prev.filter((p) => p.id !== id));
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
                    `   ⚖️ ${(p.weightLbs * p.quantity).toFixed(1)} lbs × Q${activeRoute.rateQ.toFixed(2)}/lb = Q${(p.weightLbs * p.quantity * activeRoute.rateQ).toFixed(2)}`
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
        <div className="min-h-screen bg-[#050a18] text-slate-200 font-sans selection:bg-blue-500/30">
            {/* Ambient Background */}
            <div className="fixed inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-36 left-1/4 w-[520px] h-[520px] rounded-full bg-blue-600/20 blur-[140px]" />
                <div className="absolute bottom-[-15%] right-[-10%] w-[480px] h-[480px] rounded-full bg-indigo-600/15 blur-[130px]" />
                <div className="absolute top-[40%] -left-24 w-[360px] h-[360px] rounded-full bg-cyan-500/10 blur-[110px]" />
            </div>

            {/* Top Navbar */}
            <header className="relative border-b border-white/10 bg-[#070f24]/85 backdrop-blur-xl sticky top-0 z-30">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3">
                    <Link
                        to="/inicio"
                        className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 hover:text-white transition"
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
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-400/25 bg-blue-500/10 px-3 py-2 text-xs font-bold text-sky-300 hover:bg-blue-500/20 hover:text-white transition"
                    >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Tarifas y T&C</span>
                    </Link>
                </div>
            </header>

            <main className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9">
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_390px] gap-7 items-start">
                    {/* LEFT COLUMN */}
                    <div className="space-y-6">
                        {/* Step 1: Route & Destination */}
                        <section className="relative z-20 rounded-3xl bg-white/[0.04] border border-white/10 p-5 sm:p-6 backdrop-blur-xl space-y-5">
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
                                            className={`rounded-2xl p-3.5 text-left border transition-all cursor-pointer ${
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
                                        className="w-full flex items-center justify-between bg-[#070f24] hover:bg-[#0b1633] border border-white/15 hover:border-sky-400/50 rounded-xl px-4 py-3 text-left transition-all cursor-pointer"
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
                                                    className="w-full bg-[#060c1f] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-sky-400"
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
                                                        className={`w-full px-4 py-2.5 text-left hover:bg-blue-500/15 flex items-center justify-between text-sm transition-colors cursor-pointer ${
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
                                            className={`text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full border transition-all cursor-pointer ${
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

                        {/* Step 2: Paste Product Link */}
                        <section className="relative z-10 rounded-3xl bg-white/[0.04] border border-white/10 p-5 sm:p-6 backdrop-blur-xl space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-3">
                                    <span className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-sky-400 flex items-center justify-center text-xs font-black text-white shadow-md shadow-blue-500/30">
                                        2
                                    </span>
                                    <div>
                                        <span className="text-xs font-black uppercase tracking-widest text-white block">
                                            Pega el enlace del producto
                                        </span>
                                        <span className="text-[11px] text-slate-400">
                                            Lectura directa de tienda + búsqueda web inteligente en tiempo real
                                        </span>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={addManualProduct}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-200 transition cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5 text-sky-400" />
                                    Agregar manual
                                </button>
                            </div>

                            {/* URL Bar */}
                            <div className="flex flex-col sm:flex-row gap-2.5">
                                <div className="relative flex-1 flex items-center">
                                    <Globe className="w-4 h-4 text-sky-400/70 absolute left-3.5 pointer-events-none" />
                                    <input
                                        type="url"
                                        value={urlInput}
                                        onChange={(e) => setUrlInput(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && addProduct()}
                                        placeholder="https://www.amazon.com/dp/... o enlace de cualquier tienda"
                                        className="w-full bg-[#070f24] border border-white/15 focus:border-sky-400 rounded-xl pl-10 pr-24 py-3.5 text-sm text-white placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-sky-400/20 transition-all"
                                        disabled={products.some((p) => p.loading)}
                                    />
                                    <button
                                        type="button"
                                        onClick={handlePasteClipboard}
                                        className="absolute right-2 inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 transition cursor-pointer"
                                        title="Pegar desde el portapapeles"
                                    >
                                        <ClipboardPaste className="w-3.5 h-3.5" />
                                        Pegar
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => addProduct()}
                                    disabled={!urlInput.trim() || products.some((p) => p.loading)}
                                    className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 via-blue-500 to-sky-500 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black uppercase tracking-wider text-xs px-6 py-3.5 rounded-xl shadow-lg shadow-blue-600/25 transition-all shrink-0 cursor-pointer"
                                >
                                    {products.some((p) => p.loading) ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Sparkles className="w-4 h-4" />
                                    )}
                                    Analizar Link
                                </button>
                            </div>

                            {/* Mexican Store Auto-Route Suggestion */}
                            {routeSuggestion && selectedRoute !== routeSuggestion.route && (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sky-500/10 border border-sky-400/30 px-4 py-2.5 text-xs">
                                    <span className="text-sky-200 font-medium">
                                        🇲🇽 Detectamos un producto de <strong>{routeSuggestion.store}</strong>. Puedes traerlo por ruta <strong>México a Q35.00/lb</strong>.
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedRoute('tapachula');
                                            setRouteSuggestion(null);
                                        }}
                                        className="rounded-lg bg-sky-400 text-[#050a18] font-black px-3 py-1 text-[11px] hover:brightness-110 transition cursor-pointer"
                                    >
                                        Cambiar a México (Q35/lb)
                                    </button>
                                </div>
                            )}

                            {/* Info Banner */}
                            <div className="flex items-start gap-2.5 bg-blue-500/10 border border-blue-400/20 rounded-xl px-4 py-2.5">
                                <Info className="w-4 h-4 text-sky-400 mt-0.5 shrink-0" />
                                <p className="text-xs text-slate-300 leading-relaxed">
                                    Extraemos título, foto, precio y peso directo de la tienda cuando está disponible, o vía búsqueda web IA. Siempre puedes hacer clic en <strong className="text-white">Editar</strong> para ajustar cualquier valor.
                                </p>
                            </div>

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
                                        />
                                    ))}
                                </div>
                            ) : (
                                <div className="py-9 text-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02]">
                                    <ShoppingCart className="w-10 h-10 text-slate-600 mx-auto mb-2.5" />
                                    <p className="text-slate-300 text-sm font-bold">Tu cotización está vacía</p>
                                    <p className="text-slate-500 text-xs mt-1 max-w-sm mx-auto">
                                        Pega un enlace de Amazon, Shein, eBay, Walmart, Best Buy, Apple o cualquier tienda online.
                                    </p>
                                    <div className="flex flex-wrap justify-center gap-1.5 mt-4">
                                        {['Amazon', 'Shein MX', 'Walmart', 'Best Buy', 'eBay', 'Apple', 'Temu'].map((st) => (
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
                            <section className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 sm:p-6 backdrop-blur-xl">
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
                                                            ${p.priceUsd.toFixed(2)} × {p.quantity} ud · {(p.weightLbs * p.quantity).toFixed(1)} lbs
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
                                                    {totalWeightLbs.toFixed(1)} lbs @ Q{activeRoute.rateQ.toFixed(2)} / lb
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
                                            Agrega un enlace para calcular tu cotización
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
}

function ProductCard({ product, routeRateQ, isEditing, onEdit, onRemove, onUpdate }: ProductCardProps) {
    if (product.loading) {
        return (
            <div className="flex gap-4 p-4 rounded-2xl border border-sky-400/25 bg-blue-500/10 animate-pulse">
                <div className="w-20 h-20 rounded-xl bg-white/10 shrink-0 flex items-center justify-center">
                    <Loader2 className="w-6 h-6 text-sky-400 animate-spin" />
                </div>
                <div className="flex-1 space-y-2 py-1">
                    <div className="text-xs font-bold text-sky-300 flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5" />
                        Analizando enlace en tiempo real...
                    </div>
                    <div className="h-3 bg-white/10 rounded w-3/4" />
                    <div className="flex gap-2 mt-2">
                        <div className="h-7 bg-white/10 rounded-lg w-24" />
                        <div className="h-7 bg-white/10 rounded-lg w-24" />
                    </div>
                </div>
            </div>
        );
    }

    if (product.error) {
        return (
            <div className="flex items-center gap-3.5 p-4 rounded-2xl border border-red-500/25 bg-red-500/10">
                <AlertCircle className="w-7 h-7 text-red-400 shrink-0" />
                <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-red-300">{product.error}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate">{product.url}</p>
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
        product.source === 'live_page'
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

                    {!isEditing && (
                        <div className="flex flex-wrap items-center gap-2 mt-3">
                            <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-1.5">
                                <p className="text-[9px] text-emerald-300 uppercase font-bold">Precio USD</p>
                                <p className="text-sm font-black text-emerald-300">${product.priceUsd.toFixed(2)}</p>
                            </div>
                            <div className="bg-blue-500/10 border border-blue-400/25 rounded-xl px-3 py-1.5">
                                <p className="text-[9px] text-sky-300 uppercase font-bold">Peso · Flete</p>
                                <p className="text-sm font-black text-sky-300">
                                    {product.weightLbs} lb{' '}
                                    <span className="text-[10px] font-bold text-slate-400">
                                        (Q{(product.weightLbs * product.quantity * routeRateQ).toFixed(0)})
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
                            className="w-full bg-white/8 border border-white/15 focus:border-sky-400 rounded-xl px-3 py-2 text-xs font-semibold text-white outline-none"
                        />
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                        <div>
                            <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">Precio USD ($)</label>
                            <input
                                type="number"
                                value={product.priceUsd}
                                onChange={(e) => onUpdate('priceUsd', Math.max(0, parseFloat(e.target.value) || 0))}
                                className="w-full bg-white/8 border border-white/15 focus:border-emerald-400 rounded-xl px-3 py-2 text-sm font-bold text-emerald-300 outline-none"
                                step="0.01"
                                min="0"
                            />
                        </div>
                        <div>
                            <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">Peso (lbs)</label>
                            <input
                                type="number"
                                value={product.weightLbs}
                                onChange={(e) => onUpdate('weightLbs', Math.max(0.1, parseFloat(e.target.value) || 1))}
                                className="w-full bg-white/8 border border-white/15 focus:border-sky-400 rounded-xl px-3 py-2 text-sm font-bold text-sky-300 outline-none"
                                step="0.1"
                                min="0.1"
                            />
                        </div>
                        <div>
                            <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">Cantidad</label>
                            <input
                                type="number"
                                value={product.quantity}
                                onChange={(e) => onUpdate('quantity', Math.max(1, parseInt(e.target.value, 10) || 1))}
                                className="w-full bg-white/8 border border-white/15 focus:border-white/40 rounded-xl px-3 py-2 text-sm font-bold text-white outline-none"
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
