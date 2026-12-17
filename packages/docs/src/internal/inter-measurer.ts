/**
 * Inter's advance widths, so Pele sizes a diagram's boxes for the font the page draws them in.
 * Outside a browser Pele assumes Helvetica, which is up to 9% narrower: long labels then
 * run out of their boxes.
 */
import type { TextMeasurer } from 'pele';

/** Thousandths of an em for U+0020 to U+007E, from @fontsource/inter. */
// prettier-ignore
const REGULAR = [
  281, 288, 466, 633, 642, 982, 644, 300, 365, 365, 501, 662, 288, 460, 288, 360, 631, 407, 610,
  618, 646, 593, 620, 566, 619, 620, 288, 302, 662, 662, 662, 511, 966, 690, 654, 730, 722, 601,
  590, 746, 743, 269, 571, 672, 565, 903, 753, 765, 639, 765, 644, 642, 646, 744, 690, 985, 682,
  679, 629, 365, 360, 365, 471, 456, 323, 562, 612, 571, 612, 583, 370, 613, 591, 242, 242, 549,
  242, 876, 591, 600, 612, 612, 376, 528, 327, 591, 562, 818, 546, 562, 552, 426, 333, 426, 662,
];
// prettier-ignore
const BOLD = [
  237, 338, 552, 649, 655, 1016, 672, 339, 377, 377, 559, 679, 334, 468, 334, 388, 674, 431,
  630, 646, 676, 622, 649, 582, 651, 649, 334, 343, 679, 679, 679, 560, 1016, 747, 662, 740,
  722, 607, 587, 750, 747, 281, 584, 719, 565, 932, 762, 771, 648, 777, 657, 655, 667, 732, 747,
  1038, 738, 731, 664, 377, 388, 377, 487, 476, 365, 581, 630, 588, 630, 596, 398, 632, 623,
  271, 271, 580, 271, 913, 623, 613, 630, 630, 407, 560, 366, 623, 600, 850, 580, 602, 573, 469,
  372, 469, 679,
];

const BOLD_FLAG = 1;
const MONO_FLAG = 4;
const SUB_OR_SUP_FLAGS = 8 | 16;
const SUB_OR_SUP_SCALE = 1 / 1.2;

const MONO_WIDTH = 600;
const FALLBACK_WIDTH = 620;
const FULL_WIDTH = 1000;

const COMBINING = /\p{M}|\p{Cf}/u;
const WIDE =
  /\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Hangul}|\p{Extended_Pictographic}|[\u3000-\u303F\uFF00-\uFF60]/u;

export const interMeasurer: TextMeasurer = {
  width(text, size, style) {
    const widths = style & BOLD_FLAG ? BOLD : REGULAR;
    const mono = (style & MONO_FLAG) !== 0;
    const scale = style & SUB_OR_SUP_FLAGS ? SUB_OR_SUP_SCALE : 1;

    let total = 0;
    // NFD splits an accented letter into its base letter, which is in the table, and a mark.
    for (const char of text.normalize('NFD')) {
      const code = char.codePointAt(0)!;
      if (code < 0x20 || COMBINING.test(char)) continue;
      if (code > 0x7e && WIDE.test(char)) total += mono ? MONO_WIDTH * 2 : FULL_WIDTH;
      else if (mono) total += MONO_WIDTH;
      else total += widths[code - 0x20] ?? FALLBACK_WIDTH;
    }
    return (total * size * scale) / 1000;
  },
};
