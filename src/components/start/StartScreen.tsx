import { useEffect, useMemo, useRef, useState } from "react";
import { t } from "../../i18n/registry";
import { isImportableFileName } from "../../io/importExt";
import type { MindMapDoc } from "../../model/types";
import "./messages";
import { CommandPalette } from "./CommandPalette";
import { MapDialogs, type PendingMapAction } from "./MapDialogs";
import { StartHeader } from "./StartHeader";
import { StartHome } from "./StartHome";
import { StartSidebar } from "./StartSidebar";
import { blankDoc } from "./docBuilders";
import { About } from "./sections/About";
import { AllMaps } from "./sections/AllMaps";
import { Examples } from "./sections/Examples";
import { ImportView } from "./sections/ImportView";
import { Layouts } from "./sections/Layouts";
import { Learn } from "./sections/Learn";
import { Recent } from "./sections/Recent";
import { Templates } from "./sections/Templates";
import { Trash } from "./sections/Trash";
import { startThemeVars } from "./tokens";
import type { StartContext, StartSection } from "./types";
import { useLibrary } from "./useLibrary";
import "./start.css";

const TITLES: Record<StartSection, string> = {
  start: "Start",
  all: "All maps",
  recent: "Recent",
  templates: "Templates",
  examples: "Examples",
  layouts: "Layouts",
  import: "Import",
  learn: "Learn mind mapping",
  about: "About",
  trash: "Trash",
};

export function StartScreen({
  dark,
  onOpen,
  onImportFiles,
  onCheckForUpdates,
}: {
  /** Resolved app appearance (Phase 8) — drives the Start chrome independently of the canvas theme. */
  dark: boolean;
  onOpen: (doc: MindMapDoc, layout?: string) => void;
  onImportFiles: (files: File[]) => void;
  onCheckForUpdates?: () => void;
}) {
  const [section, setSection] = useState<StartSection>("start");
  const [cmdk, setCmdk] = useState(false);
  const [rev, setRev] = useState(0);
  const [pending, setPending] = useState<PendingMapAction>(null);
  const [fileDragOver, setFileDragOver] = useState(false);
  const dragDepthRef = useRef(0);
  const mapCount = useLibrary(rev).length;
  // A brand-new user hasn't completed a first edit, so the one-shot first-run flag is still unset.
  // Combined with a near-empty library, that's the signal for the "New here?" onboarding banner (O9).
  const firstRunSeen = (() => {
    try {
      return localStorage.getItem("mindmap-first-run-seen") === "1";
    } catch {
      return true; // can't read storage → assume seen, don't nag
    }
  })();
  const showNewHere = mapCount <= 1 && !firstRunSeen;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdk((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const ctx: StartContext = useMemo(
    () => ({
      onOpen,
      onImportFiles,
      go: setSection,
      libraryRev: rev,
      onLibraryChange: () => setRev((r) => r + 1),
      openCommandPalette: () => setCmdk(true),
      requestRename: (id, title) => setPending({ kind: "rename", id, title }),
      requestDelete: (id, title) => setPending({ kind: "delete", id, title }),
      onCheckForUpdates,
      showNewHere,
    }),
    [onOpen, onImportFiles, rev, onCheckForUpdates, showNewHere],
  );

  return (
    <div
      className="start"
      data-theme={dark ? "dark" : "light"}
      style={{ ...startThemeVars(dark), position: "relative" }}
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        dragDepthRef.current += 1;
        setFileDragOver(true);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={() => {
        if (dragDepthRef.current === 0) return;
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setFileDragOver(false);
      }}
      onDrop={(e) => {
        dragDepthRef.current = 0;
        setFileDragOver(false);
        const files = [...(e.dataTransfer.files ?? [])];
        if (files.length === 0) return;
        e.preventDefault();
        const supported = files.filter((f) => isImportableFileName(f.name));
        if (supported.length > 0) onImportFiles(supported);
      }}
    >
      <StartSidebar
        active={section}
        mapCount={mapCount}
        onNavigate={setSection}
        onNewMap={() => onOpen(blankDoc())}
      />
      <div className="st-main">
        <StartHeader title={TITLES[section]} onCommand={() => setCmdk(true)} />
        <div className="st-scroll">
          {section === "start" ? <StartHome ctx={ctx} /> : null}
          {section === "all" ? <AllMaps ctx={ctx} /> : null}
          {section === "recent" ? <Recent ctx={ctx} /> : null}
          {section === "templates" ? <Templates ctx={ctx} /> : null}
          {section === "examples" ? <Examples ctx={ctx} /> : null}
          {section === "layouts" ? <Layouts ctx={ctx} /> : null}
          {section === "import" ? <ImportView ctx={ctx} /> : null}
          {section === "learn" ? <Learn /> : null}
          {section === "about" ? <About onCheckForUpdates={onCheckForUpdates} /> : null}
          {section === "trash" ? <Trash ctx={ctx} /> : null}
        </div>
      </div>
      {cmdk ? <CommandPalette ctx={ctx} onClose={() => setCmdk(false)} /> : null}
      <MapDialogs
        pending={pending}
        onClose={() => setPending(null)}
        onDone={() => setRev((r) => r + 1)}
      />
      {fileDragOver && section !== "import" ? (
        <div
          style={{
            position: "fixed",
            inset: 16,
            zIndex: 90,
            borderRadius: 16,
            border: "2px dashed var(--st-accent, #2563eb)",
            background: dark ? "rgba(15, 23, 42, 0.78)" : "rgba(255, 255, 255, 0.86)",
            backdropFilter: "blur(3px)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            pointerEvents: "none",
            color: "var(--st-ink, #1e293b)",
            fontWeight: 600,
            fontSize: 16,
          }}
        >
          <span style={{ fontSize: 32 }} aria-hidden="true">
            ⤓
          </span>
          <span>{t("start.dropToImport")}</span>
        </div>
      ) : null}
    </div>
  );
}
