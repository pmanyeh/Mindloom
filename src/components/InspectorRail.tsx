import { t } from "../i18n";
import { EditorIcon } from "./EditorIcons";

// The collapsed Topic-info inspector: a thin strip on the right edge that opens the panel.
// Mirrors the left IconRail's button styling (.mm-rail-btn) for a symmetric left-rail / right-rail
// feel. Shown whenever the inspector is closed; styled via .mm-inspector-rail.
export function InspectorRail({ onExpand }: { onExpand: () => void }) {
  const label = t("app.topicInfoInspector");
  return (
    <aside className="mm-inspector-rail" aria-label={label}>
      <button
        type="button"
        className="mm-rail-btn"
        title={label}
        aria-label={label}
        onClick={onExpand}
      >
        <EditorIcon name="note" size={19} />
      </button>
    </aside>
  );
}
