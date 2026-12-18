export interface FaceArea {
  width: number;
  height: number;
}

/** A second face this close in size means two people are in front of the camera. */
const CROWDED_AREA_RATIO = 0.75;

/**
 * Picks who is marking: the largest face is the closest person, so neighbours
 * and people passing behind are ignored. When two faces are about the same size
 * there is no safe choice and the caller must ask for one person at a time.
 */
export function pickPrimaryFace(
  faces: readonly FaceArea[]
): { index: number; crowded: boolean } | null {
  if (faces.length === 0) return null;
  const ranked = faces
    .map((face, index) => ({ index, area: face.width * face.height }))
    .sort((a, b) => b.area - a.area);
  const [first, second] = ranked;
  return {
    index: first.index,
    crowded: second !== undefined && second.area >= first.area * CROWDED_AREA_RATIO,
  };
}
