import { buildMapHtml, DARK_STYLE, LIGHT_STYLE } from "@/lib/map-html";

describe("buildMapHtml", () => {
  const html = buildMapHtml();

  it("loads MapLibre and uses OpenFreeMap styles", () => {
    expect(html).toContain("maplibre-gl");
    expect(html).toContain(LIGHT_STYLE);
    expect(html).toContain(DARK_STYLE);
    expect(LIGHT_STYLE).toContain("openfreemap.org");
    expect(DARK_STYLE).toContain("/dark");
  });

  it("does not reference Leaflet or CARTO", () => {
    expect(html).not.toContain("leaflet");
    expect(html).not.toContain("cartocdn");
  });

  it("supports markers, routes and theme switching", () => {
    expect(html).toContain("driverMarkers");
    expect(html).toContain("route-line");
    expect(html).toContain("setStyle(dark ? DARK_STYLE : LIGHT_STYLE)");
    expect(html).toContain("map-ready");
  });

  it("contains a syntactically valid inline script", () => {
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) {
      // Parses without executing (browser globals are not needed to parse).
      expect(() => new Function(script)).not.toThrow();
    }
  });
});
