import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const ITALY_CENTER = [42.5, 12.5];

export function extractCompanyCoords(a) {
    if (!a) return null;
    let loc = a.location;
    if (typeof loc === "string") {
        const s = loc.trim();
        if (s.startsWith("{") || s.startsWith("[")) {
            try {
                loc = JSON.parse(s);
            } catch {
                loc = null;
            }
        } else {
            loc = null;
        }
    }
    const toNum = (v) => {
        if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
        if (typeof v === "string") {
            const t = v.trim().replace(",", ".");
            return t ? Number(t) : NaN;
        }
        return NaN;
    };

    let lat = NaN;
    let lng = NaN;
    if (Array.isArray(loc) && loc.length >= 2) {
        lng = toNum(loc[0]);
        lat = toNum(loc[1]);
    } else if (loc && typeof loc === "object") {
        if (Array.isArray(loc.coordinates) && loc.coordinates.length >= 2) {
            lng = toNum(loc.coordinates[0]);
            lat = toNum(loc.coordinates[1]);
        } else {
            lat = toNum(loc.lat ?? loc.latitude);
            lng = toNum(loc.lng ?? loc.lon ?? loc.longitude);
        }
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        lat = toNum(a.lat ?? a.latitude);
        lng = toNum(a.lng ?? a.lon ?? a.longitude);
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    if (lat === 0 && lng === 0) return null;
    return [lat, lng];
}

function pinIcon(label) {
    return L.divIcon({
        className: "cl-map-pin",
        html: `<span><b>${label}</b></span>`,
        iconSize: [34, 34],
        iconAnchor: [17, 34],
        popupAnchor: [0, -30],
    });
}

function userIcon() {
    return L.divIcon({
        className: "cl-map-user",
        html: "<span></span>",
        iconSize: [18, 18],
        iconAnchor: [9, 9],
    });
}

function Recenter({ center, zoom, coordsList, hasUserGeo }) {
    const map = useMap();
    useEffect(() => {
        if (!hasUserGeo && coordsList.length > 1) {
            const bounds = L.latLngBounds(coordsList);
            if (bounds.isValid()) {
                map.fitBounds(bounds, { padding: [36, 36], maxZoom: 11 });
                return;
            }
        }
        map.setView(center, zoom);
    }, [center, zoom, coordsList, hasUserGeo, map]);
    return null;
}

export default function MapView({ items, geo, radius }) {
    const withCoords = useMemo(
        () =>
            (items || [])
                .filter((a) => a && !a.suspended && a.attivo !== false)
                .map((a) => {
                    const coords = extractCompanyCoords(a);
                    return coords ? { ...a, _coords: coords } : null;
                })
                .filter(Boolean),
        [items]
    );

    const coordsList = useMemo(() => withCoords.map((a) => a._coords), [withCoords]);
    const center = useMemo(
        () =>
            geo
                ? [geo.lat, geo.lng]
                : withCoords.length === 1
                  ? withCoords[0]._coords
                  : ITALY_CENTER,
        [geo, withCoords]
    );
    const zoom = geo ? (radius <= 10 ? 11 : radius <= 25 ? 10 : radius <= 50 ? 9 : 8) : withCoords.length === 1 ? 11 : 5;

    return (
        <div
            className="cl-map-container relative z-0 isolate rounded-3xl overflow-hidden border border-white/10 h-[520px]"
            data-testid="directory-map"
        >
            <MapContainer center={center} zoom={zoom} scrollWheelZoom className="relative z-0 h-full w-full">
                <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                />
                <Recenter center={center} zoom={zoom} coordsList={coordsList} hasUserGeo={Boolean(geo)} />
                {geo && (
                    <Circle
                        center={center}
                        radius={radius * 1000}
                        pathOptions={{ color: "#FF5A1F", fillColor: "#FF5A1F", fillOpacity: 0.08, weight: 1.5 }}
                    />
                )}
                {geo && <Marker position={center} icon={userIcon()} />}
                {withCoords.map((a) => (
                    <Marker
                        key={a.id}
                        position={a._coords}
                        icon={pinIcon((a.nome || "?").slice(0, 1).toUpperCase())}
                    >
                        <Popup>
                            <div style={{ fontFamily: "system-ui" }}>
                                <strong>{a.nome}</strong>
                                {a.indirizzo && <div style={{ fontSize: 12, color: "#64748b" }}>{a.indirizzo}</div>}
                                <div style={{ fontSize: 12, color: "#475569" }}>{a.zone?.join(" · ")}</div>
                                {a.distance_km != null && <div style={{ fontSize: 12 }}>a {a.distance_km} km</div>}
                                <a
                                    href={`/aziende/${a.id}`}
                                    data-testid={`map-link-${a.id}`}
                                    style={{ color: "#E0480E", fontWeight: 600, fontSize: 13 }}
                                >
                                    Vedi profilo →
                                </a>
                            </div>
                        </Popup>
                    </Marker>
                ))}
            </MapContainer>
        </div>
    );
}
