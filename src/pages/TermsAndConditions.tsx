import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Boxes,
  FileText,
  ShieldCheck,
  AlertTriangle,
  Truck,
  CheckCircle2,
  UserPlus,
  MessageCircle,
  MapPin,
  Phone,
  Mail,
} from 'lucide-react';
import { SYSTEM_TERMS_SECTIONS } from '../constants/termsAndConditions';

export function TermsAndConditions() {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 selection:bg-blue-600 selection:text-white">
      {/* Top Dark Sapphire Hero & Navigation */}
      <div className="relative overflow-hidden bg-[#050a18] text-white">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-32 left-1/4 h-96 w-96 rounded-full bg-blue-600/25 blur-[130px]" />
          <div className="absolute top-10 -right-20 h-80 w-80 rounded-full bg-cyan-500/15 blur-[120px]" />
        </div>

        {/* Nav bar */}
        <header className="relative border-b border-white/10">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
            <Link to="/inicio" className="flex items-center gap-2.5 group">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/25">
                <Boxes className="h-5 w-5 text-white" />
              </div>
              <div className="leading-none">
                <span className="block text-base sm:text-lg font-black tracking-tight text-white">
                  YOUBOX <span className="text-sky-400">GT</span>
                </span>
                <span className="hidden sm:block text-[9px] font-bold uppercase tracking-[0.22em] text-blue-300/70 mt-0.5">
                  Smart Logistics
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-2.5">
              <Link
                to="/inicio"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-white/10 hover:text-white transition"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Volver al Inicio
              </Link>
              <Link
                to="/register"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-2 text-xs font-extrabold text-white shadow-lg shadow-blue-600/25 hover:brightness-110 transition"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Crear Casillero
              </Link>
            </div>
          </div>
        </header>

        {/* Hero title */}
        <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-blue-500/15 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-300">
            <FileText className="h-3.5 w-3.5" />
            Documento Oficial del Sistema
          </div>
          <h1
            className="mt-4 text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Términos y Condiciones de Servicio
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
            Condiciones operativas, tarifarias, aduaneras y de cobertura aplicables al uso de casilleros, pre-alertas y envíos gestionados a través de la plataforma oficial de YOUBOX GT.
          </p>

          {/* Quick highlights strip */}
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur-md">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-extrabold uppercase tracking-wider">
                <Truck className="h-4 w-4" />
                Tarifas Todo Incluido 2027
              </div>
              <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                Laredo Q70/lb · Carolina del Norte Q59/lb · México Q35/lb. Laredo terrestre incluye Cargo Expreso desde 5 lb.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur-md">
              <div className="flex items-center gap-2 text-sky-300 text-xs font-extrabold uppercase tracking-wider">
                <ShieldCheck className="h-4 w-4" />
                Cobertura y Seguro
              </div>
              <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                Seguro total opcional del 5% del valor declarado. Sin cobertura total, compensación máxima de USD 50 en paquetes prealertados.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur-md">
              <div className="flex items-center gap-2 text-rose-300 text-xs font-extrabold uppercase tracking-wider">
                <AlertTriangle className="h-4 w-4" />
                Aduanas y Restricciones
              </div>
              <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                No se admiten artículos prohibidos o restringidos. Retenciones o decomisos aduaneros no están cubiertos por seguro.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content: Official Clauses */}
      <main className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-5">
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 px-5 py-4 text-xs sm:text-sm text-blue-900 leading-relaxed">
          Por medio de este documento, el cliente confirma que al crear su cuenta, solicitar el traslado de su paquete o firmar su Constancia de Prealerta con <strong>YOUBOXGT</strong>, declara que conoce y acepta las condiciones siguientes:
        </div>

        <div className="space-y-4">
          {SYSTEM_TERMS_SECTIONS.map((clause) => {
            const isProhibited = clause.category === 'prohibidos';
            const isTariffs = clause.category === 'tarifas';
            const isAcceptance = clause.category === 'aceptacion';

            return (
              <section
                key={clause.num}
                className={`rounded-2xl border p-5 sm:p-6 shadow-xs transition-all ${
                  isProhibited
                    ? 'bg-rose-50/50 border-rose-200'
                    : isTariffs
                    ? 'bg-amber-50/40 border-amber-200'
                    : isAcceptance
                    ? 'bg-emerald-50/40 border-emerald-200'
                    : 'bg-white border-slate-200/80'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <span
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm font-black ${
                      isProhibited
                        ? 'bg-rose-600 text-white'
                        : isTariffs
                        ? 'bg-amber-500 text-white'
                        : isAcceptance
                        ? 'bg-emerald-600 text-white'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    {clause.num}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm sm:text-base font-black text-slate-900 tracking-tight">
                      {clause.title}
                    </h2>
                    <p className="mt-2.5 text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                      {clause.text}
                    </p>
                  </div>
                </div>
              </section>
            );
          })}
        </div>

        {/* Contact & Support Box */}
        <div className="mt-8 rounded-3xl bg-[#070f24] text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 border border-blue-400/20 shadow-xl">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-300">
              <CheckCircle2 className="h-4 w-4" />
              ¿Tienes dudas sobre alguna condición?
            </div>
            <h3 className="text-xl font-black">Estamos para ayudarte</h3>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-300 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-sky-400" />
                13 Avenida 4-60 Zona 3, Local 106, Plaza Monterrey, Quetzaltenango
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-sky-400" />
                +502 5646-6611
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-sky-400" />
                info@youboxgt.com
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href={`https://wa.me/50256466611?text=${encodeURIComponent('¡Hola YouBox GT! Tengo una consulta sobre los Términos y Condiciones.')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-5 py-3 text-xs sm:text-sm font-extrabold text-white shadow-lg shadow-blue-600/30 hover:brightness-110 transition"
            >
              <MessageCircle className="h-4 w-4" />
              Consultar por WhatsApp
            </a>
            <Link
              to="/inicio"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-xs sm:text-sm font-bold text-white hover:bg-white/20 transition"
            >
              Ir al Inicio
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
