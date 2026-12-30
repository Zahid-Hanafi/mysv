'use client'

import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { ExternalLink, Maximize2 } from 'lucide-react'

interface LiveAttendanceMapProps {
  workerLat: number | null
  workerLng: number | null
  accuracyM: number | null
  branchLat: number
  branchLng: number
  branchName: string
  allowedRadiusM: number
  withinRadius: boolean
  recenterSignal: number
}

export default function LiveAttendanceMap({
  workerLat,
  workerLng,
  accuracyM,
  branchLat,
  branchLng,
  branchName,
  allowedRadiusM,
  withinRadius,
  recenterSignal,
}: LiveAttendanceMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const branchMarkerRef = useRef<L.Marker | null>(null)
  const geofenceCircleRef = useRef<L.Circle | null>(null)
  const workerMarkerRef = useRef<L.Marker | null>(null)
  const accuracyCircleRef = useRef<L.Circle | null>(null)
  const hasCenteredOnWorkerRef = useRef(false)

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const initialCenter: [number, number] =
      workerLat != null && workerLng != null
        ? [workerLat, workerLng]
        : [branchLat, branchLng]

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 17,
      zoomControl: true,
      attributionControl: false,
    })

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 20,
      subdomains: 'abcd',
    }).addTo(map)

    const branchIcon = L.divIcon({
      className: 'mysv-branch-pin',
      html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:#721C24;border:2.5px solid #D4AF37;color:#ffffff;font-weight:700;font-size:13px;box-shadow:0 4px 10px rgba(0,0,0,0.28);">🏢</div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    })

    branchMarkerRef.current = L.marker([branchLat, branchLng], {
      icon: branchIcon,
    })
      .addTo(map)
      .bindTooltip(`${branchName} (${allowedRadiusM}m geofence)`, {
        direction: 'top',
        offset: [0, -14],
      })

    geofenceCircleRef.current = L.circle([branchLat, branchLng], {
      radius: allowedRadiusM,
      color: '#721C24',
      weight: 2,
      dashArray: '6 4',
      fillColor: '#721C24',
      fillOpacity: 0.1,
    }).addTo(map)

    mapRef.current = map

    setTimeout(() => {
      map.invalidateSize()
    }, 120)

    return () => {
      map.remove()
      mapRef.current = null
      branchMarkerRef.current = null
      geofenceCircleRef.current = null
      workerMarkerRef.current = null
      accuracyCircleRef.current = null
      hasCenteredOnWorkerRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Update branch geofence styling dynamically based on withinRadius
  useEffect(() => {
    if (!geofenceCircleRef.current || !branchMarkerRef.current) return
    branchMarkerRef.current.setLatLng([branchLat, branchLng])
    geofenceCircleRef.current.setLatLng([branchLat, branchLng])
    geofenceCircleRef.current.setRadius(allowedRadiusM)
    geofenceCircleRef.current.setStyle({
      color: withinRadius ? '#059669' : '#721C24',
      fillColor: withinRadius ? '#10b981' : '#e11d48',
      fillOpacity: withinRadius ? 0.13 : 0.1,
    })
  }, [branchLat, branchLng, allowedRadiusM, withinRadius])

  // Update live worker GPS marker every 5 seconds without reloading tiles
  useEffect(() => {
    const map = mapRef.current
    if (!map || workerLat == null || workerLng == null) return

    const dotColor = withinRadius ? '#059669' : '#721C24'
    const haloColor = withinRadius ? 'rgba(16,185,129,0.28)' : 'rgba(225,29,72,0.28)'

    const workerIcon = L.divIcon({
      className: 'mysv-worker-pin',
      html: `
        <div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;">
          <span style="position:absolute;width:30px;height:30px;border-radius:9999px;background:${haloColor};"></span>
          <span style="position:relative;width:16px;height:16px;border-radius:9999px;background:${dotColor};border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></span>
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    })

    if (!workerMarkerRef.current) {
      workerMarkerRef.current = L.marker([workerLat, workerLng], {
        icon: workerIcon,
        zIndexOffset: 1000,
      })
        .addTo(map)
        .bindTooltip('Your Live GPS Position', {
          direction: 'top',
          offset: [0, -12],
        })
    } else {
      workerMarkerRef.current.setLatLng([workerLat, workerLng])
      workerMarkerRef.current.setIcon(workerIcon)
    }

    const clampedAccuracy = Math.max(8, Math.min(accuracyM ?? 20, 400))
    if (!accuracyCircleRef.current) {
      accuracyCircleRef.current = L.circle([workerLat, workerLng], {
        radius: clampedAccuracy,
        color: dotColor,
        weight: 1,
        fillColor: dotColor,
        fillOpacity: 0.08,
      }).addTo(map)
    } else {
      accuracyCircleRef.current.setLatLng([workerLat, workerLng])
      accuracyCircleRef.current.setRadius(clampedAccuracy)
      accuracyCircleRef.current.setStyle({
        color: dotColor,
        fillColor: dotColor,
      })
    }

    if (!hasCenteredOnWorkerRef.current) {
      hasCenteredOnWorkerRef.current = true
      map.setView([workerLat, workerLng], 17, { animate: true })
    }
  }, [workerLat, workerLng, accuracyM, withinRadius])

  // Explicit recenter when worker presses "Relocate"
  useEffect(() => {
    const map = mapRef.current
    if (!map || recenterSignal === 0 || workerLat == null || workerLng == null) return
    map.flyTo([workerLat, workerLng], 18, { duration: 0.65 })
  }, [recenterSignal, workerLat, workerLng])

  function handleFitBoth() {
    const map = mapRef.current
    if (!map) return
    if (workerLat != null && workerLng != null) {
      const bounds = L.latLngBounds([
        [workerLat, workerLng],
        [branchLat, branchLng],
      ])
      map.fitBounds(bounds.pad(0.32), { maxZoom: 18 })
    } else {
      map.setView([branchLat, branchLng], 17)
    }
  }

  return (
    <div className="relative w-full h-52 sm:h-60 rounded-xl overflow-hidden border border-[var(--border)] bg-[#F5F2F2]">
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Top-right Map Utility Pills */}
      <div className="absolute top-2.5 right-2.5 z-[400] flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleFitBoth}
          className="px-2.5 py-1.5 rounded-lg bg-white/95 hover:bg-white border border-[var(--border)] shadow-sm text-[11px] font-semibold text-black flex items-center gap-1 transition-colors"
          title="Show both your position and branch geofence"
        >
          <Maximize2 className="w-3 h-3 text-[#721C24]" />
          <span>View Branch &amp; Me</span>
        </button>

        {workerLat != null && workerLng != null && (
          <a
            href={`https://www.google.com/maps?q=${workerLat},${workerLng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1.5 rounded-lg bg-white/95 hover:bg-white border border-[var(--border)] shadow-sm text-[11px] font-semibold text-[#721C24] flex items-center gap-1 transition-colors"
            title="Open live position in Google Maps"
          >
            <span>Google Maps</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      {/* Bottom-left Map Legend */}
      <div className="absolute bottom-2 left-2 z-[400] px-2.5 py-1 rounded-lg bg-white/92 backdrop-blur-xs border border-[var(--border)] shadow-xs flex items-center gap-3 text-[10px] font-medium text-[#4A4243]">
        <span className="flex items-center gap-1">
          <span
            className="w-2.5 h-2.5 rounded-full inline-block border border-white shadow-2xs"
            style={{ background: withinRadius ? '#059669' : '#721C24' }}
          />
          You
        </span>
        <span className="flex items-center gap-1">
          <span>🏢</span>
          Branch ({allowedRadiusM}m)
        </span>
      </div>
    </div>
  )
}
