// Turbo Sprout GP — shared constants: the field, the track width and the championship shape.
// Everything else (tracks, physics, rendering, flow) reads these from here so the numbers
// that define the game live in exactly one place.

/** Canvas field size in pixels; every track is generated to fit inside it. */
export const FIELD_W = 960;
export const FIELD_H = 600;

/** Half the road width in pixels: a car whose centre is farther than this from the
 *  centreline is on the grass, with the grass top speed and drag to match. */
export const TRACK_HALF_WIDTH = 46;

/** Laps per race, and races per championship. */
export const TOTAL_LAPS = 3;
export const RACES = 3;

/** Championship points per finishing position, 1st first. The cup needs 20. */
export const POINTS_TABLE = [10, 6, 4, 3];
export const CUP_TARGET = 20;
