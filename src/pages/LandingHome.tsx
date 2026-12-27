import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Package,
  Truck,
  Ship,
  MapPin,
  ShieldCheck,
  Clock,
  CheckCircle2,
  ArrowRight,
  Calculator,
  Sparkles,
  Phone,
  Mail,
  MessageCircle,
  ChevronDown,
  Menu,
  X,
  ArrowUp,
  UserPlus,
  LogIn,
  Bell,
  Award,
  Globe,
  ExternalLink,
  Boxes,
  Send,
  Building2,
  Zap,
  Layers,
  Copy,
  Check,
  Radar,
  Calendar,
  Info,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

interface EmpresaConfig {
  nombre_empresa: string;
  direccion: string;
  telefono: string;
  email: string;
  sitio_web?: string;
  logo_url?: string;
}

interface TarifaItem {
  id: string;
  bodega_id: string;
  nombre_servicio: string;
  tipo_cobro: string;
  tarifa_q: number;
  bodegas?: { nombre: string; pais: string; ciudad: string } | null;
}

interface SucursalItem {
  id: string;
  nombre: string;
  prefijo_casillero: string;
  activa: boolean;
}

const DEFAULT_EMPRESA: EmpresaConfig = {
  nombre_empresa: 'YOUBOX GT',
  direccion: '13 Avenida 4-60 Zona 3, Local 106, Plaza Monterrey, Quetzaltenango',
  telefono: '56466611',
  email: 'info@youboxgt.com',
  sitio_web: 'youboxgt.com',
  logo_url: 'https://youboxgt.online/wp-content/uploads/2024/10/Manual-de-logo-YouBoxGt-03-1.png',
};

// Tarifas Todo Incluido vigentes a partir del 1 de enero de 2027
const DEFAULT_RATES = {
  laredo: 70,
  greensboro: 59,
  tapachula: 35,
  sheinSobre: 20,
  sheinBolsa: 35,
  sheinCaja: 100,
};

const TARIFF_EFFECTIVE_DATE = 'A partir del 1 de enero de 2027';
const LAREDO_CARGO_EXPRESO_MIN_LBS = 5;

const STORES = [
  { name: 'Amazon', url: 'https://www.amazon.com/' },
  { name: 'Shein', url: 'https://www.shein.com.mx/' },
  { name: 'Temu', url: 'https://www.temu.com/' },
  { name: 'eBay', url: 'https://www.ebay.com/' },
  { name: 'AliExpress', url: 'https://www.aliexpress.us/' },
  { name: 'MercadoLibre', url: 'https://www.mercadolibre.com.mx/' },
  { name: 'Walmart', url: 'https://www.walmart.com/' },
  { name: 'Best Buy', url: 'https://www.bestbuy.com/' },
  { name: 'Nike', url: 'https://www.nike.com/' },
  { name: 'Apple', url: 'https://www.apple.com/' },
];

const FAQS = [
  {
    q: '¿Tiene algún costo abrir o mantener mi casillero?',
    a: 'No. Tu casillero en YouBox GT es 100% gratuito y sin cuotas mensuales. Solo pagas por los paquetes que realmente traes.',
  },
  {
    q: '¿Cómo funcionan las tarifas de Shein desde México?',
    a: 'Envías tus pedidos de Shein México a nuestra bodega en Tapachula, Chiapas. Ofrecemos tarifas fijas por empaque (Sobre, Bolsa o Caja) y tarifa todo incluido de Q35.00 por libra para pedidos más grandes.',
  },
  {
    q: '¿Cómo y cuándo hago una pre-alerta?',
    a: 'Apenas la tienda genere tu número de guía (tracking), inicia sesión en tu panel, haz clic en Pre-Alertar y sube tu factura. Esto acelera la identificación y despacho de tu paquete.',
  },
  {
    q: '¿Entregan en toda Guatemala?',
    a: 'Sí. Retiro sin costo adicional en nuestra Sede Central en Quetzaltenango (Plaza Monterrey) y envío seguro a los 22 departamentos del país por Q35. Además, en Laredo terrestre incluimos envío por Cargo Expreso a partir de 5 lb.',
  },
  {
    q: '¿Pueden comprar por mí si no tengo tarjeta internacional?',
    a: 'Sí. Entra a nuestro Cotizador Inteligente (IA), pega el enlace del producto y activa la modalidad "Lo compramos por ti" para recibir el monto exacto en quetzales.',
  },
];

type RouteId = 'laredo' | 'greensboro' | 'tapachula';
type CalcRoute = 'laredo' | 'greensboro' | 'tapachula' | 'shein_sobre' | 'shein_bolsa' | 'shein_caja';

function formatPhoneDisplay(raw: string) {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 8) return `+502 ${digits.slice(0, 4)}-${digits.slice(4)}`;
  if (digits.length === 11 && digits.startsWith('502')) {
    return `+502 ${digits.slice(3, 7)}-${digits.slice(7)}`;
  }
  return raw.startsWith('+') ? raw : `+502 ${raw}`;
}

function getWhatsAppDigits(raw: string) {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 8) return `502${digits}`;
  return digits || '50256466611';
}

export function LandingHome() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Live Supabase brand data
  const [empresa, setEmpresa] = useState<EmpresaConfig>(DEFAULT_EMPRESA);
  const [rates, setRates] = useState(DEFAULT_RATES);
  const [sucursales, setSucursales] = useState<SucursalItem[]>([
    { id: 'central', nombre: 'Sede Central (Quetzaltenango)', prefijo_casillero: 'YBG', activa: true },
  ]);

  // Interactive UI states
  const [heroTab, setHeroTab] = useState<'track' | 'quote'>('track');
  const [trackingInput, setTrackingInput] = useState('');
  const [heroWeight, setHeroWeight] = useState(2);
  const [heroRoute, setHeroRoute] = useState<RouteId>('laredo');
  const [activeHub, setActiveHub] = useState<RouteId>('laredo');
  const [activeStep, setActiveStep] = useState<number>(0);
  const [copiedHub, setCopiedHub] = useState(false);

  // Full Calculator states
  const [calcRoute, setCalcRoute] = useState<CalcRoute>('laredo');
  const [calcWeight, setCalcWeight] = useState<number>(3);
  const [calcDeptoDelivery, setCalcDeptoDelivery] = useState<'sede' | 'depto'>('sede');

  // Navigation & misc states
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [logoError, setLogoError] = useState(false);

  // Contact form
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMsg, setContactMsg] = useState('');
  const [contactSent, setContactSent] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadLiveBrandData() {
      try {
        const [empresaRes, tarifasRes, sucursalesRes] = await Promise.all([
          supabase.from('configuracion_empresa').select('nombre_empresa, direccion, telefono, email, sitio_web, logo_url').limit(1).maybeSingle(),
          supabase.from('tarifas').select('id, bodega_id, nombre_servicio, tipo_cobro, tarifa_q, bodegas(nombre, pais, ciudad)').eq('activa', true),
          supabase.from('sucursales').select('id, nombre, prefijo_casillero, activa').eq('activa', true).order('created_at', { ascending: true }),
        ]);

        if (!active) return;

        if (empresaRes.data) {
          setEmpresa({
            nombre_empresa: empresaRes.data.nombre_empresa || DEFAULT_EMPRESA.nombre_empresa,
            direccion: empresaRes.data.direccion || DEFAULT_EMPRESA.direccion,
            telefono: empresaRes.data.telefono || DEFAULT_EMPRESA.telefono,
            email: empresaRes.data.email || DEFAULT_EMPRESA.email,
            sitio_web: empresaRes.data.sitio_web || DEFAULT_EMPRESA.sitio_web,
            logo_url: DEFAULT_EMPRESA.logo_url,
          });
        }

        if (tarifasRes.data && tarifasRes.data.length > 0) {
          // Mantenemos las tarifas Todo Incluido 2027 (Laredo Q70, Carolina del Norte Q59, México Q35)
          // en el tarifario público del Home y sincronizamos las tarifas fijas de Shein desde Supabase.
          const nextRates = { ...DEFAULT_RATES };
          for (const t of tarifasRes.data as unknown as TarifaItem[]) {
            const serviceName = (t.nombre_servicio || '').toLowerCase();
            const val = Number(t.tarifa_q);
            if (!val) continue;

            if (serviceName.includes('shein') && serviceName.includes('sobre')) nextRates.sheinSobre = val;
            else if (serviceName.includes('shein') && serviceName.includes('bolsa')) nextRates.sheinBolsa = val;
            else if (serviceName.includes('shein') && serviceName.includes('caja')) nextRates.sheinCaja = val;
          }
          setRates(nextRates);
        }

        if (sucursalesRes.data && sucursalesRes.data.length > 0) {
          const activeBranches = (sucursalesRes.data as SucursalItem[]).filter((s) => {
            const lower = (s.nombre || '').toLowerCase();
            const prefix = (s.prefijo_casillero || '').toUpperCase();
            return (
              !lower.includes('quich') &&
              !lower.includes('mazat') &&
              !lower.includes('suchitep') &&
              prefix !== 'YBQ' &&
              prefix !== 'YBM' &&
              prefix !== 'YBS'
            );
          });
          if (activeBranches.length > 0) {
            setSucursales(activeBranches);
          }
        }
      } catch {
        // Fallback defaults handle initial render seamlessly
      }
    }
    loadLiveBrandData();
    return () => {
      active = false;
    };
  }, []);

  const whatsappNumber = useMemo(() => getWhatsAppDigits(empresa.telefono), [empresa.telefono]);
  const formattedPhone = useMemo(() => formatPhoneDisplay(empresa.telefono), [empresa.telefono]);

  const hubs = useMemo(
    () => ({
      laredo: {
        id: 'laredo' as RouteId,
        flag: '🇺🇸',
        name: 'Laredo, Texas',
        shortName: 'Laredo',
        mode: 'Vía Terrestre USA · Todo Incluido',
        rate: `Q${rates.laredo.toFixed(2)}/lb`,
        rateNum: rates.laredo,
        address: '1900 Justo Penn St, Suite YBG-TU-ID',
        city: 'Laredo, TX 78041',
        highlight: 'Tarifa todo incluido. Incluye envío por Cargo Expreso a partir de 5 lb.',
        badge: 'Cargo Expreso ≥ 5 lb',
        icon: Truck,
      },
      greensboro: {
        id: 'greensboro' as RouteId,
        flag: '🇺🇸',
        name: 'Carolina del Norte',
        shortName: 'Carolina del Norte',
        mode: 'Greensboro, NC · Todo Incluido',
        rate: `Q${rates.greensboro.toFixed(2)}/lb`,
        rateNum: rates.greensboro,
        address: '4100 Tulsa Dr, Suite YBG-TU-ID',
        city: 'Greensboro, NC 27406',
        highlight: 'Tarifa todo incluido desde Greensboro, NC. Mejor ahorro para consolidados y cajas grandes.',
        badge: 'Mejor ahorro',
        icon: Ship,
      },
      tapachula: {
        id: 'tapachula' as RouteId,
        flag: '🇲🇽',
        name: 'México (Tapachula)',
        shortName: 'México',
        mode: 'Tapachula, Chiapas · Todo Incluido',
        rate: `Q${rates.tapachula.toFixed(2)}/lb`,
        rateNum: rates.tapachula,
        address: 'Calle El Carmen Mz 6 Casa 4 + YBG-TU-ID',
        city: 'Tapachula, Chiapas CP 30799',
        highlight: `Tarifa todo incluido desde México. También tarifas fijas Shein (Sobre Q${rates.sheinSobre} · Bolsa Q${rates.sheinBolsa} · Caja Q${rates.sheinCaja}).`,
        badge: 'Especial Shein',
        icon: Package,
      },
    }),
    [rates]
  );

  const heroEstimate = useMemo(() => {
    const unit = hubs[heroRoute].rateNum;
    return heroWeight * unit;
  }, [heroRoute, heroWeight, hubs]);

  const calcResult = useMemo(() => {
    const isFixed = calcRoute.startsWith('shein_');
    const cargoExpresoIncluded = calcRoute === 'laredo' && calcWeight >= LAREDO_CARGO_EXPRESO_MIN_LBS;
    let flete = 0;
    let label = '';
    if (calcRoute === 'laredo') {
      flete = calcWeight * rates.laredo;
      label = `Laredo (Terrestre USA · Todo Incluido) · ${calcWeight} lb × Q${rates.laredo.toFixed(2)}`;
    } else if (calcRoute === 'greensboro') {
      flete = calcWeight * rates.greensboro;
      label = `Carolina del Norte (Greensboro, NC · Todo Incluido) · ${calcWeight} lb × Q${rates.greensboro.toFixed(2)}`;
    } else if (calcRoute === 'tapachula') {
      flete = calcWeight * rates.tapachula;
      label = `México (Tapachula · Todo Incluido) · ${calcWeight} lb × Q${rates.tapachula.toFixed(2)}`;
    } else if (calcRoute === 'shein_sobre') {
      flete = rates.sheinSobre;
      label = 'Shein México · Tarifa fija Sobre';
    } else if (calcRoute === 'shein_bolsa') {
      flete = rates.sheinBolsa;
      label = 'Shein México · Tarifa fija Bolsa';
    } else {
      flete = rates.sheinCaja;
      label = 'Shein México · Tarifa fija Caja';
    }
    const envioLocal = calcDeptoDelivery === 'depto' ? (cargoExpresoIncluded ? 0 : 35) : 0;
    return {
      isFixed,
      cargoExpresoIncluded,
      flete,
      envioLocal,
      total: flete + envioLocal,
      label,
    };
  }, [calcRoute, calcWeight, calcDeptoDelivery, rates]);

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = trackingInput.trim();
    navigate(code ? `/tracking?code=${encodeURIComponent(code)}` : '/tracking');
  };

  const handleCopyPreviewAddress = () => {
    const h = hubs[activeHub];
    const text = `${h.name} — ${h.address}, ${h.city}`;
    navigator.clipboard?.writeText(text);
    setCopiedHub(true);
    setTimeout(() => setCopiedHub(false), 2000);
  };

  const handleCalcWhatsApp = () => {
    const entregaLabel =
      calcDeptoDelivery === 'depto'
        ? calcResult.cargoExpresoIncluded
          ? 'Envío por Cargo Expreso incluido (Laredo ≥ 5 lb)'
          : 'Envío departamental (+Q35)'
        : 'Recoger en sede (Gratis)';
    const msg =
      `¡Hola YouBox GT! 👋 Hice una cotización en la web:\n\n` +
      `📦 *Modalidad:* ${calcResult.label}\n` +
      `🚚 *Entrega:* ${entregaLabel}\n` +
      `💙 *Total estimado:* Q${calcResult.total.toFixed(2)}\n\n` +
      `¿Me ayudan a coordinar mi envío?`;
    window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactMsg.trim()) return;
    const msg =
      `¡Hola YouBox GT! 👋 Consulta desde la web:\n\n` +
      `👤 *Nombre:* ${contactName.trim()}\n` +
      (contactEmail.trim() ? `📧 *Correo:* ${contactEmail.trim()}\n` : '') +
      `💬 *Mensaje:* ${contactMsg.trim()}`;
    window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    setContactSent(true);
    setContactName('');
    setContactEmail('');
    setContactMsg('');
    setTimeout(() => setContactSent(false), 5000);
  };

  const navLinks = [
    { label: 'Tarifario', href: '#tarifas' },
    { label: 'Bodegas', href: '#plataforma' },
    { label: 'Cómo funciona', href: '#como-funciona' },
    { label: 'Calculadora', href: '#calculadora' },
    { label: 'Preguntas', href: '#faq' },
    { label: 'Contacto', href: '#contacto' },
  ];

  const currentHub = hubs[activeHub];

  return (
    <div className="min-h-screen bg-[#050a18] text-slate-900 selection:bg-blue-500 selection:text-white">
      {/* ─── 1. FLOATING GLASS PILL NAVBAR ─────────────────────────────────────── */}
      <header className="fixed top-0 inset-x-0 z-50 px-4 sm:px-6 pt-3 sm:pt-4 pointer-events-none">
        <div
          className={`pointer-events-auto mx-auto max-w-6xl rounded-2xl transition-all duration-300 border ${
            scrolled
              ? 'bg-[#070f24]/90 backdrop-blur-2xl border-blue-400/20 shadow-[0_12px_40px_rgba(3,10,30,0.65)] px-4 sm:px-5 py-2.5'
              : 'bg-white/[0.04] backdrop-blur-xl border-white/10 px-4 sm:px-5 py-3'
          }`}
        >
          <div className="flex items-center justify-between gap-4">
            {/* Brand */}
            <a href="#top" className="flex items-center gap-2.5 group shrink-0">
              {!logoError && empresa.logo_url ? (
                <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-500/20 to-indigo-500/20 border border-blue-400/30 p-1 flex items-center justify-center group-hover:border-sky-400/60 transition">
                  <img
                    src={empresa.logo_url}
                    alt="YouBox GT"
                    onError={() => setLogoError(true)}
                    className="h-full w-full object-contain"
                  />
                </div>
              ) : (
                <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
                  <Boxes className="h-5 w-5 text-white" />
                </div>
              )}
              <div className="leading-none">
                <span className="block text-base sm:text-lg font-black tracking-tight text-white">
                  YOUBOX <span className="text-sky-400">GT</span>
                </span>
                <span className="hidden sm:block text-[9px] font-bold uppercase tracking-[0.22em] text-blue-300/70 mt-0.5">
                  Smart Logistics
                </span>
              </div>
            </a>

            {/* Desktop Nav */}
            <nav className="hidden lg:flex items-center gap-6">
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="whitespace-nowrap text-xs font-semibold text-slate-300 hover:text-sky-300 transition-colors"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            {/* Actions */}
            <div className="hidden md:flex items-center gap-2 shrink-0">
              <Link
                to="/cotizador"
                className="whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl border border-blue-400/25 bg-blue-500/10 px-3 py-2 text-xs font-bold text-sky-300 hover:bg-blue-500/20 hover:text-white transition"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Cotizador IA
              </Link>
              {user ? (
                <Link
                  to="/"
                  className="whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-blue-600/30 hover:from-blue-500 hover:to-indigo-500 transition"
                >
                  Mi Panel
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-200 hover:text-white hover:bg-white/10 transition"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Ingresar
                  </Link>
                  <Link
                    to="/register"
                    className="whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 via-blue-500 to-sky-500 px-4 py-2 text-xs font-extrabold text-white shadow-lg shadow-blue-500/30 hover:brightness-110 transition"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Crear Casillero
                  </Link>
                </>
              )}
            </div>

            {/* Mobile Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Abrir menú"
              className="lg:hidden inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/5 p-2 text-white hover:bg-white/10 transition"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>

          {/* Mobile Drawer */}
          <AnimatePresence>
            {mobileMenuOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="lg:hidden overflow-hidden"
              >
                <div className="pt-4 pb-2 mt-3 border-t border-white/10 space-y-1.5">
                  {navLinks.map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-blue-500/15 hover:text-sky-300 transition"
                    >
                      {item.label}
                    </a>
                  ))}
                  <div className="pt-3 grid grid-cols-2 gap-2">
                    <Link
                      to="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-bold text-white"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      Ingresar
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-3 py-2.5 text-xs font-extrabold text-white"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Casillero Gratis
                    </Link>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      {/* ─── 2. FUTURISTIC ELECTRIC-BLUE HERO + INTERACTIVE ROUTE MAP ──────────── */}
      <section
        id="top"
        className="relative overflow-hidden bg-[#050a18] pt-28 pb-20 sm:pt-36 sm:pb-24"
      >
        {/* Layered Aurora Mesh + Precision Grid */}
        <div className="pointer-events-none absolute inset-0">
          <div
            className="absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, rgba(148,163,184,0.8) 1px, transparent 0)',
              backgroundSize: '32px 32px',
            }}
          />
          <div className="hidden md:block absolute -top-40 left-1/4 h-[520px] w-[520px] rounded-full bg-blue-600/25 blur-[140px]" />
          <div className="hidden md:block absolute top-20 -right-28 h-[460px] w-[460px] rounded-full bg-cyan-500/20 blur-[130px]" />
          <div className="hidden md:block absolute -bottom-36 -left-24 h-[440px] w-[440px] rounded-full bg-indigo-600/20 blur-[140px]" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left: Editorial Copy + Interactive Dual-Tab Action Dock */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55 }}
              className="lg:col-span-6 space-y-7"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-blue-500/10 px-3.5 py-1.5 text-xs font-bold text-sky-300 backdrop-blur-md">
                <Radar className="h-3.5 w-3.5 text-cyan-400 animate-pulse" />
                Plataforma logística USA · México → Guatemala
              </div>

              <div className="space-y-4">
                <h1
                  className="text-4xl sm:text-5xl lg:text-[3.5rem] font-black tracking-tight text-white leading-[1.05]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Tus compras internacionales,{' '}
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-300 via-blue-400 to-indigo-400">
                    sin fronteras ni esperas
                  </span>
                </h1>
                <p className="text-base sm:text-lg text-slate-300/90 leading-relaxed max-w-xl">
                  Obtén gratis tu casillero en <span className="text-white font-semibold">Laredo TX</span>,{' '}
                  <span className="text-white font-semibold">Carolina del Norte (Greensboro NC)</span> y{' '}
                  <span className="text-white font-semibold">México (Tapachula)</span>. Controla tus paquetes,
                  pre-alertas y pagos desde una sola app en tiempo real.
                </p>
              </div>

              {/* Dual-Tab Interactive Hero Command Dock */}
              <div className="rounded-3xl border border-blue-400/20 bg-white/[0.04] p-2.5 backdrop-blur-2xl shadow-[0_20px_60px_rgba(2,8,28,0.7)]">
                {/* Tabs */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#070f24]/90 mb-3">
                  <button
                    type="button"
                    onClick={() => setHeroTab('track')}
                    className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition cursor-pointer ${
                      heroTab === 'track'
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/30'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Search className="h-3.5 w-3.5" />
                    Rastrear Paquete
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroTab('quote')}
                    className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition cursor-pointer ${
                      heroTab === 'quote'
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/30'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Calculator className="h-3.5 w-3.5" />
                    Estimar Flete
                  </button>
                </div>

                {heroTab === 'track' ? (
                  <form onSubmit={handleTrackSubmit} className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-sky-400/80" />
                      <input
                        type="text"
                        value={trackingInput}
                        onChange={(e) => setTrackingInput(e.target.value)}
                        placeholder="Ej. 1Z999AA10123456784 o guía..."
                        className="w-full rounded-2xl bg-[#060c1f] border border-white/10 py-3.5 pl-11 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20 transition"
                      />
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-500 via-blue-600 to-indigo-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-blue-600/30 hover:brightness-110 active:scale-[0.98] transition cursor-pointer shrink-0"
                    >
                      Rastrear
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                ) : (
                  <div className="space-y-3 p-1">
                    <div className="grid grid-cols-3 gap-2">
                      {(['laredo', 'greensboro', 'tapachula'] as RouteId[]).map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setHeroRoute(id)}
                          className={`rounded-xl px-2.5 py-2 text-left border transition cursor-pointer ${
                            heroRoute === id
                              ? 'bg-blue-500/20 border-sky-400 text-white'
                              : 'bg-[#060c1f] border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          <div className="text-[11px] font-bold truncate">{hubs[id].flag} {hubs[id].shortName}</div>
                          <div className="text-[11px] font-black text-sky-300">{hubs[id].rate}</div>
                        </button>
                      ))}
                    </div>
                    <div className="rounded-2xl bg-[#060c1f] border border-white/10 px-4 py-3 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex-1">
                          <div className="flex justify-between text-[11px] font-semibold text-slate-400 mb-1">
                            <span>Peso estimado</span>
                            <span className="text-sky-300 font-mono font-bold">{heroWeight} lb</span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={25}
                            value={heroWeight}
                            onChange={(e) => setHeroWeight(Number(e.target.value))}
                            className="w-full accent-sky-400 cursor-pointer"
                          />
                        </div>
                        <div className="text-right pl-3 border-l border-white/10 shrink-0">
                          <span className="block text-[10px] uppercase font-bold text-slate-400">Todo incluido</span>
                          <span className="text-xl font-black text-white">Q{heroEstimate.toFixed(2)}</span>
                        </div>
                      </div>
                      {heroRoute === 'laredo' && heroWeight >= LAREDO_CARGO_EXPRESO_MIN_LBS && (
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 pt-1 border-t border-white/5">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          Incluye envío por Cargo Expreso (Laredo ≥ 5 lb)
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Link
                        to="/cotizador"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-xs font-extrabold text-white hover:brightness-110 transition"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Cotizar con Link (IA)
                      </Link>
                      <a
                        href="#tarifas"
                        className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10 transition"
                      >
                        Ver Tarifario
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons & Live KPIs */}
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-sm font-black text-[#050a18] shadow-xl shadow-white/10 hover:bg-sky-50 hover:-translate-y-0.5 transition"
                >
                  <UserPlus className="h-4 w-4 text-blue-600" />
                  Abrir Casillero Gratis
                </Link>
                <Link
                  to="/cotizador"
                  className="inline-flex items-center gap-2 rounded-2xl border border-blue-400/30 bg-blue-500/10 px-5 py-3.5 text-sm font-bold text-sky-200 hover:bg-blue-500/20 hover:text-white transition"
                >
                  <Sparkles className="h-4 w-4 text-sky-400" />
                  YouBox Smart IA
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-8 gap-y-3 pt-2 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <span className="text-lg font-black text-white">+3,500</span>
                  <span>Casilleros activos</span>
                </div>
                <div className="h-4 w-px bg-white/10 hidden sm:block" />
                <div className="flex items-center gap-2">
                  <span className="text-lg font-black text-sky-400">+14,000</span>
                  <span>Paquetes entregados</span>
                </div>
                <div className="h-4 w-px bg-white/10 hidden sm:block" />
                <div className="flex items-center gap-2">
                  <span className="text-lg font-black text-white">22</span>
                  <span>Departamentos GT</span>
                </div>
              </div>
            </motion.div>

            {/* Right: Interactive Animated Logistics Network Visualization */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.1 }}
              className="lg:col-span-6"
            >
              <div className="relative rounded-[2rem] border border-blue-400/20 bg-gradient-to-b from-[#0b1530]/95 to-[#060c1d]/95 p-5 sm:p-6 shadow-[0_30px_90px_rgba(3,10,35,0.85)] backdrop-blur-2xl overflow-hidden">
                {/* Inner soft radial highlight */}
                <div className="pointer-events-none absolute -top-24 right-10 h-60 w-60 rounded-full bg-blue-500/20 blur-[80px]" />

                {/* Top Status Bar */}
                <div className="relative flex items-center justify-between gap-3 pb-4 border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-2.5 w-2.5 relative">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-400" />
                    </span>
                    <span className="text-xs font-bold text-slate-200 tracking-wide">
                      Red Logística Activa · Toca una bodega
                    </span>
                  </div>
                  <span className="rounded-full bg-blue-500/15 border border-blue-400/30 px-2.5 py-1 text-[10px] font-bold text-sky-300 font-mono">
                    LIVE ROUTES
                  </span>
                </div>

                {/* Interactive SVG Route Radar Map */}
                <div className="relative my-4 rounded-2xl bg-[#040917] border border-white/10 p-3 overflow-hidden">
                  <svg viewBox="0 0 540 250" className="w-full h-auto select-none">
                    <defs>
                      <linearGradient id="routeGradActive" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#38bdf8" />
                        <stop offset="100%" stopColor="#6366f1" />
                      </linearGradient>
                      <linearGradient id="routeGradIdle" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#1e3a8a" stopOpacity="0.5" />
                        <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.2" />
                      </linearGradient>
                      <radialGradient id="nodeGlow" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.7" />
                        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                      </radialGradient>
                    </defs>

                    {/* Subtle coordinate lines */}
                    {[50, 100, 150, 200].map((y) => (
                      <line key={y} x1="0" y1={y} x2="540" y2={y} stroke="#1e293b" strokeWidth="0.7" strokeDasharray="3 6" />
                    ))}
                    {[90, 180, 270, 360, 450].map((x) => (
                      <line key={x} x1={x} y1="0" x2={x} y2="250" stroke="#1e293b" strokeWidth="0.7" strokeDasharray="3 6" />
                    ))}

                    {/* Route Arcs to Guatemala Hub (x=370, y=198) */}
                    {/* Greensboro NC (435, 52) -> GT (370, 198) */}
                    <path
                      d="M 435 52 Q 455 135 370 198"
                      fill="none"
                      stroke={activeHub === 'greensboro' ? 'url(#routeGradActive)' : 'url(#routeGradIdle)'}
                      strokeWidth={activeHub === 'greensboro' ? 3 : 1.5}
                      strokeDasharray={activeHub === 'greensboro' ? '6 4' : '4 6'}
                    />
                    {/* Laredo TX (145, 78) -> GT (370, 198) */}
                    <path
                      d="M 145 78 Q 250 110 370 198"
                      fill="none"
                      stroke={activeHub === 'laredo' ? 'url(#routeGradActive)' : 'url(#routeGradIdle)'}
                      strokeWidth={activeHub === 'laredo' ? 3 : 1.5}
                      strokeDasharray={activeHub === 'laredo' ? '6 4' : '4 6'}
                    />
                    {/* Tapachula MX (245, 178) -> GT (370, 198) */}
                    <path
                      d="M 245 178 Q 308 175 370 198"
                      fill="none"
                      stroke={activeHub === 'tapachula' ? 'url(#routeGradActive)' : 'url(#routeGradIdle)'}
                      strokeWidth={activeHub === 'tapachula' ? 3 : 1.5}
                      strokeDasharray={activeHub === 'tapachula' ? '6 4' : '4 6'}
                    />

                    {/* Animated traveling pulse dot along active route */}
                    <circle r="4.5" fill="#38bdf8">
                      <animateMotion
                        key={activeHub}
                        dur="2.4s"
                        repeatCount="indefinite"
                        path={
                          activeHub === 'greensboro'
                            ? 'M 435 52 Q 455 135 370 198'
                            : activeHub === 'laredo'
                            ? 'M 145 78 Q 250 110 370 198'
                            : 'M 245 178 Q 308 175 370 198'
                        }
                      />
                    </circle>

                    {/* Clickable Node: Laredo TX */}
                    <g onClick={() => setActiveHub('laredo')} className="cursor-pointer">
                      {activeHub === 'laredo' && <circle cx="145" cy="78" r="24" fill="url(#nodeGlow)" />}
                      <circle cx="145" cy="78" r="7" fill={activeHub === 'laredo' ? '#38bdf8' : '#1d4ed8'} stroke="#fff" strokeWidth="2" />
                      <rect x="38" y="34" width="136" height="32" rx="10" fill={activeHub === 'laredo' ? '#1d4ed8' : '#0f172a'} stroke={activeHub === 'laredo' ? '#38bdf8' : '#334155'} strokeWidth="1" />
                      <text x="50" y="54" fill="#ffffff" fontSize="11" fontWeight="800">🇺🇸 Laredo · Q{rates.laredo}/lb</text>
                    </g>

                    {/* Clickable Node: Carolina del Norte (Greensboro NC) */}
                    <g onClick={() => setActiveHub('greensboro')} className="cursor-pointer">
                      {activeHub === 'greensboro' && <circle cx="435" cy="52" r="24" fill="url(#nodeGlow)" />}
                      <circle cx="435" cy="52" r="7" fill={activeHub === 'greensboro' ? '#38bdf8' : '#1d4ed8'} stroke="#fff" strokeWidth="2" />
                      <rect x="328" y="10" width="166" height="32" rx="10" fill={activeHub === 'greensboro' ? '#1d4ed8' : '#0f172a'} stroke={activeHub === 'greensboro' ? '#38bdf8' : '#334155'} strokeWidth="1" />
                      <text x="340" y="30" fill="#ffffff" fontSize="11" fontWeight="800">🇺🇸 Carolina N. · Q{rates.greensboro}/lb</text>
                    </g>

                    {/* Clickable Node: México (Tapachula) */}
                    <g onClick={() => setActiveHub('tapachula')} className="cursor-pointer">
                      {activeHub === 'tapachula' && <circle cx="245" cy="178" r="24" fill="url(#nodeGlow)" />}
                      <circle cx="245" cy="178" r="7" fill={activeHub === 'tapachula' ? '#38bdf8' : '#1d4ed8'} stroke="#fff" strokeWidth="2" />
                      <rect x="76" y="160" width="142" height="32" rx="10" fill={activeHub === 'tapachula' ? '#1d4ed8' : '#0f172a'} stroke={activeHub === 'tapachula' ? '#38bdf8' : '#334155'} strokeWidth="1" />
                      <text x="88" y="180" fill="#ffffff" fontSize="11" fontWeight="800">🇲🇽 México · Q{rates.tapachula}/lb</text>
                    </g>

                    {/* Destination Node: Guatemala */}
                    <g>
                      <circle cx="370" cy="198" r="22" fill="url(#nodeGlow)" />
                      <circle cx="370" cy="198" r="8" fill="#6366f1" stroke="#ffffff" strokeWidth="2.5" />
                      <rect x="386" y="182" width="136" height="34" rx="10" fill="#0f172a" stroke="#6366f1" strokeWidth="1.2" />
                      <text x="398" y="203" fill="#e0e7ff" fontSize="11" fontWeight="800">🇬🇹 Guatemala (YBG)</text>
                    </g>
                  </svg>
                </div>

                {/* Hub Switcher Buttons + Live Detail Card */}
                <div className="grid grid-cols-3 gap-2 mb-3">
                  {(['laredo', 'greensboro', 'tapachula'] as RouteId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveHub(id)}
                      className={`rounded-xl px-2.5 py-2 text-xs font-bold border transition cursor-pointer truncate ${
                        activeHub === id
                          ? 'bg-blue-600 border-sky-400 text-white shadow-md shadow-blue-600/30'
                          : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      {hubs[id].flag} {hubs[id].shortName}
                    </button>
                  ))}
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeHub}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="rounded-2xl bg-gradient-to-r from-blue-600/15 via-indigo-600/10 to-sky-500/10 border border-blue-400/25 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-black text-white">
                            {currentHub.flag} {currentHub.name}
                          </span>
                          <span className="rounded-md bg-sky-400/15 border border-sky-400/30 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                            {currentHub.badge}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1">{currentHub.highlight}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="block text-xl font-black text-sky-300">{currentHub.rate}</span>
                        <span className="text-[10px] text-slate-400 font-semibold">{currentHub.mode}</span>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Store Marquee Integrated Cleanly at Bottom of Hero */}
        <div className="relative mt-14 border-t border-white/10 pt-8">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mb-4">
            <p className="text-center text-[11px] font-bold uppercase tracking-[0.26em] text-slate-400">
              Compatible con tus tiendas favoritas en Estados Unidos y México
            </p>
          </div>
          <div className="overflow-hidden">
            <div className="flex w-max animate-marquee gap-3">
              {[...STORES, ...STORES].map((store, idx) => (
                <a
                  key={idx}
                  href={store.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-5 py-2 text-xs font-bold text-slate-200 hover:border-sky-400/50 hover:bg-blue-500/15 hover:text-white transition"
                >
                  {store.name}
                  <ExternalLink className="h-3 w-3 text-sky-400/70" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─── 2.5 OFFICIAL SHIPPING TARIFF TABLE (TARIFAS TODO INCLUIDO 2027) ──── */}
      <section id="tarifas" className="bg-white py-16 sm:py-20 border-b border-slate-200/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#04112e] via-[#071a45] to-[#040f2a] p-6 sm:p-10 lg:p-12 shadow-[0_24px_70px_rgba(4,17,46,0.28)] border border-blue-400/20"
          >
            {/* Ambient Lighting */}
            <div className="pointer-events-none absolute -top-28 -right-24 h-80 w-80 rounded-full bg-blue-500/20 blur-[110px]" />
            <div className="pointer-events-none absolute -bottom-28 -left-20 h-72 w-72 rounded-full bg-amber-500/15 blur-[110px]" />

            <div className="relative">
              {/* Header */}
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-9">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/10 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    <Calendar className="h-3.5 w-3.5" />
                    {TARIFF_EFFECTIVE_DATE}
                  </div>
                  <h2
                    className="mt-4 text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-tight"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    TARIFAS{' '}
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-orange-400 to-amber-300">
                      TODO INCLUIDO
                    </span>
                  </h2>
                  <p className="mt-2.5 text-sm sm:text-base text-slate-300 max-w-2xl">
                    Tarifario oficial de envíos por libra desde nuestras bodegas en Estados Unidos y México hacia Guatemala, sin cargos ocultos.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <a
                    href="#calculadora"
                    className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-3 text-xs sm:text-sm font-black text-[#04112e] shadow-lg shadow-orange-500/25 hover:brightness-110 transition"
                  >
                    <Calculator className="h-4 w-4" />
                    Calcular mi envío
                  </a>
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-5 py-3 text-xs sm:text-sm font-bold text-white hover:bg-white/20 transition"
                  >
                    Abrir casillero gratis
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              {/* 3 Official Tariff Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
                {[
                  {
                    id: 'laredo' as RouteId,
                    flag: '🇺🇸',
                    title: 'LAREDO',
                    subtitle: 'Vía Terrestre · Laredo, Texas',
                    price: rates.laredo,
                    tag: 'Incluye Cargo Expreso desde 5 lb',
                    tagHighlight: true,
                    icon: Truck,
                  },
                  {
                    id: 'greensboro' as RouteId,
                    flag: '🇺🇸',
                    title: 'CAROLINA DEL NORTE',
                    subtitle: 'Bodega Greensboro, NC',
                    price: rates.greensboro,
                    tag: 'Tarifa Todo Incluido · Mejor ahorro',
                    tagHighlight: false,
                    icon: Ship,
                  },
                  {
                    id: 'tapachula' as RouteId,
                    flag: '🇲🇽',
                    title: 'MÉXICO',
                    subtitle: 'Vía Terrestre · Tapachula, Chiapas',
                    price: rates.tapachula,
                    tag: 'Ideal para compras MX y Shein',
                    tagHighlight: false,
                    icon: Package,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.id}
                      className="group relative rounded-3xl bg-white p-6 shadow-xl border border-white/80 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between overflow-hidden"
                    >
                      {/* Warm orange left accent bar matching official tariff artwork */}
                      <div className="absolute left-0 top-5 bottom-5 w-1.5 rounded-r-full bg-gradient-to-b from-amber-400 via-orange-500 to-orange-600" />

                      <div className="pl-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-black uppercase tracking-wider text-[#081b44] flex items-center gap-1.5">
                              <span>{item.flag}</span>
                              {item.title}
                            </p>
                            <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                              {item.subtitle}
                            </p>
                          </div>
                          <div className="h-9 w-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition">
                            <Icon className="h-4 w-4" />
                          </div>
                        </div>

                        <div className="mt-5 flex items-baseline gap-2">
                          <span className="text-4xl sm:text-[2.6rem] font-black tracking-tight text-[#c84b00] leading-none">
                            Q{item.price.toFixed(2)}
                          </span>
                          <span className="text-sm font-extrabold text-[#081b44]">
                            por libra
                          </span>
                        </div>
                      </div>

                      <div className="pl-3 mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                            item.tagHighlight
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {item.tagHighlight && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                          {item.tag}
                        </span>
                        <a
                          href="#calculadora"
                          onClick={() => {
                            setCalcRoute(item.id);
                            setActiveHub(item.id);
                          }}
                          className="text-xs font-extrabold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 shrink-0"
                        >
                          Simular
                          <ArrowRight className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Terms & Conditions Bar */}
              <div className="mt-6 rounded-2xl border border-blue-300/20 bg-white/[0.06] backdrop-blur-md px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Info className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-[0.16em] text-amber-300">
                      Términos y Condiciones
                    </p>
                    <p className="text-sm sm:text-base font-bold text-white mt-0.5">
                      Laredo terrestre: incluye envío por Cargo Expreso a partir de 5 lb.
                    </p>
                  </div>
                </div>
                <Link
                  to="/terminos"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-400/30 px-3.5 py-2 text-[11px] font-bold text-sky-200 hover:text-white transition shrink-0 self-start sm:self-center"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-sky-300" />
                  Ver Términos Completos
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ─── 3. MODERN ASYMMETRIC BENTO GRID (LIGHT CRISP APP SURFACE) ─────────── */}
      <section id="plataforma" className="bg-slate-50 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-blue-700">
                <Layers className="h-3.5 w-3.5" />
                Ecosistema YouBox GT
              </span>
              <h2
                className="mt-3 text-3xl sm:text-4xl font-black text-slate-900 tracking-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Todo tu courier diseñado como una app moderna
              </h2>
              <p className="mt-2.5 text-slate-600 text-base">
                Tarifas transparentes conectadas a nuestra operación real, sin letras pequeñas ni llamadas innecesarias.
              </p>
            </div>
            <Link
              to="/register"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 transition shrink-0"
            >
              Crear mi casillero
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Bento Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* BENTO 1 (7 cols): Interactive Digital Locker Card + 3 Warehouses */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              className="md:col-span-7 rounded-3xl bg-gradient-to-br from-[#081229] via-[#0d1c3d] to-[#132a5c] p-6 sm:p-8 text-white shadow-xl border border-blue-500/20 flex flex-col justify-between relative overflow-hidden"
            >
              <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-sky-400/15 blur-3xl" />

              <div className="relative">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-widest text-sky-300">
                      Tu Casillero Digital
                    </span>
                    <h3 className="text-2xl font-black mt-0.5">3 Bodegas en USA y México</h3>
                  </div>
                  <div className="inline-flex rounded-xl bg-white/10 p-1 border border-white/10">
                    {(['laredo', 'greensboro', 'tapachula'] as RouteId[]).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setActiveHub(id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                          activeHub === id ? 'bg-blue-500 text-white shadow' : 'text-blue-200 hover:text-white'
                        }`}
                      >
                        {hubs[id].shortName}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Digital Locker Card Preview */}
                <div className="rounded-2xl bg-white/[0.07] border border-white/15 p-5 backdrop-blur-xl">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-blue-300">
                        {currentHub.mode}
                      </p>
                      <p className="text-base font-black text-white">
                        {currentHub.flag} {currentHub.name}
                      </p>
                    </div>
                    <span className="rounded-xl bg-sky-400/20 border border-sky-300/30 px-3 py-1.5 text-lg font-black text-sky-300">
                      {currentHub.rate}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="font-mono text-xs text-slate-200 space-y-1">
                      <p><span className="text-blue-300">Nombre:</span> YBG Tu Nombre + Casillero</p>
                      <p><span className="text-blue-300">Dir:</span> {currentHub.address}</p>
                      <p><span className="text-blue-300">Ciudad:</span> {currentHub.city}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyPreviewAddress}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer shrink-0"
                    >
                      {copiedHub ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedHub ? 'Copiada' : 'Ejemplo'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-blue-200/80">
                <span>Al registrarte recibes tus direcciones exactas listas para copiar.</span>
                <Link to="/register" className="inline-flex items-center gap-1 font-bold text-sky-300 hover:text-white">
                  Obtener mi código YBG <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </motion.div>

            {/* BENTO 2 (5 cols): Shein Special Fixed Rates */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ delay: 0.08 }}
              className="md:col-span-5 rounded-3xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-sm hover:shadow-xl transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-extrabold text-blue-700">
                    🇲🇽 Ruta México · Tapachula
                  </span>
                  <Package className="h-5 w-5 text-blue-600" />
                </div>
                <h3 className="text-2xl font-black text-slate-900">Tarifas Fijas Shein</h3>
                <p className="text-sm text-slate-600 mt-1.5">
                  Compra en Shein México y paga una tarifa fija según el empaque, sin cálculos complicados.
                </p>

                <div className="mt-6 space-y-2.5">
                  {[
                    { name: 'Shein Sobre', desc: 'Prendas ligeras y accesorios', price: rates.sheinSobre },
                    { name: 'Shein Bolsa', desc: 'Pedidos medianos estándar', price: rates.sheinBolsa },
                    { name: 'Shein Caja', desc: 'Calzado o compras grandes', price: rates.sheinCaja },
                  ].map((tier) => (
                    <div
                      key={tier.name}
                      className="flex items-center justify-between rounded-2xl bg-slate-50 border border-slate-200/80 px-4 py-3 hover:border-blue-300 hover:bg-blue-50/40 transition"
                    >
                      <div>
                        <p className="text-sm font-extrabold text-slate-900">{tier.name}</p>
                        <p className="text-[11px] text-slate-500">{tier.desc}</p>
                      </div>
                      <span className="text-xl font-black text-blue-600">Q{tier.price}</span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>

            {/* BENTO 3 (4 cols): YouBox Smart AI Estimator */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              className="md:col-span-4 rounded-3xl bg-gradient-to-br from-blue-600 to-indigo-700 p-6 text-white shadow-lg shadow-blue-600/20 flex flex-col justify-between"
            >
              <div>
                <div className="h-11 w-11 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center mb-5">
                  <Sparkles className="h-5 w-5 text-sky-200" />
                </div>
                <h3 className="text-xl font-black">Cotizador con IA</h3>
                <p className="text-sm text-blue-100 mt-2 leading-relaxed">
                  Pega el enlace de Amazon, Shein o eBay y nuestra IA estima precio, peso y total puesto en Guatemala.
                </p>
              </div>
              <Link
                to="/cotizador"
                className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-black text-blue-700 hover:bg-blue-50 transition"
              >
                Probar Cotizador Smart
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </motion.div>

            {/* BENTO 4 (4 cols): YouPoints Rewards (matching UserDashboard) */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ delay: 0.08 }}
              className="md:col-span-4 rounded-3xl bg-white p-6 border border-slate-200/80 shadow-sm hover:shadow-lg transition flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="h-11 w-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Award className="h-5 w-5" />
                  </div>
                  <span className="rounded-xl bg-gradient-to-r from-indigo-500 to-blue-600 px-3 py-1 text-xs font-black text-white shadow">
                    YouPoints 🪙
                  </span>
                </div>
                <h3 className="text-xl font-black text-slate-900">Acumula Puntos</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Cada factura pagada suma YouPoints automáticamente en tu cuenta de cliente para canjear beneficios.
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs font-bold text-indigo-600">
                <Zap className="h-4 w-4" />
                Integrado directo en tu perfil
              </div>
            </motion.div>

            {/* BENTO 5 (4 cols): Pre-Alerts + National Delivery */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ delay: 0.16 }}
              className="md:col-span-4 rounded-3xl bg-white p-6 border border-slate-200/80 shadow-sm hover:shadow-lg transition flex flex-col justify-between"
            >
              <div>
                <div className="h-11 w-11 rounded-2xl bg-sky-50 text-blue-600 flex items-center justify-center mb-5">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-black text-slate-900">Pre-Alertas y Entrega GT</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Constancia PDF inmediata, respaldo de seguro, retiro gratis en sede central o envío por Q35 (Cargo Expreso incluido en Laredo terrestre desde 5 lb).
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700">
                <span>Sede Central Xela</span>
                <span className="rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-0.5">Retiro Q0</span>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ─── 4. INTERACTIVE 3-STEP EXPERIENCE (DARK SAPPHIRE) ──────────────────── */}
      <section id="como-funciona" className="relative bg-[#070f24] py-20 sm:py-24 overflow-hidden">
        <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[500px] w-[700px] rounded-full bg-blue-600/15 blur-[140px]" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 border border-blue-400/30 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-sky-300">
              Proceso Sin Fricción
            </span>
            <h2
              className="mt-3 text-3xl sm:text-4xl font-black text-white tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              De la tienda a tus manos en 3 pasos
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            {[
              {
                num: '01',
                icon: UserPlus,
                title: 'Activa tu casillero gratis',
                desc: 'Regístrate en segundos y recibe al instante tu código único (YBG) con tus 3 direcciones de bodega en USA y México.',
                cta: 'Crear cuenta ahora',
                to: '/register',
              },
              {
                num: '02',
                icon: Globe,
                title: 'Compra y pre-alerta',
                desc: 'Usa tu dirección de Laredo, Carolina del Norte (Greensboro) o México (Tapachula) al finalizar tu compra y sube tu tracking en tu portal.',
                cta: 'Ingresar al portal',
                to: '/login',
              },
              {
                num: '03',
                icon: Truck,
                title: 'Rastrea y recibe en GT',
                desc: 'Sigue cada cambio de estado en tiempo real, revisa tu factura en línea y recibe en sede o a domicilio.',
                cta: 'Ir al rastreo',
                to: '/tracking',
              },
            ].map((step, idx) => {
              const isActive = activeStep === idx;
              return (
                <div
                  key={step.num}
                  onMouseEnter={() => setActiveStep(idx)}
                  onClick={() => setActiveStep(idx)}
                  className={`group rounded-3xl p-7 border transition-all duration-300 cursor-pointer flex flex-col justify-between ${
                    isActive
                      ? 'bg-gradient-to-b from-blue-600/20 to-indigo-950/60 border-sky-400/50 shadow-[0_20px_50px_rgba(37,99,235,0.2)] -translate-y-1'
                      : 'bg-white/[0.03] border-white/10 hover:border-blue-400/30'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-6">
                      <div
                        className={`h-12 w-12 rounded-2xl flex items-center justify-center transition ${
                          isActive
                            ? 'bg-gradient-to-br from-blue-500 to-sky-400 text-white shadow-lg shadow-blue-500/30'
                            : 'bg-white/10 text-sky-300'
                        }`}
                      >
                        <step.icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono text-3xl font-black text-white/15">{step.num}</span>
                    </div>
                    <h3 className="text-xl font-black text-white mb-2.5">{step.title}</h3>
                    <p className="text-sm text-slate-300 leading-relaxed">{step.desc}</p>
                  </div>

                  <Link
                    to={step.to}
                    className="mt-6 pt-4 border-t border-white/10 inline-flex items-center gap-1.5 text-xs font-extrabold text-sky-300 group-hover:text-white transition"
                  >
                    {step.cta}
                    <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-1 transition-transform" />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ─── 5. FULL INTERACTIVE SHIPPING CALCULATOR ───────────────────────────── */}
      <section id="calculadora" className="bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-[2rem] border border-blue-200/80 bg-gradient-to-br from-slate-50 via-blue-50/40 to-indigo-50/40 p-6 sm:p-10 shadow-xl">
            <div className="grid lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-6">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-blue-700">
                    <Calculator className="h-3.5 w-3.5" />
                    Calculadora en Vivo · Tarifas Todo Incluido
                  </span>
                  <h2
                    className="mt-3 text-3xl sm:text-4xl font-black text-slate-900 tracking-tight"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Simula el costo de tu envío
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-600">
                    Calcula al instante con nuestras Tarifas Todo Incluido ({TARIFF_EFFECTIVE_DATE.toLowerCase()}) o usa el Cotizador IA con enlace directo.
                  </p>
                </div>

                {/* Route Grid */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                    1. Ruta o tarifa Shein
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {[
                      { id: 'laredo', title: 'Laredo', sub: `Q${rates.laredo.toFixed(2)}/lb` },
                      { id: 'greensboro', title: 'Carolina del Norte', sub: `Q${rates.greensboro.toFixed(2)}/lb` },
                      { id: 'tapachula', title: 'México', sub: `Q${rates.tapachula.toFixed(2)}/lb` },
                      { id: 'shein_sobre', title: 'Shein Sobre', sub: `Fijo Q${rates.sheinSobre}` },
                      { id: 'shein_bolsa', title: 'Shein Bolsa', sub: `Fijo Q${rates.sheinBolsa}` },
                      { id: 'shein_caja', title: 'Shein Caja', sub: `Fijo Q${rates.sheinCaja}` },
                    ].map((opt) => {
                      const active = calcRoute === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCalcRoute(opt.id as CalcRoute)}
                          className={`rounded-2xl p-3.5 text-left border transition cursor-pointer ${
                            active
                              ? 'bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-600/25'
                              : 'bg-white border-slate-200 text-slate-800 hover:border-blue-300'
                          }`}
                        >
                          <div className="text-xs font-black">{opt.title}</div>
                          <div className={`text-[11px] font-bold mt-0.5 ${active ? 'text-blue-100' : 'text-blue-600'}`}>
                            {opt.sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Weight Slider */}
                {!calcResult.isFixed && (
                  <div className="rounded-2xl bg-white border border-slate-200 p-4">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        2. Peso estimado
                      </label>
                      <span className="rounded-lg bg-blue-50 px-3 py-1 text-sm font-black text-blue-700 font-mono">
                        {calcWeight} {calcWeight === 1 ? 'libra' : 'libras'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={40}
                      step={1}
                      value={calcWeight}
                      onChange={(e) => setCalcWeight(Number(e.target.value))}
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                    <div className="flex justify-between text-[11px] text-slate-400 mt-1">
                      <span>1 lb</span>
                      <span>5 lbs</span>
                      <span>20 lbs</span>
                      <span>40 lbs</span>
                    </div>
                    {calcRoute === 'laredo' && (
                      <div
                        className={`mt-3 rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-2 ${
                          calcResult.cargoExpresoIncluded
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                            : 'bg-amber-50 border border-amber-200 text-amber-800'
                        }`}
                      >
                        {calcResult.cargoExpresoIncluded ? (
                          <>
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                            <span>Laredo terrestre ≥ 5 lb: incluye envío por Cargo Expreso sin costo adicional.</span>
                          </>
                        ) : (
                          <>
                            <Info className="h-4 w-4 shrink-0 text-amber-600" />
                            <span>Términos: Laredo terrestre incluye envío por Cargo Expreso a partir de 5 lb.</span>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Delivery Option */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    {calcResult.isFixed ? '2.' : '3.'} Entrega en Guatemala
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setCalcDeptoDelivery('sede')}
                      className={`rounded-xl px-4 py-3 text-xs font-bold border transition cursor-pointer ${
                        calcDeptoDelivery === 'sede'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      Recoger en Sede Central (Xela) · Q0
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalcDeptoDelivery('depto')}
                      className={`rounded-xl px-4 py-3 text-xs font-bold border transition cursor-pointer ${
                        calcDeptoDelivery === 'depto'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {calcResult.cargoExpresoIncluded
                        ? 'Envío por Cargo Expreso · INCLUIDO (Q0)'
                        : 'Envío Departamental · +Q35'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Blue Glass Receipt Card */}
              <div className="lg:col-span-5">
                <div className="rounded-3xl bg-gradient-to-b from-[#081229] to-[#0f1f44] p-7 text-white shadow-2xl border border-blue-400/20">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-sky-300">
                      Resumen Estimado
                    </span>
                    <span className="rounded-full bg-amber-400/15 border border-amber-400/30 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                      TODO INCLUIDO
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1.5">{calcResult.label}</p>

                  <div className="my-6 py-5 border-y border-white/10 space-y-2.5 text-sm">
                    <div className="flex justify-between text-slate-300">
                      <span>Flete internacional</span>
                      <span className="font-bold text-white">Q{calcResult.flete.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-slate-300 gap-2">
                      <span>Entrega en Guatemala</span>
                      <span
                        className={`font-bold text-right ${
                          calcDeptoDelivery === 'depto' && calcResult.cargoExpresoIncluded
                            ? 'text-emerald-300'
                            : 'text-white'
                        }`}
                      >
                        {calcDeptoDelivery === 'depto' && calcResult.cargoExpresoIncluded
                          ? 'Incluido · Cargo Expreso (Q0.00)'
                          : calcResult.envioLocal === 0
                          ? 'Gratis (Q0.00)'
                          : `Q${calcResult.envioLocal.toFixed(2)}`}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between mb-6">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Total aproximado
                    </span>
                    <span className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white to-sky-300">
                      Q{calcResult.total.toFixed(2)}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={handleCalcWhatsApp}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-sky-500 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-blue-500/30 hover:brightness-110 transition cursor-pointer"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Coordinar por WhatsApp
                    </button>
                    <Link
                      to="/cotizador"
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-xs font-bold text-sky-200 hover:bg-white/10 transition"
                    >
                      <Sparkles className="h-4 w-4 text-sky-400" />
                      Cotizar producto con enlace (IA)
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 6. SPLIT FAQ + BRANCHES, MAP & CONTACT ────────────────────────────── */}
      <section id="faq" className="bg-slate-50 py-20 border-t border-slate-200/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-10 items-start">
            {/* Left: FAQ */}
            <div className="lg:col-span-6 space-y-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-blue-700">
                  Preguntas Frecuentes
                </span>
                <h2
                  className="mt-3 text-3xl font-black text-slate-900 tracking-tight"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Respuestas claras antes de enviar
                </h2>
              </div>

              <div className="space-y-3">
                {FAQS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div
                      key={idx}
                      className={`rounded-2xl border transition-all ${
                        isOpen
                          ? 'border-blue-300 bg-white shadow-md shadow-blue-900/5'
                          : 'border-slate-200 bg-white/80 hover:border-blue-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer"
                      >
                        <span className="text-sm font-extrabold text-slate-900">{item.q}</span>
                        <ChevronDown
                          className={`h-4 w-4 text-blue-600 shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed">
                              {item.a}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Branches + Map + Direct Contact */}
            <div id="contacto" className="lg:col-span-6 space-y-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                  Sede Central y Contacto
                </span>
                <h2
                  className="mt-3 text-3xl font-black text-slate-900 tracking-tight"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Estamos cerca de ti
                </h2>
              </div>

              {/* Branches */}
              <div className={`grid gap-3 ${sucursales.length > 1 ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
                {sucursales.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm flex items-start gap-3"
                  >
                    <div className="h-9 w-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Building2 className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-xs font-black text-slate-900 truncate">{s.nombre}</h3>
                        <span className="rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-black text-blue-700 font-mono">
                          {s.prefijo_casillero}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {s.prefijo_casillero === 'YBG'
                          ? empresa.direccion.replace(/\n/g, ', ')
                          : 'Retiro y atención directa en sede.'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Info Strip */}
              <div className="grid sm:grid-cols-3 gap-2.5">
                <a
                  href={`tel:${whatsappNumber}`}
                  className="flex items-center gap-2.5 rounded-xl bg-white p-3 border border-slate-200 hover:border-blue-300 transition"
                >
                  <Phone className="h-4 w-4 text-blue-600 shrink-0" />
                  <span className="text-xs font-bold text-slate-800 truncate">{formattedPhone}</span>
                </a>
                <a
                  href={`mailto:${empresa.email}`}
                  className="flex items-center gap-2.5 rounded-xl bg-white p-3 border border-slate-200 hover:border-blue-300 transition"
                >
                  <Mail className="h-4 w-4 text-blue-600 shrink-0" />
                  <span className="text-xs font-bold text-slate-800 truncate">{empresa.email}</span>
                </a>
                <div className="flex items-center gap-2.5 rounded-xl bg-white p-3 border border-slate-200">
                  <Clock className="h-4 w-4 text-blue-600 shrink-0" />
                  <span className="text-xs font-bold text-slate-800 truncate">L-V 9-17h · S 9-12h</span>
                </div>
              </div>

              {/* Contact Form Card */}
              <div className="rounded-3xl bg-white p-6 border border-slate-200 shadow-lg">
                <h3 className="text-base font-black text-slate-900 mb-1 flex items-center gap-2">
                  <Send className="h-4 w-4 text-blue-600" />
                  Escríbenos directo por WhatsApp
                </h3>
                <p className="text-xs text-slate-500 mb-4">
                  Envía tu consulta y nuestro equipo te responderá de inmediato.
                </p>

                {contactSent && (
                  <div className="mb-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ¡Listo! Abrimos tu mensaje en WhatsApp.
                  </div>
                )}

                <form onSubmit={handleContactSubmit} className="space-y-3">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Tu nombre *"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white transition"
                    />
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="Correo electrónico"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white transition"
                    />
                  </div>
                  <textarea
                    rows={3}
                    required
                    value={contactMsg}
                    onChange={(e) => setContactMsg(e.target.value)}
                    placeholder="¿En qué te podemos ayudar hoy? *"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white transition resize-none"
                  />
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 transition cursor-pointer"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Enviar mensaje
                  </button>
                </form>
              </div>

              {/* Compact Map */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm bg-[#070f24] h-48">
                <iframe
                  title="Ubicación Plaza Monterrey, Quetzaltenango, Guatemala"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="w-full h-full border-0"
                  src="https://maps.google.com/maps?q=Plaza%20Monterrey%2C%20Quetzaltenango%2C%20Guatemala&t=m&z=16&output=embed&iwloc=near"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 7. HIGH-IMPACT CLOSING CTA BANNER ─────────────────────────────────── */}
      <section className="bg-[#050a18] py-16 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl rounded-[2rem] bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-700 p-8 sm:p-12 text-center shadow-2xl shadow-blue-900/40 relative overflow-hidden">
          <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-sky-300/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-indigo-400/25 blur-3xl" />

          <div className="relative max-w-2xl mx-auto">
            <h2
              className="text-3xl sm:text-4xl font-black text-white tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              ¿Listo para tu próximo pedido?
            </h2>
            <p className="mt-3 text-blue-100 text-base">
              Crea tu casillero gratis en menos de un minuto y empieza a comprar en tus tiendas favoritas de USA y México.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-7 py-3.5 text-sm font-black text-blue-700 shadow-xl hover:bg-blue-50 transition"
              >
                <UserPlus className="h-4 w-4" />
                Crear Casillero Gratis
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-6 py-3.5 text-sm font-bold text-white hover:bg-white/20 transition"
              >
                <LogIn className="h-4 w-4" />
                Iniciar Sesión
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 8. MINIMALIST FOOTER ──────────────────────────────────────────────── */}
      <footer className="bg-[#050a18] text-slate-400 border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white">
                  <Boxes className="h-5 w-5" />
                </div>
                <span className="text-lg font-black text-white">
                  YOUBOX <span className="text-sky-400">GT</span>
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Tu plataforma inteligente de envíos desde Estados Unidos y México hacia toda Guatemala.
              </p>
              <div className="flex items-center gap-2 pt-1">
                {[
                  { label: 'Facebook', href: 'https://www.facebook.com/@YouBoxEnvios/' },
                  { label: 'Instagram', href: 'https://www.instagram.com/youboxgt' },
                  { label: 'TikTok', href: 'https://www.tiktok.com/@youboxgt' },
                ].map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-sky-400/50 hover:text-sky-300 transition"
                  >
                    {s.label}
                  </a>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-sky-400 mb-3">
                Accesos
              </h4>
              <ul className="space-y-2 text-xs">
                <li><Link to="/register" className="hover:text-white transition">Crear Casillero</Link></li>
                <li><Link to="/login" className="hover:text-white transition">Iniciar Sesión</Link></li>
                <li><Link to="/tracking" className="hover:text-white transition">Rastrear Paquete</Link></li>
                <li><Link to="/cotizador" className="hover:text-white transition">Cotizador Inteligente (IA)</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-sky-400 mb-3">
                Tarifas Todo Incluido
              </h4>
              <ul className="space-y-2 text-xs">
                <li>🇺🇸 Laredo, TX — Q{rates.laredo.toFixed(2)}/lb</li>
                <li>🇺🇸 Carolina del Norte — Q{rates.greensboro.toFixed(2)}/lb</li>
                <li>🇲🇽 México (Tapachula) — Q{rates.tapachula.toFixed(2)}/lb</li>
                <li>🇬🇹 Cargo Expreso incluido Laredo ≥ 5 lb</li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-sky-400 mb-3">
                Oficina Principal
              </h4>
              <p className="text-xs leading-relaxed flex items-start gap-2">
                <MapPin className="h-3.5 w-3.5 text-sky-400 shrink-0 mt-0.5" />
                <span>{empresa.direccion.replace(/\n/g, ', ')}</span>
              </p>
              <p className="text-xs font-bold text-white mt-3">{formattedPhone}</p>
              <p className="text-xs text-slate-400">{empresa.email}</p>
            </div>
          </div>

          <div className="mt-10 pt-6 pb-8 sm:pb-2 sm:pr-44 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} YOUBOX GT · El único límite lo pones tú.</p>
            <div className="flex items-center gap-4">
              <Link
                to="/terminos"
                className="hover:text-white transition"
              >
                Términos y Condiciones
              </Link>
              <a href="#contacto" className="hover:text-white transition">
                Soporte
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* ─── FLOATING WHATSAPP & SCROLL-TOP ────────────────────────────────────── */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
        <AnimatePresence>
          {scrolled && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85 }}
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label="Subir al inicio"
              className="h-10 w-10 rounded-full bg-[#0b1530] border border-blue-400/30 text-sky-300 shadow-xl flex items-center justify-center hover:bg-blue-600 hover:text-white transition cursor-pointer"
            >
              <ArrowUp className="h-4 w-4" />
            </motion.button>
          )}
        </AnimatePresence>

        <a
          href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent('¡Hola YouBox GT! Quisiera información sobre sus envíos.')}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Escribir por WhatsApp"
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-3 text-xs sm:text-sm font-extrabold text-white shadow-xl shadow-blue-600/35 hover:brightness-110 hover:scale-105 transition"
        >
          <MessageCircle className="h-4 w-4 sm:h-5 sm:w-5" />
          <span className="hidden sm:inline">WhatsApp</span>
        </a>
      </div>
    </div>
  );
}
