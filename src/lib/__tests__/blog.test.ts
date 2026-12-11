import { describe, expect, it } from "vitest";
import { extractHeadings, renderMarkdown, serializeJsonLd } from "@/lib/blog";

describe("blog rendering", () => {
  it("sanitizes raw HTML and unsafe links while keeping heading and TOC anchors aligned", async () => {
    const markdown = [
      "# Title",
      "",
      "<script>alert('xss')</script>",
      "",
      '[bad link](javascript:alert("xss"))',
      "",
      "## Section",
    ].join("\n");
    const html = await renderMarkdown(markdown);
    const headings = extractHeadings(markdown);

    expect(html).not.toContain("<script");
    expect(html).not.toContain("javascript:alert");
    expect(html).toContain('<h2 id="user-content-section">');
    expect(html).toContain('<a href="#user-content-section">Section</a>');
    expect(headings).toEqual([
      { id: "user-content-section", text: "Section", level: 2 },
    ]);
  });

  it("escapes less-than characters in JSON-LD payloads", () => {
    expect(
      serializeJsonLd({
        headline: "</script><script>alert(1)</script>",
      }),
    ).toBe(
      '{"headline":"\\u003c/script>\\u003cscript>alert(1)\\u003c/script>"}',
    );
  });
});
