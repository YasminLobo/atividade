import React from 'react';
import MapView, { Marker } from 'react-native-maps';

export default function MapPreview({ locationCoords, style }) {
  return (
    <MapView
      style={style}
      initialRegion={{
        latitude: locationCoords.latitude,
        longitude: locationCoords.longitude,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005,
      }}
    >
      <Marker coordinate={locationCoords} title="Local Registrado" />
    </MapView>
  );
}