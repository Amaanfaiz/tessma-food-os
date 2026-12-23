/** "WA14" (a district) or "WA14 1" (a sector of it). The space is needed: "M11" would mean two things. */
export const AREA_CODE = /^[A-Z]{1,2}\d[A-Z\d]?(?: \d)?$/;
/** A whole UK postcode, with or without its space. */
export const FULL_POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/;

export const tidyCode = (text: string) => text.trim().toUpperCase().replace(/\s+/g, ' ');

/** "wa141ab" → "WA14 1AB". The last three characters are always the second half. */
export function tidyPostcode(postcode: string): string {
  const all = postcode.toUpperCase().replace(/\s/g, '');
  return `${all.slice(0, -3)} ${all.slice(-3)}`;
}

/** The codes that cover a tidy postcode, most exact first: "WA14 1AB" → ["WA14 1", "WA14"]. */
export function codesFor(postcode: string): [sector: string, district: string] {
  const [district, rest] = postcode.split(' ');
  return [`${district} ${rest[0]}`, district];
}
