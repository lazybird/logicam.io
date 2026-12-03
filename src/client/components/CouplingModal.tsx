import React, { useState, useEffect } from 'react';
import { X, Link2, Truck, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import type { TractorDTO, TrailerDTO, DriverDTO } from '../../shared/types';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect';
import { useEscapeKey } from '../hooks/useEscapeKey';

interface CouplingModalProps {
  isOpen: boolean;
  onClose: () => void;
  tractors: TractorDTO[];
  trailers: TrailerDTO[];
  drivers?: DriverDTO[];
  onSuccess: () => void;
  initialTractorId?: string;
  initialTrailerId?: string;
}

export const CouplingModal: React.FC<CouplingModalProps> = ({
  isOpen,
  onClose,
  tractors,
  trailers,
  drivers = [],
  onSuccess,
  initialTractorId,
  initialTrailerId,
}) => {
  const [selectedTractorId, setSelectedTractorId] = useState(initialTractorId || '');
  const [selectedTrailerId, setSelectedTrailerId] = useState(initialTrailerId || '');
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [driverList, setDriverList] = useState<DriverDTO[]>(drivers);

  // Synchronisation des chauffeurs
  useEffect(() => {
    setDriverList(drivers);
  }, [drivers]);

  // Fermeture par touche Échap
  useEscapeKey(isOpen, onClose);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTractorId || !selectedTrailerId) {
      setError('Veuillez sélectionner à la fois un tracteur et une remorque');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const selectedDriver = driverList.find((d) => d.id === selectedDriverId);
      await api.post('/api/fleet/couple', {
        tractorId: selectedTractorId,
        trailerId: selectedTrailerId,
        driverId: selectedDriver?.id || undefined,
        driverName: selectedDriver ? selectedDriver.fullName : undefined,
        orderNumber: orderNumber.trim() || undefined,
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la création de l’attelage');
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedTractor = tractors.find((t) => t.id === selectedTractorId);
  const selectedTrailer = trailers.find((tr) => tr.id === selectedTrailerId);
  const selectedDriver = driverList.find((d) => d.id === selectedDriverId);

  // Préparation des options pour SearchableSelect
  const tractorOptions: SearchableSelectOption[] = tractors.map((t) => ({
    id: t.id,
    label: t.plateNumber,
    badge: t.isCoupled ? 'Attelé' : 'Disponible',
    badgeColor: t.isCoupled ? 'amber' : 'emerald',
    subLabel: t.brandModel || undefined,
  }));

  const trailerOptions: SearchableSelectOption[] = trailers.map((tr) => ({
    id: tr.id,
    label: tr.plateNumber,
    badge: tr.isCoupled ? 'Attelé' : 'Disponible',
    badgeColor: tr.isCoupled ? 'amber' : 'emerald',
    subLabel: `Type: ${tr.trailerType}`,
  }));

  const driverOptions: SearchableSelectOption[] = driverList.map((d) => ({
    id: d.id,
    label: d.fullName,
    badge: d.isAssigned ? 'En mission' : 'Disponible',
    badgeColor: d.isAssigned ? 'amber' : 'emerald',
    subLabel: d.phone ? `Tél: ${d.phone}` : undefined,
  }));

  const handleCreateDriver = async (name: string): Promise<string> => {
    const res = await api.post<DriverDTO>('/api/fleet/drivers', { fullName: name });
    setDriverList((prev) => {
      if (prev.some((d) => d.id === res.id)) return prev;
      return [...prev, res];
    });
    return res.id;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-surface border border-[#334155] rounded-xl overflow-visible shadow-2xl flex flex-col">
        {/* En-tête */}
        <div className="p-4 bg-surface-container border-b border-[#334155] rounded-t-xl flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Link2 className="w-5 h-5 text-primary" />
            <h2 className="font-sans text-base font-bold text-on-surface">
              Nouvel attelage
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-variant transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Formulaire */}
        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          {error && (
            <div className="p-3 bg-red-950/50 border border-red-500/40 rounded text-red-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Sélection du Tracteur avec Recherche et UX Mobile */}
          <SearchableSelect
            label="Tracteur"
            required
            options={tractorOptions}
            value={selectedTractorId}
            onChange={(val) => setSelectedTractorId(val)}
            placeholder="Sélectionner ou rechercher un tracteur..."
            emptyMessage="Aucun tracteur correspondant trouvé"
            warningNotice={
              selectedTractor?.isCoupled ? (
                <span className="text-amber-400 font-sans text-[11px] normal-case">
                  ⚠️ Déjà attelé (sera réaffecté)
                </span>
              ) : undefined
            }
          />

          {/* Sélection de la Remorque avec Recherche et UX Mobile */}
          <SearchableSelect
            label="Remorque"
            required
            options={trailerOptions}
            value={selectedTrailerId}
            onChange={(val) => setSelectedTrailerId(val)}
            placeholder="Sélectionner ou rechercher une remorque..."
            emptyMessage="Aucune remorque correspondante trouvée"
            warningNotice={
              selectedTrailer?.isCoupled ? (
                <span className="text-amber-400 font-sans text-[11px] normal-case">
                  ⚠️ Déjà attelée (sera réaffectée)
                </span>
              ) : undefined
            }
          />

          {/* Chauffeur avec Recherche et Création Directe */}
          <SearchableSelect
            label="Chauffeur assigné (optionnel)"
            options={driverOptions}
            value={selectedDriverId}
            onChange={(val) => setSelectedDriverId(val)}
            placeholder="Sélectionner ou saisir un chauffeur..."
            emptyMessage="Aucun chauffeur trouvé. Vous pouvez l'ajouter ci-dessus."
            allowCreate
            createLabel="Ajouter nouveau chauffeur"
            onCreateNew={handleCreateDriver}
            warningNotice={
              selectedDriver?.isAssigned ? (
                <span className="text-amber-400 font-sans text-[11px] normal-case">
                  ⚠️ Déjà en mission (sera réaffecté)
                </span>
              ) : undefined
            }
          />

          {/* N° d'ordre personnalisé */}
          <div className="flex flex-col gap-1.5">
            <label className="font-sans text-sm font-medium text-on-surface">
              N° d'ordre (optionnel)
            </label>
            <input
              type="text"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="Ex: #ORD-9930"
              className="bg-[#020617] border border-[#334155] rounded-lg text-on-surface font-mono text-sm py-2.5 px-3 placeholder:text-slate-400 focus:outline-none focus:border-[#ff8c00] transition-colors"
            />
            <span className="font-sans text-xs text-slate-400">
              Généré automatiquement si vide
            </span>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 mt-4 pt-4 border-t border-[#334155]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 border border-[#334155] rounded-lg font-sans text-sm font-medium text-on-surface-variant hover:bg-surface-variant transition-colors"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !selectedTractorId || !selectedTrailerId}
              className="px-5 py-2 bg-[#ff8c00] hover:bg-[#ff8c00]/90 text-[#0f172a] font-sans text-sm font-semibold rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              <Truck className="w-4 h-4" />
              <span>{isSubmitting ? 'Attelage en cours...' : 'Valider l’attelage'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
