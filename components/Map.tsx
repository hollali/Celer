import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { WebView } from "react-native-webview";

import { buildMapHtml } from "@/lib/map-html";
import { calculateRegion, generateMarkersFromData } from "@/lib/map";
import { useTheme } from "@/lib/ThemeContext";
import { useDriverStore, useLocationStore } from "@/store";
import { MarkerData } from "@/types/type";

const MAP_HTML = buildMapHtml();

// react-native-webview v14 types default the generic to `undefined`, which
// collapses props to `never` under strict TS. Use a permissive alias.
const WebViewCompat = WebView as unknown as React.ComponentType<any>;

interface MapProps {
  /** Override the store location (e.g. a ride's pickup point). */
  userLocation?: { latitude: number; longitude: number } | null;
  /** Override the store destination (e.g. a ride's drop-off point). */
  destination?: { latitude: number; longitude: number } | null;
  /** Additional markers rendered alongside the store drivers. */
  extraMarkers?: MarkerData[];
  /** Driving route to draw on the map. */
  route?: { latitude: number; longitude: number }[];
  /** Zoom the map to the route the first time it is drawn. */
  fitRoute?: boolean;
}

const Map = ({ userLocation, destination, extraMarkers, route, fitRoute }: MapProps = {}) => {
  const { isDark } = useTheme();
  const store = useLocationStore();
  const userLatitude = userLocation?.latitude ?? store.userLatitude;
  const userLongitude = userLocation?.longitude ?? store.userLongitude;
  const destinationLatitude = destination?.latitude ?? store.destinationLatitude;
  const destinationLongitude = destination?.longitude ?? store.destinationLongitude;

  const { drivers, selectedDriver } = useDriverStore();

  const driverList = useMemo(() => {
    if (!extraMarkers?.length) return drivers;
    const extraIds = new Set(extraMarkers.map((m) => m.id));
    return [...drivers.filter((d) => !extraIds.has(d.id)), ...extraMarkers];
  }, [drivers, extraMarkers]);

  const markers = useMemo<MarkerData[]>(() => {
    if (!driverList.length || !userLatitude || !userLongitude) return [];
    return generateMarkersFromData({
      data: driverList,
      userLatitude,
      userLongitude,
    });
  }, [driverList, userLatitude, userLongitude]);

  const [mapError, setMapError] = useState(false);
  const webViewRef = useRef<any>(null);

  const region = calculateRegion({
    userLatitude,
    userLongitude,
    destinationLatitude,
    destinationLongitude,
  });

  const buildMessage = useCallback(
    (type: "init" | "update") =>
      JSON.stringify({
        type,
        center: region
          ? { lat: region.latitude, lng: region.longitude, zoom: region.zoomLevel }
          : null,
        markers: markers.map((m) => ({
          id: m.id,
          lat: m.latitude,
          lng: m.longitude,
          title: m.title,
          selected: selectedDriver === m.id,
          profile_image_url: m.profile_image_url || "",
        })),
        userLat: userLatitude,
        userLng: userLongitude,
        destination:
          destinationLatitude && destinationLongitude
            ? { lat: destinationLatitude, lng: destinationLongitude }
            : null,
        route: route?.length
          ? route.map((point) => ({ lat: point.latitude, lng: point.longitude }))
          : null,
        fitRoute: Boolean(fitRoute),
        dark: isDark,
      }),
    [
      region,
      markers,
      selectedDriver,
      userLatitude,
      userLongitude,
      destinationLatitude,
      destinationLongitude,
      route,
      fitRoute,
      isDark,
    ],
  );

  useEffect(() => {
    if (!webViewRef.current) return;
    webViewRef.current.postMessage(buildMessage("update"));
  }, [buildMessage]);

  const handleWebViewMessage = useCallback(
    (event: any) => {
      try {
        const data = JSON.parse(event.nativeEvent.data);
        if (data?.type === "map-ready") {
          webViewRef.current?.postMessage(buildMessage("init"));
        }
      } catch {
        // Ignore non-JSON messages from the map.
      }
    },
    [buildMessage],
  );

  if (mapError) {
    return (
      <View style={{ flex: 1 }}>
        <View className="flex-1 items-center justify-center bg-general-500 dark:bg-dark-card">
          <Text className="font-JakartaMedium text-secondary-700 dark:text-dark-text-secondary">
            Map unavailable
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <WebViewCompat
        ref={webViewRef}
        source={{ html: MAP_HTML, baseUrl: "https://tiles.openfreemap.org" }}
        style={{ flex: 1 }}
        originWhitelist={["*"]}
        javaScriptEnabled
        domStorageEnabled
        accessibilityLabel="Map showing your location, route and nearby drivers"
        onMessage={handleWebViewMessage}
        onError={(e: any) => {
          console.log("WebView error:", e);
          setMapError(true);
        }}
      />
    </View>
  );
};

export default Map;
