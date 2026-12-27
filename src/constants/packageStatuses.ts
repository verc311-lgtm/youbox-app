export type PackageSystemStatus =
    | 'recibido'
    | 'en_bodega'
    | 'listo_consolidar'
    | 'consolidado'
    | 'en_transito'
    | 'entregado'
    | 'devuelto'
    | 'perdido';

export type PreAlertStatus =
    | 'pendiente'
    | 'procesada'
    | 'rechazada'
    | PackageSystemStatus;

export const PACKAGE_SYSTEM_STATUSES: PackageSystemStatus[] = [
    'recibido',
    'en_bodega',
    'listo_consolidar',
    'consolidado',
    'en_transito',
    'entregado',
    'devuelto',
    'perdido',
];

export const SYSTEM_STATUS_META: Record<
    string,
    { label: string; badgeClass: string; rank: number }
> = {
    pendiente: {
        label: 'Pendiente',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
        rank: 0,
    },
    recibido: {
        label: 'Recibido',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
        rank: 1,
    },
    en_bodega: {
        label: 'En Bodega',
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
        rank: 2,
    },
    procesada: {
        label: 'En Almacén',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        rank: 2,
    },
    listo_consolidar: {
        label: 'Listo Consolidar',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        rank: 3,
    },
    consolidado: {
        label: 'Consolidado',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
        rank: 4,
    },
    en_transito: {
        label: 'En Tránsito',
        badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
        rank: 5,
    },
    entregado: {
        label: 'Entregado',
        badgeClass: 'bg-green-50 text-green-700 border-green-200',
        rank: 6,
    },
    devuelto: {
        label: 'Devuelto',
        badgeClass: 'bg-red-50 text-red-700 border-red-200',
        rank: 7,
    },
    perdido: {
        label: 'Perdido',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
        rank: 8,
    },
    rechazada: {
        label: 'Rechazada',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        rank: 9,
    },
};

export function getStatusLabel(estado?: string | null): string {
    if (!estado) return 'Pendiente';
    return SYSTEM_STATUS_META[estado]?.label || estado;
}

export function isPackageSystemStatus(estado: string): estado is PackageSystemStatus {
    return (PACKAGE_SYSTEM_STATUSES as string[]).includes(estado);
}
