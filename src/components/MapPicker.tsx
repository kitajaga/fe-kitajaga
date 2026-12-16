"use client";

import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from "react-leaflet";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCrosshairs } from "@fortawesome/free-solid-svg-icons/faCrosshairs";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const DefaultIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

const FALLBACK_COORDS: [number, number] = [-7.7956, 110.3695];

interface MapPickerProps {
  initialLatitude?: number;
  initialLongitude?: number;
  defaultLatitude?: number;
  defaultLongitude?: number;
  onLocationSelect: (lat: number, lng: number) => void;
}

function MapClickHandler({ onSelect }: { onSelect: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onSelect(e.latlng.lat, e.latlng.lng);
    }
  });
  return null;
}

function MapUpdater({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom, { animate: true });
  }, [center[0], center[1], zoom, map]);
  return null;
}

export default function MapPicker({
  initialLatitude,
  initialLongitude,
  defaultLatitude,
  defaultLongitude,
  onLocationSelect,
}: MapPickerProps) {
  const [userCenter, setUserCenter] = useState<[number, number]>(
    defaultLatitude !== undefined && defaultLongitude !== undefined
      ? [defaultLatitude, defaultLongitude]
      : FALLBACK_COORDS
  );
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (defaultLatitude !== undefined && defaultLongitude !== undefined) {
      setUserCenter([defaultLatitude, defaultLongitude]);
      return;
    }
    if (initialLatitude !== undefined && initialLongitude !== undefined) {
      return;
    }
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserCenter([pos.coords.latitude, pos.coords.longitude]);
        },
        () => {
          // Keep fallback coordinates when permission denied
        },
        { timeout: 5000 }
      );
    }
  }, [defaultLatitude, defaultLongitude, initialLatitude, initialLongitude]);

  const hasPin = initialLatitude !== undefined && initialLongitude !== undefined;
  const center: [number, number] = hasPin
    ? [initialLatitude!, initialLongitude!]
    : userCenter;
  const zoom = hasPin ? 16 : 14;

  const handleRecenter = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setUserCenter([lat, lng]);
        onLocationSelect(lat, lng);
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { timeout: 5000 }
    );
  };

  return (
    <div style={{ height: "100%", width: "100%", position: "relative", zIndex: 1, borderRadius: "8px", overflow: "hidden" }}>
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={true}
        style={{ height: "100%", width: "100%" }}
        attributionControl={false}
      >
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <MapClickHandler onSelect={onLocationSelect} />
        {hasPin && <Marker position={[initialLatitude!, initialLongitude!]} />}
        <MapUpdater center={center} zoom={zoom} />
      </MapContainer>

      <button
        type="button"
        onClick={handleRecenter}
        disabled={locating}
        style={{
          position: "absolute",
          right: "10px",
          bottom: "10px",
          zIndex: 1000,
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          padding: "7px 11px",
          background: "#ffffff",
          color: "#0f172a",
          border: "1px solid #cbd5e1",
          borderRadius: "8px",
          boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
          fontSize: "12px",
          fontWeight: 600,
          cursor: "pointer",
        }}
      >
        <FontAwesomeIcon icon={faCrosshairs} />
        {locating ? "Mencari..." : "Lokasi Saya"}
      </button>
    </div>
  );
}
