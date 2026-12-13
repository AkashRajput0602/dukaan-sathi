import raw from './strings.txt?raw';
/** [English, Hindi, Marathi, Kannada] rows. */
export const ROWS = raw.split(/\r?\n/).filter((l) => l && !l.startsWith('# ')).map((l) => l.split(' | ').map((c) => c.trim()));
