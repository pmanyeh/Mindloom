// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { buildInteractiveHtml } from "../src/io/interactiveHtml";
import type { MindMapDoc } from "../src/model/types";

const doc: MindMapDoc = {
  schemaVersion: 1,
  id: "d",
  title: "Plan",
  root: {
    id: "r",
    topic: "Plan",
    children: [
      {
        id: "a",
        topic: "Alpha",
        note: "a **bold** note",
        children: [{ id: "a1", topic: "Alpha One", children: [] }],
      },
      { id: "b", topic: "Beta", hyperlink: "https://example.com", children: [] },
    ],
  },
};

describe("buildInteractiveHtml", () => {
  it("produces a self-contained html document with the title", () => {
    const html = buildInteractiveHtml(doc);
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain("<html");
    expect(html).toContain("<title>Plan</title>");
  });

  it("contains every topic's text", () => {
    const html = buildInteractiveHtml(doc);
    for (const topic of ["Plan", "Alpha", "Beta", "Alpha One"]) {
      expect(html).toContain(`>${topic}</span>`);
    }
  });

  it("inlines the runtime script and the styles (no external resources)", () => {
    const html = buildInteractiveHtml(doc);
    // Inlined CSS + a real (non-empty) inline runtime.
    expect(html).toContain("<style>");
    expect(html).toMatch(/<script>[\s\S]*addEventListener[\s\S]*<\/script>/);
    // Self-contained: no external stylesheet/script and no remote URLs at all.
    expect(html).not.toMatch(/<link\b/);
    expect(html).not.toMatch(/<script[^>]*\bsrc=/);
    expect(html).not.toContain("http://");
    // The only "https" allowed is inside an escaped, user-supplied hyperlink — never a
    // resource the document loads. Assert there is no protocol-bearing src/href/url() pull.
    expect(html).not.toMatch(/\b(?:src|href)\s*=\s*["']https?:\/\//);
    expect(html).not.toMatch(/url\(\s*["']?https?:/);
  });

  it("embeds the tree data as inline JSON", () => {
    const html = buildInteractiveHtml(doc);
    expect(html).toContain('<script type="application/json" id="map-data">');
    const m = html.match(/<script type="application\/json" id="map-data">(.*?)<\/script>/s);
    expect(m).toBeTruthy();
    const data = JSON.parse((m as RegExpMatchArray)[1].replace(/\\u003c/g, "<"));
    expect(data.title).toBe("Plan");
    expect(data.tree.topic).toBe("Plan");
    expect(data.tree.children.map((c: { topic: string }) => c.topic)).toEqual(["Alpha", "Beta"]);
  });

  it("gives parent nodes a toggle and leaves a leaf without one", () => {
    const html = buildInteractiveHtml(doc);
    // The runtime needs toggles to fold/unfold; leaves carry data-leaf instead.
    expect(html).toContain('class="toggle"');
    expect(html).toContain('data-leaf="1"');
  });

  it("renders a note through the safe Markdown subset", () => {
    const html = buildInteractiveHtml(doc);
    expect(html).toContain('<div class="note">');
    expect(html).toContain("<strong>bold</strong>");
  });

  it("emits only an http(s)/mailto hyperlink, with rel=noopener", () => {
    const html = buildInteractiveHtml(doc);
    expect(html).toContain('href="https:&#47;&#47;example.com"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("drops a dangerous hyperlink scheme", () => {
    const evil: MindMapDoc = {
      schemaVersion: 1,
      id: "e",
      title: "T",
      root: {
        id: "r",
        topic: "T",
        children: [{ id: "x", topic: "Click", hyperlink: "javascript:alert(1)", children: [] }],
      },
    };
    const html = buildInteractiveHtml(evil);
    expect(html).not.toContain("javascript:alert(1)");
    expect(html).not.toContain('class="link"');
  });

  it("escapes a topic containing <script> and quotes so it cannot inject markup", () => {
    const evil: MindMapDoc = {
      schemaVersion: 1,
      id: "e",
      title: "T",
      root: {
        id: "r",
        topic: "T",
        children: [
          {
            id: "x",
            topic: "<script>alert(\"xss\")</script> & 'quoted'",
            children: [],
          },
        ],
      },
    };
    const html = buildInteractiveHtml(evil);
    // No live script tag from map content survives anywhere in the document.
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("</script>alert");
    expect(html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;&#47;script&gt;");
    // And the JSON data block can't be broken out of either ("<" is <-escaped).
    const m = html.match(/<script type="application\/json" id="map-data">(.*?)<\/script>/s);
    expect((m as RegExpMatchArray)[1]).not.toContain("</script>");
  });

  it("uses the root topic as the title when the doc title is empty", () => {
    const untitled: MindMapDoc = {
      schemaVersion: 1,
      id: "u",
      title: "",
      root: { id: "r", topic: "Rooted", children: [] },
    };
    expect(buildInteractiveHtml(untitled)).toContain("<title>Rooted</title>");
  });

  it("renders the live interactive SVG canvas, inspector drawer, minimap, focus bar, and outline without external resources", () => {
    const html = buildInteractiveHtml(doc);
    expect(html).toContain('id="map-svg"');
    expect(html).toContain('id="inspector-drawer"');
    expect(html).toContain('id="minimap-container"');
    expect(html).toContain('id="outline-view"');
    expect(html).toContain('id="focus-bar"');
    expect(html).toContain('id="tree"');
    // Strict security: zero inline onclick and zero innerHTML in the runtime.
    expect(html).not.toMatch(/\bonclick\s*=/i);
    expect(html).not.toContain("innerHTML");
  });

  it("preserves Mindloom side, collapsed, branchColor, tags, multi-links, icons, tasks, callouts, and floating topics", () => {
    const rich: MindMapDoc = {
      schemaVersion: 1,
      id: "rich",
      title: "Architecture",
      root: {
        id: "r",
        topic: "Architecture",
        layout: "right",
        children: [
          {
            id: "a",
            topic: "Frontend",
            side: "left",
            collapsed: true,
            branchColor: "#059669",
            note: "Uses **React** and `SVG`",
            tags: ["UI", "Web"],
            icons: ["🚀"],
            hyperlink: "https://example.com/a",
            hyperlinks: ["https://example.com/b", "javascript:alert(9)"],
            task: {
              priority: 1,
              progress: 0.5,
              start: "2026-12-01",
              due: "2026-12-31",
              resources: ["Alex"],
            },
            callouts: [{ id: "c1", text: "Key note", dx: 0, dy: -18, color: "#fff8c5" }],
            children: [{ id: "a1", topic: "Hidden Child", children: [] }],
          },
        ],
      },
      floatingTopics: [{ id: "f1", topic: "Floating Legend", children: [] }],
    };
    const html = buildInteractiveHtml(rich);
    expect(html).not.toContain("javascript:alert");
    const m = html.match(/<script type="application\/json" id="map-data">(.*?)<\/script>/s);
    expect(m).toBeTruthy();
    const data = JSON.parse((m as RegExpMatchArray)[1]);
    expect(data.layout).toBe("right");
    const a = data.tree.children[0];
    expect(a.side).toBe("left");
    expect(a.collapsed).toBe(true);
    expect(a.branchColor).toBe("#059669");
    expect(a.tags).toEqual(["UI", "Web"]);
    expect(a.icons).toEqual(["🚀"]);
    expect(a.links).toEqual(["https://example.com/a", "https://example.com/b"]);
    expect(a.task).toMatchObject({ priority: 1, progress: 0.5, due: "2026-12-31" });
    expect(a.callouts).toEqual([{ text: "Key note", dx: 0, dy: -18, color: "#fff8c5" }]);
    expect(data.floating).toHaveLength(1);
    expect(data.floating[0].topic).toBe("Floating Legend");
  });

  it("executes the embedded runtime: renders SVG nodes, opens inspector on click, auto-unfolds on search, and toggles themes/focus/outline", () => {
    const richDoc: MindMapDoc = {
      schemaVersion: 1,
      id: "rt",
      title: "Runtime Test",
      root: {
        id: "r",
        topic: "Runtime Test",
        children: [
          {
            id: "a",
            topic: "Branch A",
            collapsed: true,
            note: "Important **spec**",
            tags: ["Core"],
            hyperlink: "https://example.com/spec",
            task: { priority: 2, progress: 1 },
            callouts: [{ id: "co1", text: "Bubble tip", dx: 0, dy: -18 }],
            children: [{ id: "a1", topic: "Deep Secret Target", children: [] }],
          },
          { id: "b", topic: "Branch B", side: "right", children: [] },
        ],
      },
    };
    const html = buildInteractiveHtml(richDoc);
    document.open();
    document.write(html);
    document.close();

    // Execute the inline runtime script inside jsdom (jsdom's document.write doesn't auto-run inline scripts).
    const scripts = [...document.querySelectorAll("script")].filter(
      (s) => s.type !== "application/json",
    );
    expect(scripts).toHaveLength(1);
    new Function(scripts[0].textContent ?? "")();

    // Initial render: root + Branch A visible, folded child Deep Secret Target hidden until unfolded.
    expect(document.querySelector('#map-nodes-g [data-id="r"]')).toBeTruthy();
    expect(document.querySelector('#map-nodes-g [data-id="a"]')).toBeTruthy();
    expect(document.querySelector('#map-nodes-g [data-id="a1"]')).toBeNull();
    expect(document.querySelector("#map-callouts-g .callout-group")).toBeTruthy();

    // Clicking a node immediately opens the right Inspector Drawer with notes, tags, links, task & callouts.
    const nodeA = document.querySelector('#map-nodes-g [data-id="a"]') as Element;
    nodeA.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const drawer = document.getElementById("inspector-drawer") as HTMLElement;
    expect(drawer.classList.contains("open")).toBe(true);
    expect(document.getElementById("minimap-container")?.classList.contains("shifted")).toBe(true);
    expect(document.getElementById("inspector-topic-title")?.textContent).toContain("Branch A");
    expect(document.getElementById("inspector-notes")?.querySelector("strong")?.textContent).toBe(
      "spec",
    );
    expect(document.getElementById("inspector-labels")?.textContent).toContain("Core");
    expect(
      document.getElementById("inspector-links")?.querySelector("a")?.getAttribute("href"),
    ).toBe("https://example.com/spec");
    expect(document.getElementById("inspector-callouts")?.textContent).toContain("Bubble tip");

    // Search auto-unfolds the collapsed branch and finds Deep Secret Target.
    const search = document.getElementById("search-input") as HTMLInputElement;
    search.value = "Secret";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(document.getElementById("search-counter")?.textContent).toBe("1 / 1");
    expect(document.querySelector('#map-nodes-g [data-id="a1"]')).toBeTruthy();

    // Focus / Drill-down activates #focus-bar and Exit Focus returns to root.
    (document.getElementById("inspector-focus-btn") as HTMLButtonElement).click();
    expect(document.getElementById("focus-bar")?.classList.contains("active")).toBe(true);
    (document.getElementById("btn-exit-focus") as HTMLButtonElement).click();
    expect(document.getElementById("focus-bar")?.classList.contains("active")).toBe(false);

    // Theme switching + Outline overlay toggle work cleanly.
    (document.querySelector('[data-theme-choice="dark"]') as HTMLButtonElement).click();
    expect(document.body.classList.contains("theme-dark")).toBe(true);
    (document.getElementById("btn-toggle-outline") as HTMLButtonElement).click();
    expect(document.getElementById("outline-view")?.classList.contains("active")).toBe(true);

    // Closing inspector returns the minimap to the bottom-right corner.
    (document.getElementById("btn-inspector-close") as HTMLButtonElement).click();
    expect(drawer.classList.contains("open")).toBe(false);
    expect(document.getElementById("minimap-container")?.classList.contains("shifted")).toBe(false);

    // Branch style matches editor: default organic renders filled tapered ribbon; switching to elbow
    // renders stroked rounded right-angle connectors (`Q` corners).
    const organicPath = document.querySelector("#map-links-g .branch-path");
    expect(organicPath?.getAttribute("stroke")).toBe("none");
    expect(organicPath?.getAttribute("d")).toContain("Z");
    (document.querySelector('[data-connector="elbow"]') as HTMLButtonElement).click();
    const elbowPath = document.querySelector("#map-links-g .branch-path");
    expect(elbowPath?.getAttribute("fill")).toBe("none");
    expect(elbowPath?.getAttribute("d")).toContain("Q ");
  });

  it("serializes editor connectorStyle, branchGrowth, per-branch lineDash, and active editor theme colours faithfully", () => {
    localStorage.setItem("mindmap-theme", "ocean");
    try {
      const styled: MindMapDoc = {
        schemaVersion: 1,
        id: "st",
        title: "Styled",
        meta: { connectorStyle: "elbow", branchGrowth: "bold" },
        root: {
          id: "r",
          topic: "Styled",
          children: [{ id: "a", topic: "Dashed", lineDash: "dashed", children: [] }],
        },
      };
      const html = buildInteractiveHtml(styled);
      const m = html.match(/<script type="application\/json" id="map-data">(.*?)<\/script>/s);
      const data = JSON.parse((m as RegExpMatchArray)[1]);
      expect(data.connectorStyle).toBe("elbow");
      expect(data.branchGrowth).toBe("bold");
      expect(data.tree.children[0].lineDash).toBe("dashed");
      expect(data.theme).toBe("editor");
      expect(data.editorTheme.rootBg).toBe("#0b3954");
      expect(data.editorTheme.palette[0]).toBe("#0C6291");
      expect(data.editorTheme.canvasBg).toBe("#f4f8fb");

      // Dark theme + per-node custom style + custom map background + left-only layout.
      localStorage.setItem("mindmap-theme", "dark");
      const darkDoc: MindMapDoc = {
        schemaVersion: 1,
        id: "dk",
        title: "Dark Map",
        meta: { background: "#111218" },
        root: {
          id: "r",
          topic: "Dark Map",
          children: [
            {
              id: "a",
              topic: "Styled",
              side: "left",
              style: { background: "#223344", color: "#ffeecc", border: "#446688" },
              children: [],
            },
          ],
        },
      };
      const darkHtml = buildInteractiveHtml(darkDoc);
      const dm = darkHtml.match(/<script type="application\/json" id="map-data">(.*?)<\/script>/s);
      const dd = JSON.parse((dm as RegExpMatchArray)[1]);
      expect(dd.layout).toBe("left");
      expect(dd.editorTheme.dark).toBe(true);
      expect(dd.editorTheme.canvasBg).toBe("#111218");
      expect(dd.tree.children[0]).toMatchObject({
        hasBox: true,
        bg: "#223344",
        fg: "#ffeecc",
        border: "#446688",
      });
    } finally {
      localStorage.removeItem("mindmap-theme");
    }
  });
});
