export interface NeighborhoodMeta {
  name: string;
  center: [number, number];
  zoom: number;
  ring: Array<[number, number]>;
}

export const KORDAN_NEIGHBORHOODS: ReadonlyArray<NeighborhoodMeta> = [
  {
    name: 'کردان',
    center: [50.8215, 35.94],
    zoom: 12.9,
    ring: [
      [50.84049, 35.92321],
      [50.8346, 35.91903],
      [50.82682, 35.91843],
      [50.80909, 35.92179],
      [50.7991, 35.92852],
      [50.79603, 35.93214],
      [50.79508, 35.93647],
      [50.79612, 35.95348],
      [50.79988, 35.95869],
      [50.80908, 35.96142],
      [50.83349, 35.95676],
      [50.8487, 35.94818],
      [50.85177, 35.94228],
      [50.85112, 35.93801],
      [50.84049, 35.92321],
    ],
  },
  {
    name: 'سهیلیه',
    center: [50.8187, 35.8723],
    zoom: 13.0,
    ring: [
      [50.81256, 35.85355],
      [50.80571, 35.85403],
      [50.79773, 35.85852],
      [50.79213, 35.8709],
      [50.79215, 35.87711],
      [50.79918, 35.88739],
      [50.80314, 35.88991],
      [50.82934, 35.89142],
      [50.83665, 35.88643],
      [50.84672, 35.87057],
      [50.84686, 35.86483],
      [50.84323, 35.85991],
      [50.83922, 35.85785],
      [50.81256, 35.85355],
    ],
  },
  {
    name: 'تهراندشت',
    center: [50.7293, 35.8945],
    zoom: 12.9,
    ring: [
      [50.75787, 35.89122],
      [50.73495, 35.87594],
      [50.72773, 35.87585],
      [50.70956, 35.88019],
      [50.7042, 35.88437],
      [50.70307, 35.89229],
      [50.70763, 35.90524],
      [50.71196, 35.91051],
      [50.71925, 35.91275],
      [50.74008, 35.91028],
      [50.75662, 35.90262],
      [50.75935, 35.89707],
      [50.75787, 35.89122],
    ],
  },
  {
    name: 'چهارباغ',
    center: [50.8504, 35.8521],
    zoom: 13.0,
    ring: [
      [50.86497, 35.83769],
      [50.84797, 35.83224],
      [50.84292, 35.83304],
      [50.83867, 35.83539],
      [50.83591, 35.83892],
      [50.82705, 35.85998],
      [50.82921, 35.86556],
      [50.83473, 35.86931],
      [50.84187, 35.87002],
      [50.85928, 35.8675],
      [50.86481, 35.86435],
      [50.87381, 35.85514],
      [50.87524, 35.85102],
      [50.87335, 35.84485],
      [50.86497, 35.83769],
    ],
  },
  {
    name: 'رامجین',
    center: [50.7673, 35.8364],
    zoom: 13.0,
    ring: [
      [50.77462, 35.82054],
      [50.7679, 35.81885],
      [50.76324, 35.81949],
      [50.75053, 35.82644],
      [50.74523, 35.84232],
      [50.7474, 35.84835],
      [50.75111, 35.85131],
      [50.75858, 35.85292],
      [50.77738, 35.84917],
      [50.78185, 35.84741],
      [50.78956, 35.84038],
      [50.79134, 35.8347],
      [50.78906, 35.82915],
      [50.77462, 35.82054],
    ],
  },
];

/**
 * Clean architectural territory polygons for TorobVilla:
 * No dark outer dim mask — the whole Alborz valley stays bright and readable,
 * with a refined pine-tint & hairline contour highlighting only the selected or hovered region.
 */
export function buildTerritoryGeoJson(
  activeSubregion?: string,
  hoveredSubregion?: string | null,
): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: KORDAN_NEIGHBORHOODS.map((n) => ({
      type: 'Feature' as const,
      id: `zone:${n.name}`,
      geometry: {
        type: 'Polygon' as const,
        coordinates: [n.ring],
      },
      properties: {
        name: n.name,
        isActive: n.name === activeSubregion,
        isHovered: n.name === hoveredSubregion && n.name !== activeSubregion,
      },
    })),
  };
}
