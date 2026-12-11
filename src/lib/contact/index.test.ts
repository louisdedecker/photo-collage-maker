import { describe, expect, it } from "vitest";
import { contactPieces, joinContact } from ".";

const ADDRESS = "photo-collage@supertoaster.be";

describe("contactPieces (M98)", () => {
  it("is null for an empty or missing address: the contact lines are left out", () => {
    expect(contactPieces(undefined)).toBeNull();
    expect(contactPieces("")).toBeNull();
    expect(contactPieces("   ")).toBeNull();
  });

  it("is null for a value that isn't one address", () => {
    expect(contactPieces("photo-collage")).toBeNull();
    expect(contactPieces("@supertoaster.be")).toBeNull();
    expect(contactPieces("photo@")).toBeNull();
    expect(contactPieces("a@b@c")).toBeNull();
  });

  it("never holds the address, its local part or its domain as written", () => {
    const pieces = contactPieces(` ${ADDRESS} `)!;
    const sent = JSON.stringify(pieces);
    expect(sent).not.toContain(ADDRESS);
    expect(sent).not.toContain("@");
    expect(sent).not.toContain("photo-collage");
    expect(sent).not.toContain("supertoaster.be");
  });

  it("puts the address back together", () => {
    expect(joinContact(contactPieces(ADDRESS)!)).toBe(ADDRESS);
    expect(joinContact(contactPieces("a.b+c@mail.example.org")!)).toBe("a.b+c@mail.example.org");
  });
});
