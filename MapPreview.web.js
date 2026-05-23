import React from 'react';
import { View, Text } from 'react-native';

export default function MapPreview({ style }) {
  return (
    <View style={[style, { justifyContent: 'center', alignItems: 'center', backgroundColor: '#111827', borderRadius: 4, borderWidth: 1, borderColor: '#00E5FF' }]}>
      <Text style={{ color: '#00E5FF', fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1 }}>
        Mapa não suportado na Web
      </Text>
    </View>
  );
}