import React, { useState, useEffect } from 'react';
import { MapPin, Navigation, AlertTriangle, Check } from 'lucide-react';

interface LocationPickerProps {
  initialLandmark?: string | null;
  initialArea?: string | null;
  initialCity?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  onChange: (data: { landmark: string; area: string; city: string; lat: number | null; lng: number | null }) => void;
}

// Default center: Civil Lines, Prayagraj (25.4484, 81.8340)
const DEFAULT_LAT = 25.4484;
const DEFAULT_LNG = 81.8340;

export const LocationPicker: React.FC<LocationPickerProps> = ({
  initialLandmark = '',
  initialArea = '',
  initialCity = 'Prayagraj',
  latitude = null,
  longitude = null,
  onChange,
}) => {
  const [landmark, setLandmark] = useState(initialLandmark || '');
  const [area, setArea] = useState(initialArea || '');
  const [city, setCity] = useState(initialCity || 'Prayagraj');
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({
    lat: latitude,
    lng: longitude,
  });
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsMsg, setGpsMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  useEffect(() => {
    if (initialLandmark) setLandmark(initialLandmark);
    if (initialArea) setArea(initialArea);
    if (initialCity) setCity(initialCity);
  }, [initialLandmark, initialArea, initialCity]);

  const handleUpdate = (updated: { landmark?: string; area?: string; city?: string; lat?: number | null; lng?: number | null }) => {
    const nextLandmark = updated.landmark !== undefined ? updated.landmark : landmark;
    const nextArea = updated.area !== undefined ? updated.area : area;
    const nextCity = updated.city !== undefined ? updated.city : city;
    const nextLat = updated.lat !== undefined ? updated.lat : coords.lat;
    const nextLng = updated.lng !== undefined ? updated.lng : coords.lng;

    onChange({
      landmark: nextLandmark,
      area: nextArea,
      city: nextCity,
      lat: nextLat,
      lng: nextLng,
    });
  };

  const handleRequestGPS = () => {
    if (!('geolocation' in navigator)) {
      setGpsMsg({ type: 'error', text: 'Geolocation is not supported by your browser. Please enter location manually.' });
      return;
    }

    setGpsLoading(true);
    setGpsMsg({ type: 'info', text: 'Requesting device GPS permission...' });

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude: lat, longitude: lng } = position.coords;
        setCoords({ lat, lng });
        setGpsLoading(false);
        setGpsMsg({ type: 'success', text: `GPS coordinates captured: ${lat.toFixed(4)}, ${lng.toFixed(4)}` });
        handleUpdate({ lat, lng });
      },
      (error) => {
        setGpsLoading(false);
        if (error.code === error.PERMISSION_DENIED) {
          setGpsMsg({ type: 'error', text: 'GPS permission denied. You can manually enter the landmark and area below.' });
        } else {
          setGpsMsg({ type: 'error', text: 'Could not obtain GPS position. Please enter manually.' });
        }
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const displayLat = coords.lat || DEFAULT_LAT;
  const displayLng = coords.lng || DEFAULT_LNG;

  return (
    <div className="space-y-4 bg-white border border-border p-5 rounded-xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MapPin className="w-5 h-5 text-accent" />
          <h3 className="font-bold text-sm text-primary uppercase tracking-wider">Location Verification</h3>
        </div>
        <button
          type="button"
          onClick={handleRequestGPS}
          disabled={gpsLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-secondary text-primary hover:bg-secondary-hover transition-colors disabled:opacity-50"
        >
          <Navigation className={`w-3.5 h-3.5 ${gpsLoading ? 'animate-spin' : ''}`} />
          {gpsLoading ? 'Detecting GPS...' : 'Use My Current Location'}
        </button>
      </div>

      {gpsMsg && (
        <div className={`p-3 rounded-lg text-xs flex items-center gap-2 ${
          gpsMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' :
          gpsMsg.type === 'error' ? 'bg-amber-50 text-amber-800 border border-amber-200' :
          'bg-blue-50 text-blue-800 border border-blue-200'
        }`}>
          {gpsMsg.type === 'success' && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
          {gpsMsg.type === 'error' && <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />}
          <span>{gpsMsg.text}</span>
        </div>
      )}

      {/* Embedded OpenStreetMap View via iframe */}
      <div className="relative rounded-lg overflow-hidden border border-border h-44 bg-[#E4E2DA]">
        <iframe
          title="OpenStreetMap Location"
          width="100%"
          height="100%"
          frameBorder="0"
          scrolling="no"
          marginHeight={0}
          marginWidth={0}
          src={`https://www.openstreetmap.org/export/embed.html?bbox=${displayLng - 0.008}%2C${displayLat - 0.006}%2C${displayLng + 0.008}%2C${displayLat + 0.006}&layer=mapnik&marker=${displayLat}%2C${displayLng}`}
        />
        <div className="absolute bottom-2 left-2 bg-white/90 backdrop-blur-xs px-2 py-1 rounded text-[11px] font-mono text-muted border border-border">
          {coords.lat ? `GPS: ${coords.lat.toFixed(4)}, ${coords.lng?.toFixed(4)}` : `Default Preview: ${city}`}
        </div>
      </div>

      {/* Manual Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
        <div>
          <label className="block text-xs font-semibold text-charcoal mb-1">
            Nearest Landmark <span className="text-accent">*</span>
          </label>
          <input
            type="text"
            value={landmark}
            onChange={(e) => {
              setLandmark(e.target.value);
              handleUpdate({ landmark: e.target.value });
            }}
            placeholder="e.g. Near Hanuman Mandir"
            className="w-full text-xs px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary bg-background/50"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-charcoal mb-1">
            Area / Locality
          </label>
          <input
            type="text"
            value={area}
            onChange={(e) => {
              setArea(e.target.value);
              handleUpdate({ area: e.target.value });
            }}
            placeholder="e.g. Civil Lines, Gali No. 4"
            className="w-full text-xs px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary bg-background/50"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-charcoal mb-1">
            City
          </label>
          <input
            type="text"
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              handleUpdate({ city: e.target.value });
            }}
            placeholder="Prayagraj"
            className="w-full text-xs px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary bg-background/50"
          />
        </div>
      </div>
    </div>
  );
};
