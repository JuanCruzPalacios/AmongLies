"use client";

import { useEffect, useState } from "react";

const toSeconds = (ms: number | null) => (ms === null ? null : Math.max(0, Math.ceil(ms / 1000)));

/**
 * Segundos que faltan, a partir de los ms que mandó el servidor en la última
 * actualización. Se reinicia con cada valor nuevo y se congela en pausa.
 */
export function useCountdown(timeLeftMs: number | null, paused = false): number | null {
  const [state, setState] = useState({ base: timeLeftMs, seconds: toSeconds(timeLeftMs) });
  // Llegó un valor nuevo del servidor: se reinicia la cuenta.
  if (state.base !== timeLeftMs) setState({ base: timeLeftMs, seconds: toSeconds(timeLeftMs) });

  useEffect(() => {
    if (timeLeftMs === null || paused) return;
    const endsAt = Date.now() + timeLeftMs;
    const interval = setInterval(
      () => setState((s) => ({ ...s, seconds: toSeconds(endsAt - Date.now()) })),
      250,
    );
    return () => clearInterval(interval);
  }, [timeLeftMs, paused]);

  return state.seconds;
}
