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
  7: [56, 'M0 0H56V24L36 100H12L31 22H0Z'],
};

// Lines letters up and returns { width, parts: [{ d, x, scale }] }.
function letter(text) {
  let x = 0;
  const parts = [...text].map((ch) => {
    const [w, d] = GLYPHS[ch];
    const scale = ch === '7' ? 0.6 : 1;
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
