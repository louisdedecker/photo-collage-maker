import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { contactPieces } from "@/lib/contact";
import { ContactLink } from "./contact-link";

const ADDRESS = "photo-collage@supertoaster.be";

describe("ContactLink (M98)", () => {
  it("leaves the address out of the server-rendered HTML", () => {
    const pieces = contactPieces(ADDRESS)!;
    const html = renderToString(
      <p>
        Contact: <ContactLink pieces={pieces} />
      </p>,
    );
    expect(html).not.toContain(ADDRESS);
    expect(html).not.toContain("mailto:");
    // The props travel in the page's RSC payload: they don't hold it either.
    expect(JSON.stringify({ pieces })).not.toContain(ADDRESS);
  });
});
