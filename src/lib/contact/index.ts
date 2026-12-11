/**
 * The contact address (spec M98), never written as such in a page's HTML: the server sends it in
 * pieces (local part and domain, each reversed), and the browser puts it together
 * (`ContactLink`), so spam bots that don't run scripts never see it. Pure, safe in the browser.
 */

/** The address in pieces, as the server sends it to the browser. */
export type ContactPieces = { u: string; d: string };

const reverse = (text: string) => [...text].reverse().join("");

/** The address in pieces, or null when it's empty or not one address (the contact lines are then left out). */
export function contactPieces(address: string | undefined): ContactPieces | null {
  const parts = (address ?? "").trim().split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return { u: reverse(parts[0]), d: reverse(parts[1]) };
}

/** The address put back together, in the browser. */
export function joinContact(pieces: ContactPieces): string {
  return `${reverse(pieces.u)}@${reverse(pieces.d)}`;
}
