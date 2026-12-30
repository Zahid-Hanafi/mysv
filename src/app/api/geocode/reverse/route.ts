import { NextResponse, type NextRequest } from 'next/server'

// Lightweight server-side cache keyed by ~11m grid cell (4 decimal places)
const geocodeCache = new Map<string, { address: string; expiresAt: number }>()
const CACHE_TTL_MS = 10 * 60 * 1000

export async function GET(request: NextRequest) {
  const latStr = request.nextUrl.searchParams.get('lat')
  const lngStr = request.nextUrl.searchParams.get('lng')

  const lat = Number(latStr)
  const lng = Number(lngStr)

  if (
    !latStr ||
    !lngStr ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return NextResponse.json({ error: 'Invalid GPS coordinates' }, { status: 400 })
  }

  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`
  const now = Date.now()
  const cached = geocodeCache.get(cacheKey)
  if (cached && cached.expiresAt > now) {
    return NextResponse.json({ address: cached.address, cached: true })
  }

  let resolvedAddress = ''

  // Primary: OpenStreetMap Nominatim reverse geocoding
  try {
    const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(6)
    )}&lon=${encodeURIComponent(lng.toFixed(6))}&zoom=18&addressdetails=1`

    const res = await fetch(nominatimUrl, {
      headers: {
        'User-Agent': 'MySV-Workforce-System/2.0 (attendance-geocoder)',
        'Accept-Language': 'en-MY,en;q=0.9',
      },
      signal: AbortSignal.timeout(4500),
      cache: 'no-store',
    })

    if (res.ok) {
      const data = (await res.json()) as {
        display_name?: string
        name?: string
        address?: Record<string, string | undefined>
      }
      if (data.display_name && data.display_name.trim().length > 0) {
        resolvedAddress = data.display_name.trim()
      }
    }
  } catch {
    // Fall through to secondary provider
  }

  // Secondary fallback: BigDataCloud reverse geocode
  if (!resolvedAddress) {
    try {
      const fallbackUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        lat.toFixed(6)
      )}&longitude=${encodeURIComponent(lng.toFixed(6))}&localityLanguage=en`
      const res = await fetch(fallbackUrl, {
        signal: AbortSignal.timeout(3500),
        cache: 'no-store',
      })
      if (res.ok) {
        const data = (await res.json()) as {
          locality?: string
          city?: string
          principalSubdivision?: string
          countryName?: string
        }
        const parts = [
          data.locality,
          data.city && data.city !== data.locality ? data.city : undefined,
          data.principalSubdivision,
          data.countryName,
        ].filter(Boolean)
        if (parts.length > 0) {
          resolvedAddress = `${parts.join(', ')} (${lat.toFixed(5)}, ${lng.toFixed(5)})`
        }
      }
    } catch {
      // Fall through to coordinate string
    }
  }

  if (!resolvedAddress) {
    resolvedAddress = `Verified GPS Position (${lat.toFixed(6)}, ${lng.toFixed(6)})`
  }

  if (geocodeCache.size > 250) {
    const oldestKey = geocodeCache.keys().next().value
    if (oldestKey) geocodeCache.delete(oldestKey)
  }
  geocodeCache.set(cacheKey, {
    address: resolvedAddress,
    expiresAt: now + CACHE_TTL_MS,
  })

  return NextResponse.json({ address: resolvedAddress, cached: false })
}
