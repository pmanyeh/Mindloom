import type { CSSProperties } from "react";
import type { Toast } from "../hooks/useToast";
import { controlStyle } from "../ui";

// The app's single transient toast surface — a message plus an optional action button (e.g. the PWA
// "Refresh now" prompt). Purely presentational: `useToast` owns the one toast state, its auto-dismiss
// timer, and `showToast`; this component just renders whatever's there. It is mounted in BOTH the
// editor and the Start screen so a toast — notably the self-update prompt — is never silently
// swallowed depending on which view happens to be on screen.
//
// Always rendered as a fixed bottom-centre overlay (above the bottom DocumentTabs + StatusBar) so
// transient hints never shift the canvas layout or cause flashing. Informational hints pass pointer
// events through; actionable toasts opt back into pointer events so their button stays clickable.

const FLOATING: CSSProperties = {
  position: "fixed",
  bottom: 72,
  left: "50%",
  transform: "translateX(-50%)",
  zIndex: 40,
  display: "flex",
  alignItems: "center",
  gap: 12,
  padding: "9px 18px",
  maxWidth: "calc(100% - 24px)",
  borderRadius: 10,
  color: "#f8fafc",
  fontSize: 13,
  fontWeight: 500,
  boxShadow: "0 8px 28px rgba(15, 23, 42, 0.34)",
};

export function ToastBar({
  toast,
  onDismiss,
}: {
  toast: Toast | null;
  onDismiss: () => void;
  variant?: "inline" | "floating";
}) {
  if (!toast) return null;
  const isSuccess = toast.kind === "success";
  const style: CSSProperties = {
    ...FLOATING,
    background: isSuccess ? "#14532d" : "#1e293b",
    border: isSuccess
      ? "1px solid rgba(134, 239, 172, 0.35)"
      : "1px solid rgba(255, 255, 255, 0.16)",
    pointerEvents: toast.action ? "auto" : "none",
  };
  return (
    <output aria-live="polite" style={style}>
      <span>{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action?.run();
            onDismiss();
          }}
          style={{ ...controlStyle, padding: "4px 12px" }}
        >
          {toast.action.label}
        </button>
      )}
    </output>
  );
}
