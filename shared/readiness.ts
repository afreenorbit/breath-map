/**
 * Presage's readiness codes (ValidationCode in @smartspectra/node-sdk), turned into what a
 * singer should do about each one. Presage watches the face to find the chest and belly
 * below it, so most fixes are about framing: step back until the shoulders and chest show.
 */
export const READINESS_ADVICE: Record<number, string> = {
  0: 'Good framing. Keep singing.',
  1: 'Presage can\'t find your face. Face the camera.',
  2: 'More than one face in view. Sing alone in the frame.',
  3: 'Move to the middle of the picture.',
  4: 'Step back so your head, shoulders and chest fit in the picture.',
  5: 'Too dark. Face a window or turn a light on in front of you.',
  6: 'Too bright behind or on you. Turn away from the window or lower the light.',
  7: 'Your chest isn\'t in view. Step back or tilt the camera down until your shoulders and chest show.',
  10: 'The camera is adjusting. Hold still for a second.',
  11: 'The video is too slow. Close other tabs or apps using the camera.',
  12: 'Too much movement. Stand still and let only your breath move.',
  13: 'Too close. Step back until your shoulders and chest show.',
  14: 'Too far. Come a little closer.',
  15: 'You\'re too high in the picture. Tilt the camera up or lower your seat.',
  16: 'You\'re too low in the picture. Tilt the camera down or sit up.',
  17: 'Face the camera straight on.',
};

export const adviceFor = (code: number, hint?: string) => READINESS_ADVICE[code] ?? hint ?? 'Presage is having trouble seeing you.';
