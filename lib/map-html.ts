// OpenFreeMap (free, keyless, production-friendly) + MapLibre GL JS.
export const LIGHT_STYLE = "https://tiles.openfreemap.org/styles/positron";
export const DARK_STYLE = "https://tiles.openfreemap.org/styles/dark";
export const MAPLIBRE_JS = "https://cdn.jsdelivr.net/npm/maplibre-gl@5/dist/maplibre-gl.js";
export const MAPLIBRE_CSS = "https://cdn.jsdelivr.net/npm/maplibre-gl@5/dist/maplibre-gl.css";

/** Builds the self-contained HTML document rendered inside the WebView. */
export function buildMapHtml(): string {
  const parts: string[] = [];
  parts.push("<!DOCTYPE html><html><head>");
  parts.push('<meta charset="utf-8">');
  parts.push(
    '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">',
  );
  parts.push(`<link href="${MAPLIBRE_CSS}" rel="stylesheet">`);
  parts.push("<style>");
  parts.push("* { margin: 0; padding: 0; box-sizing: border-box; }");
  parts.push("html, body, #map { width: 100%; height: 100%; overflow: hidden; }");
  parts.push(
    ".maplibregl-ctrl-attrib { font-size: 9px; padding: 0 4px; } .maplibregl-ctrl-attrib-inner { font-size: 9px; }",
  );
  parts.push("</style>");
  parts.push("</head><body>");
  parts.push('<div id="map"></div>');
  parts.push(`<script src="${MAPLIBRE_JS}"></script>`);
  parts.push("<script>");
  parts.push(`var LIGHT_STYLE = ${JSON.stringify(LIGHT_STYLE)};`);
  parts.push(`var DARK_STYLE = ${JSON.stringify(DARK_STYLE)};`);
  parts.push("var currentDark = false;");
  parts.push("var driverMarkers = {}, userMarker = null, destMarker = null;");
  parts.push("var lastRoute = null, routeFitted = false, lastFitRoute = false;");
  parts.push(
    "var map = new maplibregl.Map({ container: 'map', style: LIGHT_STYLE, center: [-0.187, 5.6037], zoom: 12, minZoom: 6, maxZoom: 18, maxBounds: [[-3.3, 4.5], [1.2, 11.2]], attributionControl: true });",
  );

  // ── Marker elements ──────────────────────────────────────────────────────
  parts.push("function createDriverElement(color, imageUrl) {");
  parts.push("  var el = document.createElement('div');");
  parts.push(
    "  el.style.cssText = 'width:38px;height:38px;border-radius:50%;border:3px solid ' + color + ';box-shadow:0 2px 8px rgba(0,0,0,0.35);overflow:hidden;background:#fff;display:flex;align-items:center;justify-content:center;';",
  );
  parts.push("  if (imageUrl) {");
  parts.push("    var img = document.createElement('img');");
  parts.push("    img.src = imageUrl;");
  parts.push("    img.style.cssText = 'width:100%;height:100%;object-fit:cover;';");
  parts.push("    el.appendChild(img);");
  parts.push("  } else {");
  parts.push(
    "    el.innerHTML = '<div style=\"width:14px;height:14px;border-radius:50%;background:' + color + ';\"></div>';",
  );
  parts.push("  }");
  parts.push("  return el;");
  parts.push("}");
  parts.push("function createUserElement() {");
  parts.push("  var el = document.createElement('div');");
  parts.push(
    "  el.style.cssText = 'width:20px;height:20px;border-radius:50%;background:#4285F4;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);';",
  );
  parts.push("  return el;");
  parts.push("}");
  parts.push("function createDestElement() {");
  parts.push("  var el = document.createElement('div');");
  parts.push(
    "  el.style.cssText = 'width:30px;height:30px;border-radius:50% 50% 50% 0;background:#E74C3C;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);';",
  );
  parts.push("  return el;");
  parts.push("}");

  // ── Route line ───────────────────────────────────────────────────────────
  parts.push("function emptyLine() {");
  parts.push(
    "  return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } };",
  );
  parts.push("}");
  parts.push("function ensureRouteLayer() {");
  parts.push("  if (!map.isStyleLoaded()) return;");
  parts.push("  if (!map.getSource('route')) {");
  parts.push("    map.addSource('route', { type: 'geojson', data: emptyLine() });");
  parts.push(
    "    map.addLayer({ id: 'route-line', type: 'line', source: 'route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': currentDark ? '#57A8FF' : '#0286FF', 'line-width': 5, 'line-opacity': 0.85 } });",
  );
  parts.push("  }");
  parts.push("}");
  parts.push("function renderRoute() {");
  parts.push("  if (!lastRoute || lastRoute.length < 2) return;");
  parts.push("  ensureRouteLayer();");
  parts.push("  var source = map.getSource('route');");
  parts.push("  if (!source) return;");
  parts.push(
    "  source.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: lastRoute.map(function(p) { return [p.lng, p.lat]; }) } });",
  );
  parts.push("  if (lastFitRoute && !routeFitted) {");
  parts.push("    routeFitted = true;");
  parts.push("    var bounds = new maplibregl.LngLatBounds();");
  parts.push("    lastRoute.forEach(function(p) { bounds.extend([p.lng, p.lat]); });");
  parts.push("    map.fitBounds(bounds, { padding: 30, duration: 400 });");
  parts.push("  }");
  parts.push("}");

  // ── Theme ────────────────────────────────────────────────────────────────
  parts.push("function applyDark(dark) {");
  parts.push("  if (typeof dark !== 'boolean' || dark === currentDark) return;");
  parts.push("  currentDark = dark;");
  parts.push("  map.setStyle(dark ? DARK_STYLE : LIGHT_STYLE);");
  parts.push("}");

  // ── Incoming messages from React Native ─────────────────────────────────
  parts.push("function handleMessage(data) {");
  parts.push("  if (data.center) {");
  parts.push("    var camera = { center: [data.center.lng, data.center.lat], zoom: data.center.zoom };");
  parts.push(
    "    if (data.type === 'init') map.jumpTo(camera); else map.easeTo({ center: camera.center, zoom: camera.zoom, duration: 500 });",
  );
  parts.push("  }");
  parts.push("  applyDark(data.dark);");
  parts.push("  if (data.userLat && data.userLng) {");
  parts.push("    if (!userMarker) {");
  parts.push(
    "      userMarker = new maplibregl.Marker({ element: createUserElement(), anchor: 'center' }).setLngLat([data.userLng, data.userLat]).addTo(map);",
  );
  parts.push("    } else {");
  parts.push("      userMarker.setLngLat([data.userLng, data.userLat]);");
  parts.push("    }");
  parts.push("  }");
  parts.push("  if (data.markers) {");
  parts.push("    var seen = {};");
  parts.push("    data.markers.forEach(function(m) {");
  parts.push("      seen[m.id] = true;");
  parts.push("      var color = m.selected ? '#0286FF' : '#7A8494';");
  parts.push("      if (driverMarkers[m.id]) driverMarkers[m.id].remove();");
  parts.push(
    "      driverMarkers[m.id] = new maplibregl.Marker({ element: createDriverElement(color, m.profile_image_url), anchor: 'center' }).setLngLat([m.lng, m.lat]).addTo(map);",
  );
  parts.push("    });");
  parts.push("    Object.keys(driverMarkers).forEach(function(id) {");
  parts.push("      if (!seen[id]) { driverMarkers[id].remove(); delete driverMarkers[id]; }");
  parts.push("    });");
  parts.push("  }");
  parts.push("  if (data.destination) {");
  parts.push("    if (!destMarker) {");
  parts.push(
    "      destMarker = new maplibregl.Marker({ element: createDestElement(), anchor: 'bottom' }).setLngLat([data.destination.lng, data.destination.lat]).addTo(map);",
  );
  parts.push("    } else {");
  parts.push("      destMarker.setLngLat([data.destination.lng, data.destination.lat]);");
  parts.push("    }");
  parts.push("  } else if (destMarker) {");
  parts.push("    destMarker.remove();");
  parts.push("    destMarker = null;");
  parts.push("  }");
  parts.push("  if (data.route) {");
  parts.push("    lastRoute = data.route;");
  parts.push("    lastFitRoute = !!data.fitRoute;");
  parts.push("    renderRoute();");
  parts.push("  } else if (lastRoute && map.getSource('route')) {");
  parts.push("    lastRoute = null;");
  parts.push("    map.getSource('route').setData(emptyLine());");
  parts.push("  }");
  parts.push("}");

  parts.push("var ready = false, pendingMessage = null;");
  parts.push("function onMessage(event) {");
  parts.push(
    "  try { var data = JSON.parse(event.data); if (ready) handleMessage(data); else pendingMessage = data; } catch (e) {}",
  );
  parts.push("}");
  parts.push('document.addEventListener("message", onMessage);');
  parts.push('window.addEventListener("message", onMessage);');

  parts.push("map.on('style.load', function() { if (lastRoute) renderRoute(); });");
  parts.push("map.on('load', function() {");
  parts.push("  map.resize();");
  parts.push("  ready = true;");
  parts.push("  if (pendingMessage) { handleMessage(pendingMessage); pendingMessage = null; }");
  parts.push(
    "  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'map-ready' }));",
  );
  parts.push("});");
  parts.push("window.addEventListener('resize', function() { map.resize(); });");

  parts.push("<\/script></body></html>");
  return parts.join("\n");
}
