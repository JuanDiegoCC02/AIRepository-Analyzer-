import { useId, useState } from "react";

/** Label + input + error message, wired for screen readers. */
export default function Field({ label, error, hint, type = "text", children, ...props }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined;

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className={isPassword ? "input-wrap" : undefined}>
        <input
          id={id}
          type={isPassword && visible ? "text" : type}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          {...props}
        />
        {isPassword && (
          <button type="button" className="input-toggle" onClick={() => setVisible((v) => !v)} aria-pressed={visible}>
            {visible ? "Ocultar" : "Mostrar"}
          </button>
        )}
      </div>
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="field-error" role="alert">{error}</p>}
      {children}
    </div>
  );
}
