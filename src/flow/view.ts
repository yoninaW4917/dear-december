/** Where the viewer currently stands around the tree (radians, 0 = front). Written by the camera or the 2D view. */
export const view = { azimuth: 0 };

/** Ask the 3D camera to move closer (<1) or further (>1). */
export function zoom(factor: number) {
  window.dispatchEvent(new CustomEvent('dd:zoom', { detail: factor }));
}
