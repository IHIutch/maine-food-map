import 'mapbox-gl/dist/mapbox-gl.css'
import { useState } from 'react'
import Map, { Marker, NavigationControl } from 'react-map-gl/mapbox'

import { clientEnv } from '../utils/env'

export default function ReviewMap({ latitude, longitude, onPick }: {
  latitude: string
  longitude: string
  onPick: (lat: string, lng: string) => void
}) {
  const [failed, setFailed] = useState(false)
  const lat = Number(latitude)
  const lng = Number(longitude)
  const valid = lat >= 42.9 && lat <= 47.5 && lng >= -71.2 && lng <= -66.8
  if (failed)
    return <p role="status">Map unavailable. Enter the coordinates below.</p>

  return (
    <div className="h-80 overflow-hidden rounded-xl bg-stone-100">
      <Map
        mapboxAccessToken={clientEnv.VITE_MAPBOX_API_KEY}
        mapStyle="mapbox://styles/mapbox/streets-v11"
        initialViewState={valid ? { latitude: lat, longitude: lng, zoom: 16 } : { latitude: 45.2, longitude: -69, zoom: 5.4 }}
        onClick={event => onPick(event.lngLat.lat.toFixed(6), event.lngLat.lng.toFixed(6))}
        onError={() => setFailed(true)}
        cursor="crosshair"
      >
        <NavigationControl />
        {valid && <Marker latitude={lat} longitude={lng} color="#2e44b8" />}
      </Map>
    </div>
  )
}
