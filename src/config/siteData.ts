interface SiteBuilding {
  levels: number;
  roof: boolean;
  pts: [number, number][];
}

function block(x: number, z: number, width: number, depth: number, levels: number, roof = true): SiteBuilding {
  return { levels, roof, pts: [[x, z], [x + width, z], [x + width, z + depth], [x, z + depth]] };
}

/** Schematische Nachbarhäuser mit frei gewählten Grundrissen für die 3D-Umgebung. */
export const SITE_BUILDINGS: SiteBuilding[] = [
  block(-48, -14, 20, 14, 3),
  block(-27, -12, 14, 12, 4),
  block(-12, -14, 11, 14, 3),
  block(26, -13, 15, 13, 4),
  block(42, -16, 20, 16, 3),
  block(-45, 28, 17, 15, 3),
  block(-26, 28, 23, 12, 4, false),
  block(-1, 28, 18, 12, 4),
  block(20, 28, 24, 16, 3),
  block(46, 28, 18, 12, 4),
];
