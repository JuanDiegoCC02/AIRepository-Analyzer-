import { useCallback, useEffect, useState } from "react";

const KEY = "ara.theme";
const VALID = ["light", "dark"];

function readStored() {
  try {
    const value = localStorage.getItem(KEY);

    return VALID.includes(value) ? value : null;
  } catch {
    return null;
  }
}

// "light" | "dark" | null (follow the system). Stored only as a convenience. 
export function useTheme() {
  const [theme, setTheme] = useState(readStored);

  useEffect(() => {
    const root = document.documentElement;

    if (theme) root.setAttribute("data-theme", theme);
    else root.removeAttribute("data-theme");
  }, [theme]);

  const toggle = useCallback(() => {
    const systemDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const current = theme ?? (systemDark ? "dark" : "light");
    const next = current === "dark" ? "light" : "dark";

    setTheme(next);

    try {
      localStorage.setItem(KEY, next);
    } catch {
      // The choice still works for this visit.
    }
  }, [theme]);

  return { theme, toggle };
}
