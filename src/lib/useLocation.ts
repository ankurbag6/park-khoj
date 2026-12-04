"use client";
/**
 * Watches the browser's location and returns a LocationState.
 * The position never leaves the browser.
 *
 * Starts as "asking" (also in the server-rendered HTML), then follows the browser:
 * the fix often improves from fuzzy to good over a few seconds, so it keeps watching
 * until the component unmounts. After a fix is found, later timeouts or "unavailable"
 * blips keep the last good fix; a later "denied" replaces it.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { LocationState } from "./types";

const OPTIONS: PositionOptions = { enableHighAccuracy: true, timeout: 15_000, maximumAge: 10_000 };

const noSubscribe = () => () => {};
const hasGeolocation = () => typeof navigator !== "undefined" && "geolocation" in navigator;

function fromError(error: GeolocationPositionError): LocationState {
  if (error.code === error.PERMISSION_DENIED) return { status: "denied" };
  if (error.code === error.TIMEOUT) return { status: "timeout" };
  return { status: "unavailable" };
}

export function useLocation(): { location: LocationState; retry: () => void } {
  // Assume support on the server so the first render matches; the browser answers after hydration.
  const supported = useSyncExternalStore(noSubscribe, hasGeolocation, () => true);
  const [state, setState] = useState<LocationState>({ status: "asking" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!hasGeolocation()) return;
    const id = navigator.geolocation.watchPosition(
      (pos) =>
        setState({
          status: "found",
          position: [pos.coords.longitude, pos.coords.latitude],
          accuracyM: pos.coords.accuracy,
        }),
      (error) =>
        setState((prev) => {
          const next = fromError(error);
          return prev.status === "found" && next.status !== "denied" ? prev : next;
        }),
      OPTIONS,
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: "asking" });
    setAttempt((n) => n + 1);
  }, []);

  return { location: supported ? state : { status: "unavailable" }, retry };
}
