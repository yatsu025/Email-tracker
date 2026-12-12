import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";

export default function useTrackingStatus() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  const recheck = useCallback(async () => {
    setLoading(true);
    try {
      setStatus(await api.trackingStatus());
    } catch {
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    recheck();
  }, [recheck]);

  return { status, loading, recheck };
}
