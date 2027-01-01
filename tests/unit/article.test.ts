import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { articleBody } from "../../apps/web/src/lib/article";

describe("article body", () => {
  const opts = { excerpt: "Short & sweet.", isDemo: false };
  it("gives each heading its own id", () => {
    const r = articleBody("<h2>Tom &amp; Jerry <em>rules</em></h2><p>a</p><h2>Tom Jerry rules</h2><h2>बुखार</h2><h2>?</h2>", opts);
    expect(r.headings).toEqual([{ id: "tom-jerry-rules", text: "Tom & Jerry rules" }, { id: "tom-jerry-rules-2", text: "Tom Jerry rules" }, { id: "बुखार", text: "बुखार" }, { id: "part", text: "?" }]);
    expect(r.html).toContain('<h2 id="tom-jerry-rules">Tom &amp; Jerry <em>rules</em></h2>');
  });
  it("leaves out the repeated summary, and the demo warning only of demo articles", () => {
    const body = "<p><strong>Demo article:</strong> x</p><p>Short &amp; sweet.</p><p>Text</p>";
    expect(articleBody(body, { ...opts, isDemo: true }).html).toBe("<p>Text</p>");
    expect(articleBody(body, opts).html).toContain("Demo article:");
  });
  it("removes scripts", () => expect(articleBody('<p onclick="x()">Hi</p><script>alert(1)</script>', opts).html).toBe("<p>Hi</p>"));
});
