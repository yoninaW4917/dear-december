/**
 * Melodies of traditional, public-domain carols, as [MIDI note, length in
 * eighth notes]. 0 is a rest. Arranged loosely for a slow music box.
 */
export type Note = readonly [number, number];

const C4 = 60, D4 = 62, E4 = 64, F4 = 65, Fs4 = 66, G4 = 67, A4 = 69, B4 = 71;
const C5 = 72, D5 = 74, E5 = 76, F5 = 77;
const B3 = 59;

/** Silent Night — Franz Xaver Gruber, 1818. */
const silentNight: Note[] = [
  [G4, 3], [A4, 1], [G4, 2], [E4, 6],
  [G4, 3], [A4, 1], [G4, 2], [E4, 6],
  [D5, 4], [D5, 2], [B4, 6],
  [C5, 4], [C5, 2], [G4, 6],
  [A4, 4], [A4, 2], [C5, 3], [B4, 1], [A4, 2],
  [G4, 3], [A4, 1], [G4, 2], [E4, 6],
  [A4, 4], [A4, 2], [C5, 3], [B4, 1], [A4, 2],
  [G4, 3], [A4, 1], [G4, 2], [E4, 6],
  [D5, 4], [D5, 2], [F5, 3], [D5, 1], [B4, 2],
  [C5, 6], [E5, 6],
  [C5, 3], [G4, 1], [E4, 2], [G4, 3], [F4, 1], [D4, 2],
  [C4, 12],
];

/** We Wish You a Merry Christmas — traditional English. */
const weWishYou: Note[] = [
  [D4, 2],
  [G4, 2], [G4, 1], [A4, 1], [G4, 1], [Fs4, 1],
  [E4, 2], [C4, 2], [E4, 2],
  [A4, 2], [A4, 1], [B4, 1], [A4, 1], [G4, 1],
  [Fs4, 2], [D4, 2], [D4, 2],
  [B4, 2], [B4, 1], [C5, 1], [B4, 1], [A4, 1],
  [G4, 2], [E4, 2], [D4, 1], [D4, 1],
  [E4, 2], [A4, 2], [Fs4, 2],
  [G4, 6],
];

/** Deck the Halls — traditional Welsh. */
const deckTheHalls: Note[] = [
  [G4, 3], [F4, 1], [E4, 2], [D4, 2],
  [C4, 2], [D4, 2], [E4, 2], [C4, 2],
  [D4, 1], [E4, 1], [F4, 1], [D4, 1], [E4, 3], [D4, 1],
  [C4, 2], [B3, 2], [C4, 4],
  [G4, 3], [F4, 1], [E4, 2], [D4, 2],
  [C4, 2], [D4, 2], [E4, 2], [C4, 2],
  [D4, 1], [E4, 1], [F4, 1], [D4, 1], [E4, 3], [D4, 1],
  [C4, 2], [B3, 2], [C4, 4],
  [D4, 3], [E4, 1], [F4, 2], [D4, 2],
  [E4, 3], [F4, 1], [G4, 2], [D4, 2],
  [E4, 1], [Fs4, 1], [G4, 2], [A4, 1], [B4, 1], [C5, 2],
  [B4, 2], [A4, 2], [G4, 4],
  [G4, 3], [F4, 1], [E4, 2], [D4, 2],
  [C4, 2], [D4, 2], [E4, 2], [C4, 2],
  [A4, 1], [A4, 1], [A4, 1], [A4, 1], [G4, 3], [F4, 1],
  [E4, 2], [D4, 2], [C4, 4],
];

export const CAROLS: { title: string; notes: Note[] }[] = [
  { title: 'Silent Night', notes: silentNight },
  { title: 'We Wish You a Merry Christmas', notes: weWishYou },
  { title: 'Deck the Halls', notes: deckTheHalls },
];
