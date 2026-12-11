import { useCallback, useEffect, useMemo, useState } from "react";

import { setSessionExpiredHandler } from "../lib/apiClient.js";
import * as endpoints from "../lib/endpoints.js";
import { AuthContext } from "./authContext.js";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | authenticated | anonymous

  // A request found out that the session ended: go back to the login.
  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null);
      setStatus("anonymous");
    });

    return () => setSessionExpiredHandler(null);
  }, []);

  // Bring back the session after a page reload.
  useEffect(() => {
    let cancelled = false;

    endpoints
      .restoreSession()
      .then((restored) => {
        if (cancelled) return;

        setUser(restored);
        setStatus(restored ? "authenticated" : "anonymous");
      })
      .catch(() => {
        if (!cancelled) setStatus("anonymous");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (username, password) => {
    const me = await endpoints.login(username, password);

    setUser(me);
    setStatus("authenticated");
  }, []);

  const register = useCallback(
    async (username, email, password) => {
      await endpoints.register(username, email, password);
      await login(username, password);
    },
    [login],
  );

  const logout = useCallback(async () => {
    await endpoints.logout();
    setUser(null);
    setStatus("anonymous");
  }, []);

  const value = useMemo(
    () => ({ user, status, login, register, logout }),
    [user, status, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
