// Our own poster lettering, drawn as shapes: no font file to load and it looks the same
// on every phone. Each letter is 100 units tall.

const GLYPHS = {
  A: [62, 'M0 100V14L14 0H48L62 14V100H40V68H22V100ZM22 22V47H40V22Z'],
  B: [62, 'M0 0H48L60 12V39L51 49L62 60V88L50 100H0ZM22 20V40H38V20ZM22 59V80H40V59Z'],
  C: [62, 'M14 0H48L62 14V36H40V22H22V78H40V64H62V86L48 100H14L0 86V14Z'],
  D: [62, 'M0 0H46L62 16V84L46 100H0ZM22 22V78H40V22Z'],
  E: [56, 'M0 0H56V22H22V39H50V61H22V78H56V100H0Z'],
  F: [56, 'M0 0H56V22H22V41H50V63H22V100H0Z'],
  G: [62, 'M14 0H48L62 14V34H40V22H22V78H40V66H32V46H62V86L48 100H14L0 86V14Z'],
  I: [22, 'M0 0H22V100H0Z'],
  R: [62, 'M0 0H48L62 14V44L52 56L62 68V100H40V72L33 65H22V100H0ZM22 20V45H40V20Z'],
  T: [62, 'M0 0H62V22H42V100H20V22H0Z'],
  U: [62, 'M0 0H22V78H40V0H62V86L48 100H14L0 86Z'],
  m: [82, 'M0 38H70L82 50V100H62V57H51V100H31V57H20V100H0Z'],
  // For the names of fretboard chords (Bbmaj7, F#m, Esus4, D/F#, ...).
  a: [56, 'M0 38H56V100H0V64H36V54H0ZM20 78V86H36V78Z'],
  d: [56, 'M36 0H56V100H0V38H36ZM20 54V84H36V54Z'],
  i: [20, 'M0 16H20V30H0ZM0 38H20V100H0Z'],
  j: [28, 'M8 16H28V30H8ZM8 38H28V100H0V86H8Z'],
  s: [56, 'M0 38H56V54H20V61H56V100H0V84H36V77H0Z'],
  u: [56, 'M0 38H20V82H36V38H56V100H0Z'],
  b: [56, 'M0 0H20V38H56V100H0ZM20 54V84H36V54Z'],
  '#': [56, 'M10 0H24V22H32V0H46V22H56V36H46V64H56V78H46V100H32V78H24V100H10V78H0V64H10V36H0V22H10ZM24 36V64H32V36Z'],
  '/': [40, 'M26 0H40L14 100H0Z'],
  '?': [56, 'M0 0H56V50H38V66H18V36H36V20H0ZM18 78H38V100H18Z'],
  2: [56, 'M0 0H56V58H22V78H56V100H0V42H34V22H0Z'],
  4: [56, 'M0 0H22V40H34V0H56V100H34V62H0Z'],
  5: [56, 'M0 0H56V22H22V42H56V100H0V78H34V58H0Z'],
  6: [56, 'M0 0H56V22H22V42H56V100H0ZM22 62V78H34V62Z'],
  7: [56, 'M0 0H56V24L36 100H12L31 22H0Z'],
  9: [56, 'M0 0H56V100H0V78H34V58H0ZM22 20V40H34V20Z'],
};

// Lines letters up and returns { width, parts: [{ d, x, scale }] }. Numbers and sharps sit
// small and high, as in printed chord names; a flat after a note does too.
function letter(text) {
  let x = 0;
  const parts = [...text].map((ch, i) => {
    const [w, d] = GLYPHS[ch];
    const scale = /[0-9#]/.test(ch) || (ch === 'b' && i > 0 && /[A-G]/.test(text[i - 1])) ? 0.6 : 1;
    const part = { d, x, scale };
    x += w * scale + 9;
    return part;
  });
  return { width: x - 9, parts };
}

function letterSvg(text) {
  const { width, parts } = letter(text);
  const paths = parts.map((p) => `<path transform="translate(${p.x} 0) scale(${p.scale})" d="${p.d}"/>`).join('');
  return `<svg viewBox="0 0 ${width} 100" aria-hidden="true" fill-rule="evenodd">${paths}</svg>`;
}
