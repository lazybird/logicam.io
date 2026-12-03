import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Truck,
  AlertTriangle,
  Wrench,
  Search,
  Plus,
  FileSpreadsheet,
  Unlink,
  Link2,
  CheckCircle2,
  Clock,
  Filter,
  RefreshCw,
  PlusCircle,
  X,
  Gauge,
  User,
  ChevronRight,
  ChevronDown,
  MoreHorizontal,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth, useTeamPolicy } from '../context/AuthContext';
import { CouplingModal } from '../components/CouplingModal';
import { UncoupleModal } from '../components/UncoupleModal';
import { StatusChangeModal } from '../components/StatusChangeModal';
import { IncidentHistoryModal } from '../components/IncidentHistoryModal';
import type { BreakdownTargetPayload, BreakdownTargetScope } from '../components/BreakdownModal';
import { SearchableSelect, type SearchableSelectOption } from '../components/SearchableSelect';
import { useEscapeKey } from '../hooks/useEscapeKey';
import type {
  CouplingRowDTO,
  FleetKpiDTO,
  TractorDTO,
  TrailerDTO,
  TrailerType,
  VehicleStatus,
  BreakdownCategoryDTO,
  GarageDTO,
  IncidentDTO,
  DriverDTO,
} from '../../shared/types';

interface FleetApiResponse {
  kpis: FleetKpiDTO & { oilChangesDueCount: number };
  couplings: (CouplingRowDTO & {
    tractorBrandModel?: string | null;
    mileageKm?: number;
    nextOilChangeKm?: number | null;
  })[];
  tractors: TractorDTO[];
  trailers: TrailerDTO[];
  breakdownCategories?: BreakdownCategoryDTO[];
  garages?: GarageDTO[];
  incidents?: IncidentDTO[];
  drivers?: DriverDTO[];
}

const TRAILER_TYPE_OPTIONS: SearchableSelectOption[] = [
  { id: 'BENNE', label: 'BENNE' },
  { id: 'PLATEAU', label: 'PLATEAU' },
  { id: 'CITERNE', label: 'CITERNE' },
  { id: 'FRIGO', label: 'FRIGO' },
  { id: 'AUTRE', label: 'AUTRE' },
];

export const FleetDashboard: React.FC = () => {
  const { currentOrg } = useAuth();
  const { can } = useTeamPolicy();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<FleetApiResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Filtres
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | VehicleStatus>('ALL');
  const [trailerTypeFilter, setTrailerTypeFilter] = useState<string>('ALL');
  const [oilDueFilterOnly, setOilDueFilterOnly] = useState<boolean>(false);
  const [unassignedStatusFilter, setUnassignedStatusFilter] = useState<'ALL' | VehicleStatus>('ALL');
  const [activeTab, setActiveTab] = useState<'couplings' | 'unassigned'>('couplings');
  const [expandedRowIds, setExpandedRowIds] = useState<Set<string>>(new Set());
  const [expandedUnassignedIds, setExpandedUnassignedIds] = useState<Set<string>>(new Set());
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const toggleRowExpanded = (id: string) => {
    setExpandedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleUnassignedExpanded = (id: string) => {
    setExpandedUnassignedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Modales
  const [isCouplingModalOpen, setIsCouplingModalOpen] = useState(false);
  const [preselectedTractorId, setPreselectedTractorId] = useState<string | undefined>();
  const [preselectedTrailerId, setPreselectedTrailerId] = useState<string | undefined>();

  // Modale de désattelage
  const [uncoupleTarget, setUncoupleTarget] = useState<{ id: string; label: string } | null>(null);

  // Modale unique et unifiée de changement de statut
  const [statusModalTarget, setStatusModalTarget] = useState<BreakdownTargetPayload | null>(null);
  const [statusModalScope, setStatusModalScope] = useState<BreakdownTargetScope>('both');
  const [statusModalAction, setStatusModalAction] = useState<VehicleStatus>('in_service');

  // Modale d'historique des interventions
  const [historyModalTarget, setHistoryModalTarget] = useState<{
    title: string;
    subtitle?: string;
    incidents: IncidentDTO[];
  } | null>(null);

  // Modale d'ajout rapide de véhicule ou attelage
  const [isAddVehicleOpen, setIsAddVehicleOpen] = useState(false);
  const [vehicleKind, setVehicleKind] = useState<'tractor' | 'trailer' | 'ensemble'>('tractor');
  const [newPlate, setNewPlate] = useState('');
  const [newModel, setNewModel] = useState('');
  const [newTrailerType, setNewTrailerType] = useState<TrailerType>('BENNE');
  const [newTrailerPlate, setNewTrailerPlate] = useState('');
  const [newDriverId, setNewDriverId] = useState('');
  const [isSubmittingVehicle, setIsSubmittingVehicle] = useState(false);

  useEscapeKey(isAddVehicleOpen, () => setIsAddVehicleOpen(false));

  // Import Excel
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const loadFleet = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<FleetApiResponse>('/api/fleet');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Erreur lors du chargement de la flotte');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFleet();
  }, [currentOrg?.id]);

  // Filtrage des attelages
  const filteredCouplings = useMemo(() => {
    if (!data?.couplings) return [];

    return data.couplings.filter((item) => {
      // Filtre statut
      if (statusFilter !== 'ALL') {
        const itemStatus =
          item.tractorStatus === 'breakdown' || item.trailerStatus === 'breakdown'
            ? 'breakdown'
            : item.tractorStatus === 'maintenance' || item.trailerStatus === 'maintenance'
            ? 'maintenance'
            : 'in_service';

        if (itemStatus !== statusFilter) return false;
      }

      // Filtre Type Remorque
      if (trailerTypeFilter !== 'ALL') {
        if (item.trailerType !== trailerTypeFilter) return false;
      }

      // Filtre Vidange urgente (<= 5000 km)
      if (oilDueFilterOnly) {
        const oilDue =
          item.nextOilChangeKm != null &&
          item.mileageKm != null &&
          item.nextOilChangeKm - item.mileageKm <= 5000;
        if (!oilDue) return false;
      }

      // Recherche textuelle
      if (search.trim()) {
        const term = search.toLowerCase();
        const matchOrder = item.orderNumber.toLowerCase().includes(term);
        const matchTractor = item.tractorPlate.toLowerCase().includes(term);
        const matchTrailer = item.trailerPlate.toLowerCase().includes(term);
        const matchDriver = item.driverName?.toLowerCase().includes(term);
        const matchType = item.trailerType.toLowerCase().includes(term);
        const matchModel = item.tractorBrandModel?.toLowerCase().includes(term);

        return matchOrder || matchTractor || matchTrailer || matchDriver || matchType || matchModel;
      }

      return true;
    });
  }, [data?.couplings, search, statusFilter, trailerTypeFilter, oilDueFilterOnly]);

  // Véhicules libres
  const freeTractors = useMemo(() => {
    return data?.tractors.filter((t) => !t.isCoupled) || [];
  }, [data?.tractors]);

  const freeTrailers = useMemo(() => {
    return data?.trailers.filter((tr) => !tr.isCoupled) || [];
  }, [data?.trailers]);

  // Véhicules libres filtrés par statut pour l'affichage de l'onglet
  const filteredFreeTractors = useMemo(() => {
    if (unassignedStatusFilter === 'ALL') return freeTractors;
    return freeTractors.filter((t) => t.status === unassignedStatusFilter);
  }, [freeTractors, unassignedStatusFilter]);

  const filteredFreeTrailers = useMemo(() => {
    if (unassignedStatusFilter === 'ALL') return freeTrailers;
    return freeTrailers.filter((tr) => tr.status === unassignedStatusFilter);
  }, [freeTrailers, unassignedStatusFilter]);

  // Véhicules libres opérationnels (en service)
  const operationalFreeTractors = useMemo(() => {
    return freeTractors.filter((t) => t.status === 'in_service');
  }, [freeTractors]);

  const operationalFreeTrailers = useMemo(() => {
    return freeTrailers.filter((tr) => tr.status === 'in_service');
  }, [freeTrailers]);

  // Nombre d'attelages complets réalisables immédiatement
  const formableCouplings = Math.min(
    operationalFreeTractors.length,
    operationalFreeTrailers.length
  );

  // Désatteler un ensemble
  const handleUncouple = async (couplingId: string) => {
    const row = filteredCouplings.find((c) => c.id === couplingId);
    if (!row) return;
    const label = `${row.tractorPlate} + ${row.trailerPlate}`;
    setUncoupleTarget({ id: couplingId, label });
  };

  // Ouverture de la modale unifiée de statut pour un attelage
  const openCouplingStatusModal = (
    row: (typeof filteredCouplings)[number],
    targetScope: BreakdownTargetScope = 'both',
    defaultAction?: VehicleStatus
  ) => {
    // Si defaultAction n'est pas fourni, déduit intelligemment :
    // Si l'élément est déjà en panne ou maintenance -> propose 'in_service' pour le remettre en service
    // Sinon propose 'breakdown'
    let action: VehicleStatus = defaultAction || 'breakdown';
    if (!defaultAction) {
      const isImmobilized =
        targetScope === 'tractor'
          ? row.tractorStatus !== 'in_service'
          : targetScope === 'trailer'
          ? row.trailerStatus !== 'in_service'
          : row.tractorStatus !== 'in_service' || row.trailerStatus !== 'in_service';

      action = isImmobilized ? 'in_service' : 'breakdown';
    }

    setStatusModalScope(targetScope);
    setStatusModalAction(action);
    setStatusModalTarget({
      kind: 'coupling',
      id: row.id,
      orderNumber: row.orderNumber,
      tractorId: row.tractorId,
      tractorPlate: row.tractorPlate,
      tractorStatus: row.tractorStatus,
      trailerId: row.trailerId,
      trailerPlate: row.trailerPlate,
      trailerStatus: row.trailerStatus,
    });
  };

  // Ouverture de la modale unifiée de statut pour un véhicule non attelé
  const openStandaloneStatusModal = (
    vehicleType: 'tractor' | 'trailer',
    vehicle: TractorDTO | TrailerDTO,
    defaultAction?: VehicleStatus
  ) => {
    const action: VehicleStatus =
      defaultAction || (vehicle.status !== 'in_service' ? 'in_service' : 'breakdown');

    setStatusModalScope(vehicleType);
    setStatusModalAction(action);
    setStatusModalTarget({
      kind: 'standalone',
      vehicleType,
      id: vehicle.id,
      plateNumber: vehicle.plateNumber,
      label:
        vehicleType === 'tractor'
          ? (vehicle as TractorDTO).brandModel
          : (vehicle as TrailerDTO).trailerType,
      status: vehicle.status,
    });
  };

  // Réinitialiser les champs de la modale d'ajout
  const resetAddVehicleForm = () => {
    setNewPlate('');
    setNewModel('');
    setNewTrailerPlate('');
    setNewDriverId('');
    setNewTrailerType('BENNE');
  };

  // Ajout de véhicule ou d'ensemble complet
  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlate.trim()) return;

    if (vehicleKind === 'ensemble' && !newTrailerPlate.trim()) {
      alert('Veuillez renseigner l’immatriculation de la remorque pour l’attelage.');
      return;
    }

    setIsSubmittingVehicle(true);
    try {
      if (vehicleKind === 'tractor') {
        await api.post('/api/fleet/tractors', {
          plateNumber: newPlate.trim(),
          brandModel: newModel.trim() || undefined,
          status: 'in_service',
        });
      } else if (vehicleKind === 'trailer') {
        await api.post('/api/fleet/trailers', {
          plateNumber: newPlate.trim(),
          trailerType: newTrailerType,
          status: 'in_service',
        });
      } else if (vehicleKind === 'ensemble') {
        // 1. Créer le tracteur
        const createdTractor = await api.post<TractorDTO>('/api/fleet/tractors', {
          plateNumber: newPlate.trim(),
          brandModel: newModel.trim() || undefined,
          status: 'in_service',
        });

        // 2. Créer la remorque
        const createdTrailer = await api.post<TrailerDTO>('/api/fleet/trailers', {
          plateNumber: newTrailerPlate.trim(),
          trailerType: newTrailerType,
          status: 'in_service',
        });

        // 3. Atteler directement les deux
        const matchedDriver = (data?.drivers || []).find((d) => d.id === newDriverId);
        await api.post('/api/fleet/couple', {
          tractorId: createdTractor.id,
          trailerId: createdTrailer.id,
          driverId: matchedDriver?.id || undefined,
          driverName: matchedDriver ? matchedDriver.fullName : undefined,
        });
      }

      resetAddVehicleForm();
      setIsAddVehicleOpen(false);
      loadFleet();
    } catch (err: any) {
      alert(err?.message || 'Erreur lors de l’ajout');
    } finally {
      setIsSubmittingVehicle(false);
    }
  };

  // Import Excel (.xlsx)
  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setImportNotice(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await api.post<{ success: boolean; importedCount: number }>(
        '/api/fleet/import',
        formData
      );

      setImportNotice(`Importation réussie : ${res.importedCount} camions intégrés au parc.`);
      loadFleet();
    } catch (err: any) {
      setImportNotice(`Échec de l'import : ${err?.message || 'Format invalide'}`);
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="flex-1 p-4 md:p-6 lg:p-8 flex flex-col gap-6 max-w-7xl w-full mx-auto">
      {/* Barre d'en-tête & Action principale */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="font-sans text-2xl font-semibold text-slate-100 tracking-tight">
            État de la flotte
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Suivi quotidien de vos camions, pannes et entretiens.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Input caché pour l'import Excel */}
          {can('fleet:import') && (
            <input
              type="file"
              ref={fileInputRef}
              accept=".xlsx"
              onChange={handleExcelUpload}
              className="hidden"
            />
          )}

          {/* Action secondaire : Ajouter un véhicule */}
          {can('fleet:manage') && (
            <button
              type="button"
              onClick={() => setIsAddVehicleOpen(true)}
              className="px-3.5 py-2 border border-slate-700 hover:border-slate-500 rounded-lg font-sans text-sm font-medium text-slate-200 hover:bg-slate-800/70 transition-colors flex items-center gap-2 bg-slate-900/60"
            >
              <Plus className="w-4 h-4 text-[#ffb77d]" />
              <span>Ajouter un véhicule</span>
            </button>
          )}

          {/* Action primaire unique : Nouvel attelage */}
          {can('couplings:change') && (
            <button
              type="button"
              onClick={() => {
                setPreselectedTractorId(undefined);
                setPreselectedTrailerId(undefined);
                setIsCouplingModalOpen(true);
              }}
              className="px-4 py-2 bg-[#ff8c00] hover:bg-[#ff9d26] text-slate-950 font-sans text-sm font-semibold rounded-lg flex items-center gap-2 transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Nouvel attelage</span>
            </button>
          )}

          {/* Menu discret pour les actions secondaires (Actualiser, Importer Excel) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              className="p-2 rounded-lg border border-slate-700/80 hover:bg-slate-800 text-slate-400 hover:text-slate-100 transition-colors"
              title="Plus d'actions"
              aria-label="Plus d'actions"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {moreMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setMoreMenuOpen(false)}
                />
                <div className="absolute right-0 mt-2 w-52 bg-[#131b2e] border border-slate-700/80 rounded-xl shadow-xl py-1.5 z-30">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      loadFleet();
                    }}
                    disabled={loading}
                    className="w-full text-left px-3.5 py-2 text-sm text-slate-200 hover:bg-slate-800/80 flex items-center gap-2.5 transition-colors"
                  >
                    <RefreshCw className={`w-4 h-4 text-slate-400 ${loading ? 'animate-spin' : ''}`} />
                    <span>Actualiser les données</span>
                  </button>
                  {can('fleet:import') && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      disabled={importing}
                      className="w-full text-left px-3.5 py-2 text-sm text-slate-200 hover:bg-slate-800/80 flex items-center gap-2.5 transition-colors"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                      <span>{importing ? 'Import en cours...' : 'Importer un fichier Excel'}</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Notification d'import */}
      {importNotice && (
        <div className="p-3.5 bg-[#131b2e] border border-[#ff8c00]/40 rounded-xl text-sm flex items-center justify-between text-slate-200">
          <span>{importNotice}</span>
          <button
            type="button"
            onClick={() => setImportNotice(null)}
            className="text-slate-400 hover:text-slate-100 p-1"
            aria-label="Fermer la notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 3 Cartes KPIs Principales - Cliquer pour filtrer */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* KPI 1 : En service */}
        <div
          onClick={() => {
            setOilDueFilterOnly(false);
            if (activeTab === 'couplings') {
              setStatusFilter((prev) => (prev === 'in_service' && !oilDueFilterOnly ? 'ALL' : 'in_service'));
            } else {
              setUnassignedStatusFilter((prev) => (prev === 'in_service' ? 'ALL' : 'in_service'));
            }
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setOilDueFilterOnly(false);
              if (activeTab === 'couplings') {
                setStatusFilter((prev) => (prev === 'in_service' && !oilDueFilterOnly ? 'ALL' : 'in_service'));
              } else {
                setUnassignedStatusFilter((prev) => (prev === 'in_service' ? 'ALL' : 'in_service'));
              }
            }
          }}
          title={
            activeTab === 'couplings'
              ? "Cliquer pour afficher les camions en service"
              : "Cliquer pour afficher les véhicules disponibles prêts"
          }
          className={`bg-[#131b2e] border rounded-xl p-5 flex flex-col gap-1.5 relative overflow-hidden cursor-pointer transition-all hover:bg-[#19233b] select-none ${
            ((activeTab === 'couplings' && statusFilter === 'in_service' && !oilDueFilterOnly) ||
             (activeTab === 'unassigned' && unassignedStatusFilter === 'in_service'))
              ? 'border-emerald-400/80 ring-2 ring-emerald-400/25'
              : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="absolute left-0 top-0 bottom-0 w-1 bg-emerald-400"></div>
          <div className="text-sm font-medium text-slate-300 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <span>En service</span>
              {((activeTab === 'couplings' && statusFilter === 'in_service' && !oilDueFilterOnly) ||
                (activeTab === 'unassigned' && unassignedStatusFilter === 'in_service')) && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-medium">
                  Actif
                </span>
              )}
            </span>
            <Truck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="font-mono tabular-nums text-3xl font-bold text-slate-100 mt-1">
            {data?.kpis.inServiceCouplings ?? 0}
          </div>
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Sur {data?.kpis.totalCouplings ?? 0} attelages actifs</span>
          </div>
        </div>

        {/* KPI 2 : En panne */}
        <div
          onClick={() => {
            setOilDueFilterOnly(false);
            if (activeTab === 'couplings') {
              setStatusFilter((prev) => (prev === 'breakdown' && !oilDueFilterOnly ? 'ALL' : 'breakdown'));
            } else {
              setUnassignedStatusFilter((prev) => (prev === 'breakdown' ? 'ALL' : 'breakdown'));
            }
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setOilDueFilterOnly(false);
              if (activeTab === 'couplings') {
                setStatusFilter((prev) => (prev === 'breakdown' && !oilDueFilterOnly ? 'ALL' : 'breakdown'));
              } else {
                setUnassignedStatusFilter((prev) => (prev === 'breakdown' ? 'ALL' : 'breakdown'));
              }
            }
          }}
          title={
            activeTab === 'couplings'
              ? "Cliquer pour afficher les camions en panne"
              : "Cliquer pour afficher les véhicules disponibles en panne"
          }
          className={`bg-[#131b2e] border rounded-xl p-5 flex flex-col gap-1.5 relative overflow-hidden cursor-pointer transition-all hover:bg-[#19233b] select-none ${
            ((activeTab === 'couplings' && statusFilter === 'breakdown' && !oilDueFilterOnly) ||
             (activeTab === 'unassigned' && unassignedStatusFilter === 'breakdown'))
              ? 'border-red-400/80 ring-2 ring-red-400/25'
              : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="absolute left-0 top-0 bottom-0 w-1 bg-red-400"></div>
          <div className="text-sm font-medium text-slate-300 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <span>En panne</span>
              {((activeTab === 'couplings' && statusFilter === 'breakdown' && !oilDueFilterOnly) ||
                (activeTab === 'unassigned' && unassignedStatusFilter === 'breakdown')) && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 font-medium">
                  Actif
                </span>
              )}
            </span>
            <AlertTriangle className="w-4 h-4 text-red-400" />
          </div>
          <div className="font-mono tabular-nums text-3xl font-bold text-red-300 mt-1">
            {data?.kpis.breakdownCouplings ?? 0}
          </div>
          <div className="text-xs text-slate-400">
            Demande une intervention rapide
          </div>
        </div>

        {/* KPI 3 : En maintenance */}
        <div
          onClick={() => {
            setOilDueFilterOnly(false);
            if (activeTab === 'couplings') {
              setStatusFilter((prev) => (prev === 'maintenance' && !oilDueFilterOnly ? 'ALL' : 'maintenance'));
            } else {
              setUnassignedStatusFilter((prev) => (prev === 'maintenance' ? 'ALL' : 'maintenance'));
            }
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setOilDueFilterOnly(false);
              if (activeTab === 'couplings') {
                setStatusFilter((prev) => (prev === 'maintenance' && !oilDueFilterOnly ? 'ALL' : 'maintenance'));
              } else {
                setUnassignedStatusFilter((prev) => (prev === 'maintenance' ? 'ALL' : 'maintenance'));
              }
            }
          }}
          title={
            activeTab === 'couplings'
              ? "Cliquer pour afficher les camions en maintenance"
              : "Cliquer pour afficher les véhicules disponibles en maintenance"
          }
          className={`bg-[#131b2e] border rounded-xl p-5 flex flex-col gap-1.5 relative overflow-hidden cursor-pointer transition-all hover:bg-[#19233b] select-none ${
            ((activeTab === 'couplings' && statusFilter === 'maintenance' && !oilDueFilterOnly) ||
             (activeTab === 'unassigned' && unassignedStatusFilter === 'maintenance'))
              ? 'border-amber-400/80 ring-2 ring-amber-400/25'
              : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="absolute left-0 top-0 bottom-0 w-1 bg-amber-400"></div>
          <div className="text-sm font-medium text-slate-300 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <span>En maintenance</span>
              {((activeTab === 'couplings' && statusFilter === 'maintenance' && !oilDueFilterOnly) ||
                (activeTab === 'unassigned' && unassignedStatusFilter === 'maintenance')) && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 font-medium">
                  Actif
                </span>
              )}
            </span>
            <Wrench className="w-4 h-4 text-amber-400" />
          </div>
          <div className="font-mono tabular-nums text-3xl font-bold text-amber-300 mt-1">
            {data?.kpis.maintenanceCouplings ?? 0}
          </div>
          <div className="text-xs text-slate-400 flex items-center justify-between">
            <span>Entretien prévu ou en cours</span>
            {(data?.kpis.oilChangesDueCount ?? 0) > 0 && (
              <span className="text-amber-300 text-[11px] font-medium" title="Vidange à prévoir sous 5 000 km">
                {data?.kpis.oilChangesDueCount} vidange{(data?.kpis.oilChangesDueCount ?? 0) > 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Barre d'onglets épurée */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          {/* Onglet Attelés */}
          <button
            type="button"
            onClick={() => setActiveTab('couplings')}
            className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
              activeTab === 'couplings'
                ? 'bg-[#ff8c00]/15 text-[#ffb77d] border border-[#ff8c00]/40'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
            }`}
          >
            <span>Camions attelés</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-mono tabular-nums ${
                activeTab === 'couplings'
                  ? 'bg-[#ff8c00]/20 text-[#ffb77d]'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {data?.couplings.length ?? 0}
            </span>
          </button>

          {/* Onglet Non attelés */}
          <button
            type="button"
            onClick={() => setActiveTab('unassigned')}
            className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
              activeTab === 'unassigned'
                ? 'bg-[#ff8c00]/15 text-[#ffb77d] border border-[#ff8c00]/40'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
            }`}
          >
            <span>Véhicules disponibles</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-mono tabular-nums ${
                activeTab === 'unassigned'
                  ? 'bg-[#ff8c00]/20 text-[#ffb77d]'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {freeTractors.length + freeTrailers.length}
            </span>

            {formableCouplings > 0 && (
              <span
                className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/15 text-emerald-300 font-medium"
                title={`${formableCouplings} attelages composables immédiatement`}
              >
                {formableCouplings} prêt{formableCouplings > 1 ? 's' : ''}
              </span>
            )}
          </button>
        </div>

        {/* Filtres actifs discrets */}
        {(statusFilter !== 'ALL' || trailerTypeFilter !== 'ALL' || oilDueFilterOnly || search.trim()) && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            {statusFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-200">
                <span>
                  État : {statusFilter === 'in_service' ? 'En service' : statusFilter === 'breakdown' ? 'En panne' : 'En maintenance'}
                </span>
                <button
                  type="button"
                  onClick={() => setStatusFilter('ALL')}
                  className="hover:text-white"
                  title="Effacer le filtre état"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
            {trailerTypeFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-200">
                <span>Type : {trailerTypeFilter}</span>
                <button
                  type="button"
                  onClick={() => setTrailerTypeFilter('ALL')}
                  className="hover:text-white"
                  title="Effacer le filtre type"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
            {oilDueFilterOnly && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300">
                <span>Vidanges sous 5 000 km</span>
                <button
                  type="button"
                  onClick={() => setOilDueFilterOnly(false)}
                  className="hover:text-white"
                  title="Effacer le filtre vidange"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setTrailerTypeFilter('ALL');
                setOilDueFilterOnly(false);
                setSearch('');
              }}
              className="text-[#ffb77d] hover:underline text-xs font-medium ml-1"
            >
              Tout afficher
            </button>
          </div>
        )}
      </div>

      {/* Vue Onglet 1 : Tableau des Attelages */}
      {activeTab === 'couplings' && (
        <div className="bg-[#131b2e] border border-slate-800 rounded-xl flex flex-col flex-1 overflow-hidden">
          {/* Barre de recherche unique et claire */}
          <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative w-full sm:max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher une plaque, un chauffeur, un n° d'ordre..."
                className="w-full bg-[#0b1326] border border-slate-700/80 rounded-lg pl-10 pr-3.5 py-2 font-sans text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#ff8c00] transition-colors"
              />
            </div>

            <div className="text-xs text-slate-400 self-end sm:self-center">
              {filteredCouplings.length} résultat{filteredCouplings.length > 1 ? 's' : ''} · Cliquez sur une ligne pour voir les détails
            </div>
          </div>

          {/* Tableau Unifié & Responsive avec Accordéon Interactif */}
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse font-sans text-sm">
              <thead className="sticky top-0 bg-[#172036] border-b border-slate-800 z-10">
                <tr>
                  <th className="hidden md:table-cell py-3 px-4 text-xs font-medium text-slate-400">N° ordre</th>
                  <th className="py-3 px-3 sm:px-4 text-xs font-medium text-slate-400">Tracteur</th>
                  <th className="py-3 px-3 sm:px-4 text-xs font-medium text-slate-400">Remorque</th>
                  <th className="hidden md:table-cell py-3 px-4 text-xs font-medium text-slate-400">Type</th>
                  <th className="hidden md:table-cell py-3 px-4 text-xs font-medium text-slate-400 text-right">
                    Kilométrage
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#334155]/60 font-mono">
                {filteredCouplings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-on-surface-variant">
                      Aucun attelage ne correspond aux critères de recherche.
                    </td>
                  </tr>
                ) : (
                  filteredCouplings.map((row, idx) => {
                    const isBreakdown =
                      row.tractorStatus === 'breakdown' || row.trailerStatus === 'breakdown';
                    const isMaintenance =
                      row.tractorStatus === 'maintenance' || row.trailerStatus === 'maintenance';

                    const oilDue =
                      row.nextOilChangeKm != null &&
                      row.mileageKm != null &&
                      row.nextOilChangeKm - row.mileageKm <= 5000;

                    const isExpanded = expandedRowIds.has(row.id);
                    const isEven = idx % 2 === 0;

                    return (
                      <React.Fragment key={row.id}>
                        <tr
                          onClick={() => toggleRowExpanded(row.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleRowExpanded(row.id);
                            }
                          }}
                          aria-expanded={isExpanded}
                          aria-label={`Attelage ${row.orderNumber}, Tracteur ${row.tractorPlate}, Remorque ${row.trailerPlate}. Cliquer pour ${isExpanded ? 'replier' : 'déplier'} les détails et actions.`}
                          className={`transition-all cursor-pointer select-none relative ${
                            isExpanded
                              ? `bg-[#18233f] shadow-lg border-l-4 ${
                                  isBreakdown
                                    ? 'border-l-red-500'
                                    : isMaintenance
                                    ? 'border-l-amber-500'
                                    : 'border-l-[#ff8c00]'
                                }`
                              : isEven
                              ? 'bg-[#0f172a] hover:bg-[#1e293b] border-l-4 border-l-transparent'
                              : 'bg-[#0b1326] hover:bg-[#1e293b] border-l-4 border-l-transparent'
                          }`}
                        >
                          {/* N° Ordre (Desktop md+ uniquement) */}
                          <td className="hidden md:table-cell py-3 px-3 whitespace-nowrap">
                            <span className={`font-semibold ${isExpanded ? 'text-[#ffb77d] underline decoration-[#ff8c00]/60 underline-offset-4' : 'text-[#ffb77d]'}`}>
                              {row.orderNumber}
                            </span>
                          </td>

                          {/* Tracteur (avec chevron indicateur et pastille N° ordre sur mobile) */}
                          <td className="py-2.5 px-2.5 sm:px-3">
                            <div className="flex items-center gap-2">
                              {/* Indicateur dépliable chevron */}
                              <span className="text-on-surface-variant shrink-0" aria-hidden="true">
                                {isExpanded ? (
                                  <ChevronDown className="w-4 h-4 text-[#ff8c00]" />
                                ) : (
                                  <ChevronRight className="w-4 h-4 text-on-surface-variant group-hover:text-primary" />
                                )}
                              </span>

                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 font-bold text-on-surface text-[13px]">
                                  <span className="truncate">{row.tractorPlate}</span>
                                  {row.tractorStatus === 'breakdown' ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (can('fleet:manage')) {
                                          openCouplingStatusModal(row, 'tractor');
                                        } else {
                                          toggleRowExpanded(row.id);
                                        }
                                      }}
                                      className="px-1.5 py-0.5 rounded bg-red-950 text-red-300 border border-red-500/60 text-[9px] font-bold shrink-0 animate-pulse hover:bg-red-900 transition-colors"
                                      title={can('fleet:manage') ? "Cliquer pour gérer la panne du tracteur" : "Tracteur en panne"}
                                    >
                                      Panne
                                    </button>
                                  ) : row.tractorStatus === 'maintenance' ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (can('fleet:manage')) {
                                          openCouplingStatusModal(row, 'tractor');
                                        } else {
                                          toggleRowExpanded(row.id);
                                        }
                                      }}
                                      className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/60 text-[9px] font-medium shrink-0 hover:bg-amber-900 transition-colors"
                                      title={can('fleet:manage') ? "Cliquer pour gérer la maintenance du tracteur" : "Tracteur en maintenance"}
                                    >
                                      Maint.
                                    </button>
                                  ) : null}
                                </div>
                                <div className="flex items-center gap-1.5 text-[10px] text-on-surface-variant font-sans">
                                  {/* Sur mobile, rappel discret du N° d'ordre en indice */}
                                  <span className="md:hidden font-mono text-[#ffb77d]/90 font-medium shrink-0">
                                    {row.orderNumber}
                                  </span>
                                  {row.tractorBrandModel && (
                                    <span className="truncate max-w-[90px] sm:max-w-none text-[#94a3b8]">
                                      {row.tractorBrandModel}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Remorque */}
                          <td className="py-2.5 px-2.5 sm:px-3">
                            <div className="flex items-center gap-1.5 font-bold text-on-surface text-[13px]">
                              <span className="truncate">{row.trailerPlate}</span>
                              {row.trailerStatus === 'breakdown' ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (can('fleet:manage')) {
                                      openCouplingStatusModal(row, 'trailer');
                                    } else {
                                      toggleRowExpanded(row.id);
                                    }
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-red-950 text-red-300 border border-red-500/60 text-[9px] font-bold shrink-0 animate-pulse hover:bg-red-900 transition-colors"
                                  title={can('fleet:manage') ? "Cliquer pour gérer la panne de la remorque" : "Remorque en panne"}
                                >
                                  Panne
                                </button>
                              ) : row.trailerStatus === 'maintenance' ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (can('fleet:manage')) {
                                      openCouplingStatusModal(row, 'trailer');
                                    } else {
                                      toggleRowExpanded(row.id);
                                    }
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/60 text-[9px] font-medium shrink-0 hover:bg-amber-900 transition-colors"
                                  title={can('fleet:manage') ? "Cliquer pour gérer la maintenance de la remorque" : "Remorque en maintenance"}
                                >
                                  Maint.
                                </button>
                              ) : null}
                            </div>
                            {row.driverName ? (
                              <div className="text-[10px] text-on-surface-variant font-sans truncate max-w-[95px] sm:max-w-none">
                                {row.driverName}
                              </div>
                            ) : (
                              <div className="md:hidden text-[9px] text-on-surface-variant/60 uppercase">
                                {row.trailerType}
                              </div>
                            )}
                          </td>

                          {/* Type Remorque (Desktop uniquement) - Cliquable pour filtrer */}
                          <td className="hidden md:table-cell py-2.5 px-3">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTrailerTypeFilter((prev) => (prev === row.trailerType ? 'ALL' : row.trailerType));
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold transition-all border ${
                                trailerTypeFilter === row.trailerType
                                  ? 'bg-[#ff8c00] text-black border-[#ff8c00] shadow-[0_0_8px_rgba(255,140,0,0.3)]'
                                  : 'bg-surface-container-high border-[#334155] text-on-surface-variant hover:text-on-surface hover:border-[#ff8c00]/60 hover:bg-surface-variant'
                              }`}
                              title={`Cliquer pour filtrer les attelages par remorque ${row.trailerType}`}
                            >
                              {row.trailerType}
                            </button>
                          </td>

                          {/* Kilométrage (Desktop uniquement) */}
                          <td className="hidden md:table-cell py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="text-[13px] font-medium">{(row.mileageKm ?? 0).toLocaleString()} km</div>
                            {oilDue && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOilDueFilterOnly((prev) => !prev);
                                }}
                                className="text-[10px] text-amber-400 font-sans block ml-auto hover:underline"
                                title="Cliquer pour afficher les vidanges sous 5 000 km"
                              >
                                ⚠️ Vidange requise
                              </button>
                            )}
                          </td>
                        </tr>

                        {/* Accordéon Dépliable (Desktop & Mobile) — Détails de panne, infos complémentaires et actions */}
                        {isExpanded && (
                          <tr className={`bg-[#0d162a] border-b-2 border-t border-[#334155] shadow-inner ${
                            isBreakdown
                              ? 'border-l-4 border-l-red-500'
                              : isMaintenance
                              ? 'border-l-4 border-l-amber-500'
                              : 'border-l-4 border-l-[#ff8c00]'
                          }`}>
                            <td colSpan={5} className="p-3.5 sm:p-4">
                              <div className="flex flex-col gap-3 font-mono text-xs">
                                 {/* Section 1 : Détail du Diagnostic & Immobilisation en cours */}
                                {(isBreakdown || isMaintenance) && (
                                  <div className="rounded-lg border border-red-500/40 bg-red-950/20 p-3 flex flex-col gap-2.5">
                                    <div className="flex items-center justify-between pb-1.5 border-b border-red-500/30">
                                      <div className="flex items-center gap-2 text-red-300 font-bold text-xs uppercase tracking-wider">
                                        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                                        <span>Diagnostic & État d'Immobilisation</span>
                                      </div>
                                      <span className="text-[10px] px-2 py-0.5 rounded bg-red-950/70 border border-red-500/50 text-red-300 font-semibold">
                                        {isBreakdown ? 'Panne déclarée' : 'Maintenance planifiée'}
                                      </span>
                                    </div>

                                    {/* Statut par élément de l'attelage avec bouton unique et épuré */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                                      {/* Tracteur */}
                                      <div className={`p-2.5 rounded-lg border flex flex-col gap-2 ${
                                        row.tractorStatus === 'breakdown'
                                          ? 'bg-red-950/40 border-red-500/50 text-red-200'
                                          : row.tractorStatus === 'maintenance'
                                          ? 'bg-amber-950/40 border-amber-500/50 text-amber-200'
                                          : 'bg-emerald-950/30 border-emerald-500/30 text-emerald-300'
                                      }`}>
                                        <div className="flex items-center justify-between">
                                          <div className="flex items-center gap-1.5">
                                            <Truck className="w-3.5 h-3.5" />
                                            <span className="font-semibold">Tracteur ({row.tractorPlate})</span>
                                          </div>
                                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                            row.tractorStatus === 'breakdown'
                                              ? 'bg-red-950 text-red-300 border border-red-500/50'
                                              : row.tractorStatus === 'maintenance'
                                              ? 'bg-amber-950 text-amber-300 border border-amber-500/50'
                                              : 'bg-emerald-950 text-[#4edea3] border border-emerald-500/50'
                                          }`}>
                                            {row.tractorStatus === 'breakdown'
                                              ? 'En Panne'
                                              : row.tractorStatus === 'maintenance'
                                              ? 'Maintenance'
                                              : 'En Service'}
                                          </span>
                                        </div>

                                        {can('fleet:manage') && (
                                          <div className="flex items-center justify-between pt-1 border-t border-white/10 gap-2">
                                            <span className="text-[10px] text-on-surface-variant">Action :</span>
                                            <button
                                              type="button"
                                              onClick={() => openCouplingStatusModal(row, 'tractor')}
                                              className="px-2.5 py-1 rounded bg-surface-container hover:bg-surface-variant border border-[#334155] hover:border-primary text-on-surface text-[10px] font-semibold transition-colors flex items-center gap-1.5"
                                            >
                                              <Wrench className="w-3 h-3 text-primary" />
                                              <span>Changer l'état du tracteur</span>
                                            </button>
                                          </div>
                                        )}
                                      </div>

                                      {/* Remorque */}
                                      <div className={`p-2.5 rounded-lg border flex flex-col gap-2 ${
                                        row.trailerStatus === 'breakdown'
                                          ? 'bg-red-950/40 border-red-500/50 text-red-200'
                                          : row.trailerStatus === 'maintenance'
                                          ? 'bg-amber-950/40 border-amber-500/50 text-amber-200'
                                          : 'bg-emerald-950/30 border-emerald-500/30 text-emerald-300'
                                      }`}>
                                        <div className="flex items-center justify-between">
                                          <div className="flex items-center gap-1.5">
                                            <Truck className="w-3.5 h-3.5" />
                                            <span className="font-semibold">Remorque ({row.trailerPlate})</span>
                                          </div>
                                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                            row.trailerStatus === 'breakdown'
                                              ? 'bg-red-950 text-red-300 border border-red-500/50'
                                              : row.trailerStatus === 'maintenance'
                                              ? 'bg-amber-950 text-amber-300 border border-amber-500/50'
                                              : 'bg-emerald-950 text-[#4edea3] border border-emerald-500/50'
                                          }`}>
                                            {row.trailerStatus === 'breakdown'
                                              ? 'En Panne'
                                              : row.trailerStatus === 'maintenance'
                                              ? 'Maintenance'
                                              : 'En Service'}
                                          </span>
                                        </div>

                                        {can('fleet:manage') && (
                                          <div className="flex items-center justify-between pt-1 border-t border-white/10 gap-2">
                                            <span className="text-[10px] text-on-surface-variant">Action :</span>
                                            <button
                                              type="button"
                                              onClick={() => openCouplingStatusModal(row, 'trailer')}
                                              className="px-2.5 py-1 rounded bg-surface-container hover:bg-surface-variant border border-[#334155] hover:border-primary text-on-surface text-[10px] font-semibold transition-colors flex items-center gap-1.5"
                                            >
                                              <Wrench className="w-3 h-3 text-primary" />
                                              <span>Changer l'état de la remorque</span>
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    {/* Dernier incident & Lien Historique */}
                                    {(() => {
                                      const relatedIncidents = (data?.incidents || []).filter(
                                        (inc) =>
                                          inc.couplingId === row.id ||
                                          inc.tractorId === row.tractorId ||
                                          inc.trailerId === row.trailerId
                                      );

                                      if (relatedIncidents.length === 0) {
                                        return (
                                          <p className="text-[11px] text-on-surface-variant italic pt-1">
                                            Aucun rapport d'intervention consigné. Cliquez sur "Changer l'état" pour enregistrer un motif ou remettre en service.
                                          </p>
                                        );
                                      }

                                      const latestIncident = relatedIncidents[0];

                                      return (
                                        <div className="flex flex-col gap-1.5 pt-1 border-t border-red-500/20">
                                          <div className="flex items-center justify-between text-[11px]">
                                            <span className="text-on-surface-variant font-medium uppercase text-[10px]">
                                              Dernier événement :
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setHistoryModalTarget({
                                                  title: `Historique des interventions — ${row.orderNumber}`,
                                                  subtitle: `${row.tractorPlate} + ${row.trailerPlate}`,
                                                  incidents: relatedIncidents,
                                                })
                                              }
                                              className="text-primary hover:underline font-mono text-[11px] flex items-center gap-1"
                                            >
                                              <Clock className="w-3 h-3" />
                                              <span>Voir l'historique ({relatedIncidents.length})</span>
                                            </button>
                                          </div>

                                          <div className="p-2.5 rounded bg-[#020617]/80 border border-[#334155]/70 flex flex-col gap-1 text-[11px]">
                                            <div className="flex items-center justify-between">
                                              <div className="flex items-center gap-1.5">
                                                <span
                                                  className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                                    latestIncident.type === 'breakdown'
                                                      ? 'bg-red-950/80 text-red-300 border border-red-500/40'
                                                      : 'bg-amber-950/80 text-amber-300 border border-amber-500/40'
                                                  }`}
                                                >
                                                  {latestIncident.type === 'breakdown' ? 'Panne' : 'Maintenance'}
                                                </span>
                                                {latestIncident.category && (
                                                  <span className="font-semibold text-on-surface">
                                                    {latestIncident.category.name}
                                                  </span>
                                                )}
                                                {latestIncident.garage && (
                                                  <span className="text-on-surface-variant">
                                                    @ {latestIncident.garage.name}
                                                  </span>
                                                )}
                                              </div>
                                              <span className="text-[10px] text-on-surface-variant">
                                                {new Date(latestIncident.createdAt).toLocaleString('fr-FR', {
                                                  day: '2-digit',
                                                  month: '2-digit',
                                                  hour: '2-digit',
                                                  minute: '2-digit',
                                                })}
                                              </span>
                                            </div>
                                            {latestIncident.notes && (
                                              <p className="text-on-surface font-sans text-xs bg-surface-container/60 p-1.5 rounded mt-0.5">
                                                "{latestIncident.notes}"
                                              </p>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })()}
                                  </div>
                                )}

                                {/* Section 2 : Fiche technique complémentaire (Type remorque, Kilométrage, Vidange, Conducteur) */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-[#17233f] border border-[#334155] rounded-lg p-3 text-[11px] shadow-sm">
                                  <div className="flex items-center gap-2">
                                    <span className="text-on-surface-variant text-[10px] uppercase font-semibold">Remorque :</span>
                                    <span className="px-2 py-0.5 rounded bg-surface-container-high border border-[#475569] text-[10px] uppercase font-bold text-on-surface">
                                      {row.trailerType}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <span className="text-on-surface-variant text-[10px] uppercase font-semibold">Conducteur :</span>
                                    <span className="text-on-surface font-medium truncate">
                                      {row.driverName || 'Non assigné'}
                                    </span>
                                  </div>

                                  <div className="flex items-center justify-between sm:justify-end gap-2 text-on-surface-variant">
                                    <div className="flex items-center gap-1.5 font-medium">
                                      <Gauge className="w-3.5 h-3.5 text-primary" />
                                      <span className="text-on-surface">{(row.mileageKm ?? 0).toLocaleString()} km</span>
                                    </div>
                                    {oilDue && (
                                      <span className="text-[10px] text-amber-400 font-sans font-medium bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-500/30">
                                        ⚠️ Vidange requise
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Section 3 : Actions rapides globales sur l'attelage */}
                                <div className="flex flex-col sm:flex-row gap-2 pt-1 border-t border-[#334155]/70 items-stretch sm:items-center justify-between">
                                  {/* Bouton unique pour changer le statut */}
                                  {can('fleet:manage') && (
                                    <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#0b1326] border border-[#334155] gap-3 flex-1 shadow-sm">
                                      <div className="flex flex-col">
                                        <span className="text-[10px] uppercase font-mono tracking-wider text-on-surface-variant font-medium">
                                          Statut global de l'attelage
                                        </span>
                                        <span className="text-[11px] font-mono text-on-surface font-semibold">
                                          {isBreakdown
                                            ? `En Panne (${row.tractorStatus === 'breakdown' && row.trailerStatus === 'breakdown' ? 'Ensemble' : row.tractorStatus === 'breakdown' ? 'Tracteur seul' : 'Remorque seule'})`
                                            : isMaintenance
                                            ? `Maintenance (${row.tractorStatus === 'maintenance' && row.trailerStatus === 'maintenance' ? 'Ensemble' : row.tractorStatus === 'maintenance' ? 'Tracteur seul' : 'Remorque seule'})`
                                            : 'En Service (Opérationnel)'}
                                        </span>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => openCouplingStatusModal(row, 'both')}
                                        className="px-3 py-1.5 rounded-lg bg-[#1e293b] hover:bg-[#334155] border border-[#475569] hover:border-primary text-on-surface text-xs font-semibold transition-colors flex items-center gap-2"
                                      >
                                        <Wrench className="w-3.5 h-3.5 text-primary" />
                                        <span>Changer le statut...</span>
                                      </button>
                                    </div>
                                  )}

                                  {/* Bouton Désatteler */}
                                  {can('couplings:change') && (
                                    <button
                                      type="button"
                                      onClick={() => handleUncouple(row.id)}
                                      className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-red-500/50 bg-[#1f131a] text-red-300 hover:bg-red-950/60 hover:text-red-200 font-mono text-xs transition-colors shrink-0 shadow-sm"
                                      aria-label={`Désatteler l'attelage ${row.orderNumber}`}
                                    >
                                      <Unlink className="w-4 h-4 text-red-400" />
                                      <span className="font-semibold">Désatteler</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Vue Onglet 2 : Véhicules Disponibles (Libres) */}
      {activeTab === 'unassigned' && (
        <div className="flex flex-col gap-4">
          {/* Barre de filtrage par statut pour les véhicules non attelés */}
          <div className="p-3 bg-surface border border-[#334155] rounded flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <span className="font-mono text-xs text-on-surface-variant font-medium">
              Filtrer les non attelés par état :
            </span>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none w-full sm:w-auto">
              {(
                [
                  { id: 'ALL', label: 'Tous' },
                  { id: 'in_service', label: 'Prêts / En Service' },
                  { id: 'breakdown', label: 'En Panne' },
                  { id: 'maintenance', label: 'Maintenance' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setUnassignedStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded font-mono text-xs whitespace-nowrap transition-colors ${
                    unassignedStatusFilter === tab.id
                      ? 'bg-primary-container text-black font-semibold'
                      : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-variant'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Tracteurs libres */}
            <div className="bg-surface border border-[#334155] rounded p-4 flex flex-col gap-3">
              <h2 className="font-mono text-sm font-bold text-on-surface flex items-center justify-between">
                <span>Tracteurs Non Attelés ({filteredFreeTractors.length})</span>
                <Truck className="w-4 h-4 text-primary" />
              </h2>
              <div className="divide-y divide-[#334155]/40 max-h-[32rem] overflow-y-auto">
                {filteredFreeTractors.length === 0 ? (
                  <p className="text-xs text-on-surface-variant py-4 text-center">
                    {unassignedStatusFilter === 'ALL'
                      ? 'Tous les tracteurs sont actuellement attelés.'
                      : 'Aucun tracteur libre ne correspond à ce statut.'}
                  </p>
                ) : (
                  filteredFreeTractors.map((t) => {
                    const isExpanded = expandedUnassignedIds.has(`tractor-${t.id}`);
                    const oilDue =
                      t.nextOilChangeKm != null &&
                      t.mileageKm != null &&
                      t.nextOilChangeKm - t.mileageKm <= 5000;

                    const relatedIncidents = (data?.incidents || []).filter(
                      (inc) => inc.tractorId === t.id
                    );

                    return (
                      <div key={t.id} className="flex flex-col transition-colors">
                        {/* Ligne principale cliquable pour déplier l'accordéon */}
                        <div
                          onClick={() => toggleUnassignedExpanded(`tractor-${t.id}`)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleUnassignedExpanded(`tractor-${t.id}`);
                            }
                          }}
                          aria-expanded={isExpanded}
                          className={`py-2.5 px-2 rounded cursor-pointer select-none flex items-center justify-between font-mono text-xs gap-2 transition-all ${
                            isExpanded
                              ? `bg-[#131d36] shadow-sm border-l-4 ${
                                  t.status === 'breakdown'
                                    ? 'border-l-red-500'
                                    : t.status === 'maintenance'
                                    ? 'border-l-amber-500'
                                    : 'border-l-[#ff8c00]'
                                }`
                              : 'hover:bg-surface-variant/40 border-l-4 border-l-transparent'
                          }`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-on-surface-variant shrink-0" aria-hidden="true">
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5 text-[#ff8c00]" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </span>
                              <span className="font-bold text-on-surface">{t.plateNumber}</span>
                              {t.status === 'breakdown' ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (can('fleet:manage')) {
                                      openStandaloneStatusModal('tractor', t);
                                    } else {
                                      toggleUnassignedExpanded(`tractor-${t.id}`);
                                    }
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-red-950 text-red-300 border border-red-500/60 text-[9px] font-bold hover:bg-red-900 transition-colors"
                                  title={can('fleet:manage') ? "Cliquer pour gérer la panne du tracteur" : "Tracteur en panne"}
                                >
                                  Panne
                                </button>
                              ) : t.status === 'maintenance' ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (can('fleet:manage')) {
                                      openStandaloneStatusModal('tractor', t);
                                    } else {
                                      toggleUnassignedExpanded(`tractor-${t.id}`);
                                    }
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/60 text-[9px] font-medium hover:bg-amber-900 transition-colors"
                                  title={can('fleet:manage') ? "Cliquer pour gérer la maintenance du tracteur" : "Tracteur en maintenance"}
                                >
                                  Maintenance
                                </button>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-950/60 text-[#4edea3] border border-emerald-500/40 text-[9px]">
                                  Prêt
                                </span>
                              )}
                              {oilDue && (
                                <span className="px-1 py-0.2 rounded bg-amber-950/60 text-amber-400 border border-amber-500/30 text-[9px]">
                                  ⚠️ Vidange
                                </span>
                              )}
                            </div>
                            <div className="text-on-surface-variant text-[11px] truncate pl-5">
                              {t.brandModel || 'Tracteur'} — {t.mileageKm.toLocaleString()} km
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                            {/* Bouton rapide d'attelage visible en ligne fermée si disponible */}
                            {can('couplings:change') && t.status === 'in_service' && !isExpanded && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPreselectedTractorId(t.id);
                                  setPreselectedTrailerId(undefined);
                                  setIsCouplingModalOpen(true);
                                }}
                                className="px-2.5 py-1 rounded bg-[#ff8c00]/20 text-[#ffb77d] hover:bg-[#ff8c00]/30 border border-[#ff8c00]/40 text-[10px] font-medium"
                                title="Atteler ce tracteur"
                              >
                                Atteler
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Accordéon Déplié pour Tracteur non attelé */}
                        {isExpanded && (
                          <div className="p-3 bg-[#020617]/95 border-t border-b border-[#334155] mb-2 rounded-b flex flex-col gap-2.5 font-mono text-xs">
                            {/* Section Panne / Diagnostic si immobilisé */}
                            {(t.status === 'breakdown' || t.status === 'maintenance') && (
                              <div className="rounded border border-red-500/40 bg-red-950/20 p-2.5 flex flex-col gap-2">
                                <div className="flex items-center justify-between pb-1 border-b border-red-500/30">
                                  <div className="flex items-center gap-1.5 text-red-300 font-bold text-[11px] uppercase">
                                    <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                                    <span>Diagnostic & Panne Déclarée</span>
                                  </div>
                                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-red-950/70 border border-red-500/40 text-red-300">
                                    {t.status === 'breakdown' ? 'En Panne' : 'En Maintenance'}
                                  </span>
                                </div>

                                {relatedIncidents.length === 0 ? (
                                  <p className="text-[11px] text-on-surface-variant italic">
                                    Aucun rapport d'incident détaillé enregistré pour ce tracteur.
                                  </p>
                                ) : (
                                  <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center justify-between text-[11px]">
                                      <span className="text-on-surface-variant text-[10px] uppercase font-medium">
                                        Dernière intervention :
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setHistoryModalTarget({
                                            title: `Historique des interventions — Tracteur ${t.plateNumber}`,
                                            subtitle: t.brandModel || undefined,
                                            incidents: relatedIncidents,
                                          })
                                        }
                                        className="text-primary hover:underline font-mono text-[11px] flex items-center gap-1"
                                      >
                                        <Clock className="w-3 h-3" />
                                        <span>Voir l'historique ({relatedIncidents.length})</span>
                                      </button>
                                    </div>
                                    <div className="p-2 rounded bg-[#020617]/80 border border-[#334155]/70 flex flex-col gap-1 text-[11px]">
                                      <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-1.5">
                                          <span
                                            className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                              relatedIncidents[0].type === 'breakdown'
                                                ? 'bg-red-950/80 text-red-300 border border-red-500/40'
                                                : 'bg-amber-950/80 text-amber-300 border border-amber-500/40'
                                            }`}
                                          >
                                            {relatedIncidents[0].type === 'breakdown' ? 'Panne' : 'Maintenance'}
                                          </span>
                                          {relatedIncidents[0].category && (
                                            <span className="font-semibold text-on-surface">
                                              {relatedIncidents[0].category.name}
                                            </span>
                                          )}
                                          {relatedIncidents[0].garage && (
                                            <span className="text-on-surface-variant">
                                              @ {relatedIncidents[0].garage.name}
                                            </span>
                                          )}
                                        </div>
                                        <span className="text-[10px] text-on-surface-variant flex items-center gap-1">
                                          <Clock className="w-3 h-3" />
                                          {new Date(relatedIncidents[0].createdAt).toLocaleString('fr-FR', {
                                            day: '2-digit',
                                            month: '2-digit',
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })}
                                        </span>
                                      </div>
                                      {relatedIncidents[0].notes && (
                                        <p className="text-on-surface-variant font-sans text-xs bg-surface-container/60 p-1.5 rounded">
                                          "{relatedIncidents[0].notes}"
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Détails techniques */}
                            <div className="grid grid-cols-2 gap-2 bg-surface-container border border-[#334155]/60 rounded p-2 text-[11px]">
                              <div>
                                <span className="text-on-surface-variant text-[10px] uppercase block">Modèle / Marque</span>
                                <span className="text-on-surface font-semibold">{t.brandModel || 'Non spécifié'}</span>
                              </div>
                              <div>
                                <span className="text-on-surface-variant text-[10px] uppercase block">Kilométrage / Vidange</span>
                                <span className="text-on-surface">
                                  {t.mileageKm.toLocaleString()} km
                                  {t.nextOilChangeKm && (
                                    <span className="text-on-surface-variant text-[10px] block">
                                      (Prochaine vidange : {t.nextOilChangeKm.toLocaleString()} km)
                                    </span>
                                  )}
                                </span>
                              </div>
                            </div>

                            {/* Barre d'actions harmonisée et lisible dans l'accordéon */}
                            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#334155]/50 items-stretch sm:items-center justify-between">
                              {/* Changer le statut du tracteur */}
                              {can('fleet:manage') && (
                                <button
                                  type="button"
                                  onClick={() => openStandaloneStatusModal('tractor', t)}
                                  className="px-3 py-1.5 rounded bg-surface-container hover:bg-surface-variant border border-[#334155] hover:border-primary text-on-surface text-xs font-semibold transition-colors flex items-center justify-center gap-2 flex-1"
                                >
                                  <Wrench className="w-3.5 h-3.5 text-primary" />
                                  <span>
                                    {t.status === 'in_service'
                                      ? 'Déclarer panne ou maintenance'
                                      : 'Remettre en service / Modifier statut'}
                                  </span>
                                </button>
                              )}

                              {/* Atteler ce tracteur */}
                              {can('couplings:change') && (
                                <button
                                  type="button"
                                  disabled={t.status !== 'in_service'}
                                  onClick={() => {
                                    setPreselectedTractorId(t.id);
                                    setPreselectedTrailerId(undefined);
                                    setIsCouplingModalOpen(true);
                                  }}
                                  className="px-3 py-1.5 rounded bg-[#ff8c00] text-black hover:bg-[#ff8c00]/90 font-mono text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0 shadow-[0_0_10px_rgba(255,140,0,0.2)]"
                                  title={t.status !== 'in_service' ? 'Tracteur immobilisé (panne ou maintenance)' : 'Atteler ce tracteur'}
                                >
                                  <Truck className="w-3.5 h-3.5" />
                                  <span>Atteler ce tracteur</span>
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Remorques libres */}
            <div className="bg-surface border border-[#334155] rounded p-4 flex flex-col gap-3">
              <h2 className="font-mono text-sm font-bold text-on-surface flex items-center justify-between">
                <span>Remorques Non Attelées ({filteredFreeTrailers.length})</span>
                <Truck className="w-4 h-4 text-[#4edea3]" />
              </h2>
              <div className="divide-y divide-[#334155]/40 max-h-[32rem] overflow-y-auto">
                {filteredFreeTrailers.length === 0 ? (
                  <p className="text-xs text-on-surface-variant py-4 text-center">
                    {unassignedStatusFilter === 'ALL'
                      ? 'Toutes les remorques sont actuellement attelées.'
                      : 'Aucune remorque libre ne correspond à ce statut.'}
                  </p>
                ) : (
                  filteredFreeTrailers.map((tr) => {
                    const isExpanded = expandedUnassignedIds.has(`trailer-${tr.id}`);
                    const relatedIncidents = (data?.incidents || []).filter(
                      (inc) => inc.trailerId === tr.id
                    );

                    return (
                      <div key={tr.id} className="flex flex-col transition-colors">
                        {/* Ligne principale cliquable pour déplier l'accordéon */}
                        <div
                          onClick={() => toggleUnassignedExpanded(`trailer-${tr.id}`)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleUnassignedExpanded(`trailer-${tr.id}`);
                            }
                          }}
                          aria-expanded={isExpanded}
                          className={`py-2.5 px-2 rounded cursor-pointer select-none flex items-center justify-between font-mono text-xs gap-2 transition-all ${
                            isExpanded
                              ? `bg-[#131d36] shadow-sm border-l-4 ${
                                  tr.status === 'breakdown'
                                    ? 'border-l-red-500'
                                    : tr.status === 'maintenance'
                                    ? 'border-l-amber-500'
                                    : 'border-l-[#4edea3]'
                                }`
                              : 'hover:bg-surface-variant/40 border-l-4 border-l-transparent'
                          }`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-on-surface-variant shrink-0" aria-hidden="true">
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5 text-[#4edea3]" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </span>
                              <span className="font-bold text-on-surface">{tr.plateNumber}</span>
                              {tr.status === 'breakdown' ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (can('fleet:manage')) {
                                      openStandaloneStatusModal('trailer', tr);
                                    } else {
                                      toggleUnassignedExpanded(`trailer-${tr.id}`);
                                    }
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-red-950 text-red-300 border border-red-500/60 text-[9px] font-bold hover:bg-red-900 transition-colors"
                                  title={can('fleet:manage') ? "Cliquer pour gérer la panne de la remorque" : "Remorque en panne"}
                                >
                                  Panne
                                </button>
                              ) : tr.status === 'maintenance' ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (can('fleet:manage')) {
                                      openStandaloneStatusModal('trailer', tr);
                                    } else {
                                      toggleUnassignedExpanded(`trailer-${tr.id}`);
                                    }
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/60 text-[9px] font-medium hover:bg-amber-900 transition-colors"
                                  title={can('fleet:manage') ? "Cliquer pour gérer la maintenance de la remorque" : "Remorque en maintenance"}
                                >
                                  Maintenance
                                </button>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-950/60 text-[#4edea3] border border-emerald-500/40 text-[9px]">
                                  Prête
                                </span>
                              )}
                              <span className="px-1.5 py-0.2 rounded bg-surface-container border border-[#334155] text-[9px] text-on-surface-variant uppercase">
                                {tr.trailerType}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                            {/* Bouton rapide d'attelage visible en ligne fermée si disponible */}
                            {can('couplings:change') && tr.status === 'in_service' && !isExpanded && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPreselectedTrailerId(tr.id);
                                  setPreselectedTractorId(undefined);
                                  setIsCouplingModalOpen(true);
                                }}
                                className="px-2.5 py-1 rounded bg-[#4edea3]/20 text-[#4edea3] hover:bg-[#4edea3]/30 border border-[#4edea3]/40 text-[10px] font-medium"
                                title="Atteler cette remorque"
                              >
                                Atteler
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Accordéon Déplié pour Remorque non attelée */}
                        {isExpanded && (
                          <div className="p-3 bg-[#020617]/95 border-t border-b border-[#334155] mb-2 rounded-b flex flex-col gap-2.5 font-mono text-xs">
                            {/* Section Panne / Diagnostic si immobilisée */}
                            {(tr.status === 'breakdown' || tr.status === 'maintenance') && (
                              <div className="rounded border border-red-500/40 bg-red-950/20 p-2.5 flex flex-col gap-2">
                                <div className="flex items-center justify-between pb-1 border-b border-red-500/30">
                                  <div className="flex items-center gap-1.5 text-red-300 font-bold text-[11px] uppercase">
                                    <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                                    <span>Diagnostic & Panne Déclarée</span>
                                  </div>
                                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-red-950/70 border border-red-500/40 text-red-300">
                                    {tr.status === 'breakdown' ? 'En Panne' : 'En Maintenance'}
                                  </span>
                                </div>

                                {relatedIncidents.length === 0 ? (
                                  <p className="text-[11px] text-on-surface-variant italic">
                                    Aucun rapport d'incident détaillé enregistré pour cette remorque.
                                  </p>
                                ) : (
                                  <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center justify-between text-[11px]">
                                      <span className="text-on-surface-variant text-[10px] uppercase font-medium">
                                        Dernière intervention :
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setHistoryModalTarget({
                                            title: `Historique des interventions — Remorque ${tr.plateNumber}`,
                                            subtitle: `Type : ${tr.trailerType}`,
                                            incidents: relatedIncidents,
                                          })
                                        }
                                        className="text-primary hover:underline font-mono text-[11px] flex items-center gap-1"
                                      >
                                        <Clock className="w-3 h-3" />
                                        <span>Voir l'historique ({relatedIncidents.length})</span>
                                      </button>
                                    </div>
                                    <div className="p-2 rounded bg-[#020617]/80 border border-[#334155]/70 flex flex-col gap-1 text-[11px]">
                                      <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-1.5">
                                          <span
                                            className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                              relatedIncidents[0].type === 'breakdown'
                                                ? 'bg-red-950/80 text-red-300 border border-red-500/40'
                                                : 'bg-amber-950/80 text-amber-300 border border-amber-500/40'
                                            }`}
                                          >
                                            {relatedIncidents[0].type === 'breakdown' ? 'Panne' : 'Maintenance'}
                                          </span>
                                          {relatedIncidents[0].category && (
                                            <span className="font-semibold text-on-surface">
                                              {relatedIncidents[0].category.name}
                                            </span>
                                          )}
                                          {relatedIncidents[0].garage && (
                                            <span className="text-on-surface-variant">
                                              @ {relatedIncidents[0].garage.name}
                                            </span>
                                          )}
                                        </div>
                                        <span className="text-[10px] text-on-surface-variant flex items-center gap-1">
                                          <Clock className="w-3 h-3" />
                                          {new Date(relatedIncidents[0].createdAt).toLocaleString('fr-FR', {
                                            day: '2-digit',
                                            month: '2-digit',
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })}
                                        </span>
                                      </div>
                                      {relatedIncidents[0].notes && (
                                        <p className="text-on-surface-variant font-sans text-xs bg-surface-container/60 p-1.5 rounded">
                                          "{relatedIncidents[0].notes}"
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Détails techniques */}
                            <div className="grid grid-cols-2 gap-2 bg-surface-container border border-[#334155]/60 rounded p-2 text-[11px]">
                              <div>
                                <span className="text-on-surface-variant text-[10px] uppercase block">Type de benne</span>
                                <span className="text-on-surface font-semibold uppercase">{tr.trailerType}</span>
                              </div>
                              <div>
                                <span className="text-on-surface-variant text-[10px] uppercase block">Statut Actuel</span>
                                <span className="text-on-surface">
                                  {tr.status === 'in_service' ? 'Prête à être attelée' : tr.status === 'breakdown' ? 'Immobilisée pour panne' : 'Immobilisée en atelier'}
                                </span>
                              </div>
                            </div>

                            {/* Barre d'actions harmonisée et lisible dans l'accordéon */}
                            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#334155]/50 items-stretch sm:items-center justify-between">
                              {/* Changer le statut de la remorque */}
                              {can('fleet:manage') && (
                                <button
                                  type="button"
                                  onClick={() => openStandaloneStatusModal('trailer', tr)}
                                  className="px-3 py-1.5 rounded bg-surface-container hover:bg-surface-variant border border-[#334155] hover:border-primary text-on-surface text-xs font-semibold transition-colors flex items-center justify-center gap-2 flex-1"
                                >
                                  <Wrench className="w-3.5 h-3.5 text-primary" />
                                  <span>
                                    {tr.status === 'in_service'
                                      ? 'Déclarer panne ou maintenance'
                                      : 'Remettre en service / Modifier statut'}
                                  </span>
                                </button>
                              )}

                              {/* Atteler cette remorque */}
                              {can('couplings:change') && (
                                <button
                                  type="button"
                                  disabled={tr.status !== 'in_service'}
                                  onClick={() => {
                                    setPreselectedTrailerId(tr.id);
                                    setPreselectedTractorId(undefined);
                                    setIsCouplingModalOpen(true);
                                  }}
                                  className="px-3 py-1.5 rounded bg-[#4edea3] text-black hover:bg-[#4edea3]/90 font-mono text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0 shadow-[0_0_10px_rgba(78,222,163,0.2)]"
                                  title={tr.status !== 'in_service' ? 'Remorque immobilisée (panne ou maintenance)' : 'Atteler cette remorque'}
                                >
                                  <Truck className="w-3.5 h-3.5" />
                                  <span>Atteler cette remorque</span>
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modale d'Attelage */}
      {isCouplingModalOpen && (
        <CouplingModal
          isOpen={isCouplingModalOpen}
          onClose={() => setIsCouplingModalOpen(false)}
          tractors={data?.tractors || []}
          trailers={data?.trailers || []}
          drivers={data?.drivers || []}
          onSuccess={loadFleet}
          initialTractorId={preselectedTractorId}
          initialTrailerId={preselectedTrailerId}
        />
      )}

      {/* Modale de Désattelage */}
      {uncoupleTarget && (
        <UncoupleModal
          isOpen={!!uncoupleTarget}
          onClose={() => setUncoupleTarget(null)}
          couplingId={uncoupleTarget.id}
          couplingLabel={uncoupleTarget.label}
          onSuccess={loadFleet}
        />
      )}

      {/* Modale Unique de Changement de Statut */}
      {statusModalTarget && (
        <StatusChangeModal
          isOpen={!!statusModalTarget}
          onClose={() => setStatusModalTarget(null)}
          target={statusModalTarget}
          initialScope={statusModalScope}
          initialAction={statusModalAction}
          categories={data?.breakdownCategories || []}
          garages={data?.garages || []}
          onSuccess={loadFleet}
          onCategoryCreated={(newCat) => {
            setData((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                breakdownCategories: [...(prev.breakdownCategories || []), newCat],
              };
            });
          }}
        />
      )}

      {/* Modale d'Historique des Interventions */}
      {historyModalTarget && (
        <IncidentHistoryModal
          isOpen={!!historyModalTarget}
          onClose={() => setHistoryModalTarget(null)}
          title={historyModalTarget.title}
          subtitle={historyModalTarget.subtitle}
          incidents={historyModalTarget.incidents}
        />
      )}

      {/* Modale d'Ajout Rapide de Véhicule ou Ensemble */}
      {isAddVehicleOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmittingVehicle) {
              setIsAddVehicleOpen(false);
              resetAddVehicleForm();
            }
          }}
        >
          <div className="w-full max-w-md bg-surface border border-[#334155] rounded-xl overflow-hidden shadow-2xl">
            <div className="p-4 bg-surface-container border-b border-[#334155] flex justify-between items-center">
              <h2 className="font-mono text-sm font-bold text-on-surface flex items-center gap-2">
                <Plus className="w-4 h-4 text-primary" />
                <span>
                  {vehicleKind === 'ensemble'
                    ? 'Ajouter un Attelage (Tracteur + Remorque)'
                    : 'Ajouter un Véhicule à la Flotte'}
                </span>
              </h2>
              <button
                type="button"
                disabled={isSubmittingVehicle}
                onClick={() => {
                  setIsAddVehicleOpen(false);
                  resetAddVehicleForm();
                }}
                className="text-on-surface-variant hover:text-on-surface p-1 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddVehicle} className="p-5 flex flex-col gap-4 font-mono text-xs">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setVehicleKind('tractor')}
                  className={`flex-1 py-2 px-1 rounded text-center transition-colors font-semibold ${
                    vehicleKind === 'tractor'
                      ? 'bg-[#ff8c00] text-black'
                      : 'bg-[#020617] border border-[#334155] text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Tracteur
                </button>
                <button
                  type="button"
                  onClick={() => setVehicleKind('trailer')}
                  className={`flex-1 py-2 px-1 rounded text-center transition-colors font-semibold ${
                    vehicleKind === 'trailer'
                      ? 'bg-[#ff8c00] text-black'
                      : 'bg-[#020617] border border-[#334155] text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Remorque
                </button>
                <button
                  type="button"
                  onClick={() => setVehicleKind('ensemble')}
                  className={`flex-1 py-2 px-1 rounded text-center transition-colors font-semibold flex items-center justify-center gap-1.5 ${
                    vehicleKind === 'ensemble'
                      ? 'bg-[#ff8c00] text-black'
                      : 'bg-[#020617] border border-[#334155] text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Attelage</span>
                </button>
              </div>

              {vehicleKind === 'ensemble' ? (
                <>
                  {/* Section Tracteur */}
                  <div className="p-3 bg-[#020617] border border-[#334155] rounded-lg flex flex-col gap-3">
                    <span className="text-[11px] font-bold text-primary flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5" />
                      1. Tracteur
                    </span>
                    <div className="flex flex-col gap-1.5">
                      <label className="uppercase text-on-surface text-[10px]">
                        Immatriculation du Tracteur *
                      </label>
                      <input
                        type="text"
                        value={newPlate}
                        onChange={(e) => setNewPlate(e.target.value)}
                        placeholder="Ex: 1234 AB"
                        required
                        className="bg-surface border border-[#334155] rounded py-1.5 px-3 text-on-surface focus:outline-none focus:border-[#ff8c00]"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="uppercase text-on-surface text-[10px]">
                        Marque / Modèle (optionnel)
                      </label>
                      <input
                        type="text"
                        value={newModel}
                        onChange={(e) => setNewModel(e.target.value)}
                        placeholder="Ex: RENAULT T-HIGH 520"
                        className="bg-surface border border-[#334155] rounded py-1.5 px-3 text-on-surface focus:outline-none focus:border-[#ff8c00]"
                      />
                    </div>
                  </div>

                  {/* Section Remorque */}
                  <div className="p-3 bg-[#020617] border border-[#334155] rounded-lg flex flex-col gap-3">
                    <span className="text-[11px] font-bold text-primary flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5" />
                      2. Remorque
                    </span>
                    <div className="flex flex-col gap-1.5">
                      <label className="uppercase text-on-surface text-[10px]">
                        Immatriculation de la Remorque *
                      </label>
                      <input
                        type="text"
                        value={newTrailerPlate}
                        onChange={(e) => setNewTrailerPlate(e.target.value)}
                        placeholder="Ex: 1234 REM"
                        required
                        className="bg-surface border border-[#334155] rounded py-1.5 px-3 text-on-surface focus:outline-none focus:border-[#ff8c00]"
                      />
                    </div>
                    {/* Type de Remorque harmonisé */}
                    <SearchableSelect
                      label="Type de Remorque"
                      options={TRAILER_TYPE_OPTIONS}
                      value={newTrailerType}
                      onChange={(val) => setNewTrailerType(val as TrailerType)}
                      placeholder="Sélectionner le type..."
                      required
                    />
                  </div>

                  {/* Chauffeur (optionnel) avec recherche et ajout à la volée */}
                  <SearchableSelect
                    label="Chauffeur assigné (optionnel)"
                    options={(data?.drivers || []).map((d) => ({
                      id: d.id,
                      label: d.fullName,
                      badge: d.isAssigned ? 'En mission' : 'DISPO',
                      badgeColor: d.isAssigned ? 'amber' : 'emerald',
                      subLabel: d.phone ? `Tél: ${d.phone}` : undefined,
                    }))}
                    value={newDriverId}
                    onChange={(val) => setNewDriverId(val)}
                    placeholder="Sélectionner ou saisir un chauffeur..."
                    emptyMessage="Aucun chauffeur trouvé. Vous pouvez l'ajouter ci-dessus."
                    allowCreate
                    createLabel="Ajouter nouveau chauffeur"
                    onCreateNew={async (name) => {
                      const res = await api.post<DriverDTO>('/api/fleet/drivers', { fullName: name });
                      setData((prev) => {
                        if (!prev) return prev;
                        const list = prev.drivers || [];
                        if (list.some((d) => d.id === res.id)) return prev;
                        return { ...prev, drivers: [...list, res] };
                      });
                      return res.id;
                    }}
                    warningNotice={
                      (data?.drivers || []).find((d) => d.id === newDriverId)?.isAssigned ? (
                        <span className="text-amber-400 font-sans text-[11px] normal-case">
                          ⚠️ Déjà en mission
                        </span>
                      ) : undefined
                    }
                  />
                </>
              ) : (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label className="uppercase text-on-surface">Immatriculation (Plaque) *</label>
                    <input
                      type="text"
                      value={newPlate}
                      onChange={(e) => setNewPlate(e.target.value)}
                      placeholder="Ex: 1234 AB"
                      required
                      className="bg-[#020617] border border-[#334155] rounded py-2 px-3 text-on-surface focus:outline-none focus:border-[#ff8c00]"
                    />
                  </div>

                  {vehicleKind === 'tractor' ? (
                    <div className="flex flex-col gap-1.5">
                      <label className="uppercase text-on-surface">Marque / Modèle</label>
                      <input
                        type="text"
                        value={newModel}
                        onChange={(e) => setNewModel(e.target.value)}
                        placeholder="Ex: RENAULT T-HIGH 520"
                        className="bg-[#020617] border border-[#334155] rounded py-2 px-3 text-on-surface focus:outline-none focus:border-[#ff8c00]"
                      />
                    </div>
                  ) : (
                    <SearchableSelect
                      label="Type de Remorque"
                      options={TRAILER_TYPE_OPTIONS}
                      value={newTrailerType}
                      onChange={(val) => setNewTrailerType(val as TrailerType)}
                      placeholder="Sélectionner le type..."
                      required
                    />
                  )}
                </>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[#334155]">
                <button
                  type="button"
                  disabled={isSubmittingVehicle}
                  onClick={() => {
                    setIsAddVehicleOpen(false);
                    resetAddVehicleForm();
                  }}
                  className="px-3 py-1.5 border border-[#334155] rounded hover:bg-surface-variant disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingVehicle}
                  className="px-4 py-1.5 bg-[#ff8c00] hover:bg-[#ff8c00]/90 text-black font-semibold rounded disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSubmittingVehicle ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Ajout en cours...</span>
                    </>
                  ) : vehicleKind === 'ensemble' ? (
                    'Créer l’attelage'
                  ) : (
                    'Ajouter'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
