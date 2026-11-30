import React, { useState, useMemo } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  APILoadingStatus,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation, Phone, Building2 } from 'lucide-react';
import type { FranchiseCentre } from '../types.ts';

interface MarkerPinProps {
  centre: FranchiseCentre;
  isHeadOffice: boolean;
  isSelected: boolean;
  onSelect: (centre: FranchiseCentre) => void;
  onClose: () => void;
}

function CentreMarker({ centre, isHeadOffice, isSelected, onSelect, onClose }: MarkerPinProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: centre.lat, lng: centre.lng }}
        onClick={() => onSelect(centre)}
        title={`${centre.organizationName} (${centre.districtName})`}
      >
        <Pin
          background={isHeadOffice ? '#0B1E3D' : '#1D4ED8'}
          borderColor={'#FFFFFF'}
          glyphColor={'#FFFFFF'}
          scale={isSelected ? 1.3 : isHeadOffice ? 1.2 : 1.0}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onClose}>
          <div className="p-1 text-slate-900">
            <p className="text-xs font-semibold text-blue-700">
              {isHeadOffice ? 'Head Office' : 'Authorized Centre'} · {centre.districtName}
            </p>
            <h4 className="mt-1 text-sm font-bold leading-snug">{centre.organizationName}</h4>
            <p className="mt-1 text-xs text-slate-600">{centre.address}</p>
            <p className="mt-1 text-xs font-mono text-slate-700">{centre.mobile}</p>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${centre.lat},${centre.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
            >
              <Navigation className="h-3 w-3" />
              Get Directions
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function MapStatusGuard({ children }: { children: React.ReactNode }) {
  const status = useApiLoadingStatus();
  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="flex h-full min-h-[340px] flex-col items-center justify-center bg-slate-100 p-6 text-center">
        <MapPin className="h-8 w-8 text-blue-700" />
        <p className="mt-3 text-sm font-semibold text-slate-900">
          Interactive map preview unavailable in current session
        </p>
        <p className="mt-1 max-w-md text-xs text-slate-600">
          Use the district directory cards alongside to view exact addresses, coordinates, and direct Google Maps navigation links.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

interface MapsLocatorProps {
  centres: FranchiseCentre[];
  mode?: 'locator' | 'dhubri-campus';
  selectedDistrict?: string;
  onSelectDistrict?: (district: string) => void;
}

export function MapsLocator({
  centres,
  mode = 'locator',
  selectedDistrict = 'All',
  onSelectDistrict,
}: MapsLocatorProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const filteredCentres = useMemo(() => {
    if (mode === 'dhubri-campus') {
      return centres.filter((c) => c.districtName === 'Dhubri').slice(0, 1);
    }
    if (!selectedDistrict || selectedDistrict === 'All') return centres;
    return centres.filter((c) => c.districtName === selectedDistrict);
  }, [centres, mode, selectedDistrict]);

  const [selectedCentre, setSelectedCentre] = useState<FranchiseCentre | null>(
    filteredCentres[0] ?? null
  );

  const mapCenter = useMemo(() => {
    if (selectedCentre) {
      return { lat: selectedCentre.lat, lng: selectedCentre.lng };
    }
    if (mode === 'dhubri-campus') {
      return { lat: 26.0207, lng: 89.9743 };
    }
    return { lat: 26.25, lng: 90.65 }; // Centered across Lower & Central Assam
  }, [selectedCentre, mode]);

  const defaultZoom = mode === 'dhubri-campus' ? 14 : selectedCentre ? 11 : 8;

  const districtNames = useMemo(() => {
    const unique: string[] = ['All'];
    for (const c of centres) {
      if (!unique.includes(c.districtName)) unique.push(c.districtName);
    }
    return unique;
  }, [centres]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {mode === 'locator' && (
        <div className="flex flex-col gap-3 lg:col-span-5">
          {onSelectDistrict && (
            <div className="flex flex-wrap gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1.5">
              {districtNames.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    onSelectDistrict(d);
                    const match = d === 'All' ? centres[0] : centres.find((c) => c.districtName === d);
                    setSelectedCentre(match ?? null);
                  }}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedDistrict === d
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          )}

          <div className="max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
            {filteredCentres.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-600">
                No active franchise centre listed in this district yet. Apply to become our founding partner in {selectedDistrict}.
              </div>
            ) : (
              filteredCentres.map((centre) => {
                const isHQ = centre.centerCode === 'SPEI-DHB-001';
                const active = selectedCentre?.id === centre.id;
                return (
                  <button
                    key={centre.id}
                    type="button"
                    onClick={() => setSelectedCentre(centre)}
                    className={`w-full rounded-lg border p-4 text-left transition-colors ${
                      active
                        ? 'border-blue-700 bg-blue-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-mono font-medium text-blue-700">{centre.centerCode}</span>
                      <span>
                        {isHQ ? 'Head Office' : 'Authorized Centre'} · {centre.districtName}
                      </span>
                    </div>
                    <h4 className="mt-1.5 font-display text-sm font-semibold text-slate-900">
                      {centre.organizationName}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{centre.address}</p>
                    <div className="mt-2.5 flex items-center gap-4 text-xs text-slate-700">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {centre.mobile}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5 text-slate-400" />
                        {centre.state}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      <div
        className={`${
          mode === 'locator' ? 'lg:col-span-7' : 'lg:col-span-12'
        } h-[380px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100`}
      >
        {apiKey ? (
          <APIProvider apiKey={apiKey} libraries={['marker']} language="en" region="IN">
            <MapStatusGuard>
              <GoogleMap
                mapId="DEMO_MAP_ID"
                center={mapCenter}
                zoom={defaultZoom}
                gestureHandling="cooperative"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                style={{ width: '100%', height: '100%' }}
              >
                {filteredCentres.map((centre) => (
                  <CentreMarker
                    key={centre.id}
                    centre={centre}
                    isHeadOffice={centre.centerCode === 'SPEI-DHB-001'}
                    isSelected={selectedCentre?.id === centre.id}
                    onSelect={setSelectedCentre}
                    onClose={() => setSelectedCentre(null)}
                  />
                ))}
              </GoogleMap>
            </MapStatusGuard>
          </APIProvider>
        ) : (
          <div className="flex h-full flex-col items-center justify-center bg-slate-50 p-6 text-center">
            <MapPin className="h-9 w-9 text-blue-700" />
            <h4 className="mt-3 font-display text-base font-semibold text-slate-900">
              {mode === 'dhubri-campus'
                ? 'Success Point Head Office — Dhubri, Assam'
                : 'Assam Multi-District Centre Map'}
            </h4>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600">
              GTB Road, Ward No. 12, Near Circuit House, Dhubri, Assam 783301 · Coordinates: 26.0207° N, 89.9743° E
            </p>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${mapCenter.lat},${mapCenter.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Navigation className="h-3.5 w-3.5" />
              Open in Google Maps
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
