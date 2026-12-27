import type { CameraBookmark } from '../../types/map';

export const KIELCE_CAMERA_BOOKMARKS: readonly CameraBookmark[] = [
  {
    id: 'vehicle-closeup',
    label: 'Inspect Vehicle (Rynek)',
    description: 'Close-up street view of the 3D GLB sedan in Kielce Rynek',
    target: { latitude: 50.87005, longitude: 20.62775, elevationMeters: 265 },
    rangeMeters: 26,
    headingDegrees: 35,
    pitchDegrees: -24,
  },
  {
    id: 'rynek',
    label: 'Rynek (Center)',
    description: 'Kielce Market Square — primary ENU origin',
    target: { latitude: 50.8703, longitude: 20.6275, elevationMeters: 265 },
    rangeMeters: 180,
    headingDegrees: 25,
    pitchDegrees: -36,
  },
  {
    id: 'wzgorze-zamkowe',
    label: 'Wzgórze Zamkowe',
    description: 'Palace of the Kraków Bishops & Cathedral Hill',
    target: { latitude: 50.8689, longitude: 20.6272, elevationMeters: 278 },
    rangeMeters: 340,
    headingDegrees: 330,
    pitchDegrees: -34,
  },
  {
    id: 'sienkiewicza',
    label: 'ul. Sienkiewicza',
    description: 'Central pedestrian promenade',
    target: { latitude: 50.8706, longitude: 20.6298, elevationMeters: 264 },
    rangeMeters: 380,
    headingDegrees: 290,
    pitchDegrees: -32,
  },
  {
    id: 'park-miejski',
    label: 'Park Miejski',
    description: 'Stanisław Staszic City Park',
    target: { latitude: 50.8684, longitude: 20.6238, elevationMeters: 262 },
    rangeMeters: 400,
    headingDegrees: 60,
    pitchDegrees: -36,
  },
];
