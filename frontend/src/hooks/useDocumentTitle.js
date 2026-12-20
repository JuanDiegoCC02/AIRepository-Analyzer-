import { useEffect } from "react";

const BASE = "AI Repository Analyzer";

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${BASE}` : BASE;
  }, [title]);
}
