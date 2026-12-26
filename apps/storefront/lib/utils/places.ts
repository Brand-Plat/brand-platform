export const SUB_CITIES = [
  { name: 'Addis Ketema', lat: 9.0365, lng: 38.7245 },
  { name: 'Akaky Kaliti', lat: 8.8866, lng: 38.7886 },
  { name: 'Arada', lat: 9.0372, lng: 38.7528 },
  { name: 'Bole', lat: 8.9925, lng: 38.7965 },
  { name: 'Gullele', lat: 9.0702, lng: 38.7336 },
  { name: 'Kirkos', lat: 9.0036, lng: 38.7613 },
  { name: 'Kolfe Keranio', lat: 9.0136, lng: 38.6838 },
  { name: 'Lemi Kura', lat: 9.0415, lng: 38.8606 },
  { name: 'Lideta', lat: 9.0111, lng: 38.7336 },
  { name: 'Nifas Silk-Lafto', lat: 8.9595, lng: 38.7336 },
  { name: 'Yeka', lat: 9.0378, lng: 38.8021 },
];

export type Pin = { lat: number; lng: number };
export const middleOf = (subCity: string): Pin => {
  const { lat, lng } = SUB_CITIES.find((s) => s.name === subCity) ?? SUB_CITIES[3]!;
  return { lat, lng };
};
