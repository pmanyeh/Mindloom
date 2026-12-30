// Self-contained vanilla-JS interactive SVG mind map runtime for the offline HTML5 export.
// Security invariants:
//   - Zero `innerHTML` with user content (DOM APIs + `textContent` only).
//   - Zero inline `onclick` attributes (`addEventListener` only).
//   - Strict URL protocol check (`https:`, `http:`, `mailto:` only).
//   - Zero external URLs or `http://` string literals (`SVG_NS` comes from `svg.namespaceURI`).

export const INTERACTIVE_HTML_ENGINE = `
(function () {
  'use strict';

  var dataEl = document.getElementById('map-data');
  if (!dataEl) return;
  var DATA;
  try { DATA = JSON.parse(dataEl.textContent || '{}'); } catch (e) { return; }
  var ROOT = DATA.tree;
  if (!ROOT) return;
  var UI = DATA.ui || {};

  var viewport = document.getElementById('canvas-viewport');
  var svg = document.getElementById('map-svg');
  var rootG = document.getElementById('map-root-g');
  var boundsG = document.getElementById('map-boundaries-g');
  var linksG = document.getElementById('map-links-g');
  var nodesG = document.getElementById('map-nodes-g');
  var calloutsG = document.getElementById('map-callouts-g');
  var summariesG = document.getElementById('map-summaries-g');
  var relsG = document.getElementById('map-rels-g');
  var BOUNDARIES = Array.isArray(DATA.boundaries) ? DATA.boundaries : [];
  var SUMMARIES = Array.isArray(DATA.summaries) ? DATA.summaries : [];
  var RELATIONSHIPS = Array.isArray(DATA.relationships) ? DATA.relationships : [];
  if (!viewport || !svg || !rootG || !linksG || !nodesG) return;

  var SVG_NS = svg.namespaceURI;
  var zoomBadge = document.getElementById('zoom-badge');
  var searchInput = document.getElementById('search-input');
  var searchCounter = document.getElementById('search-counter');
  var inspectorDrawer = document.getElementById('inspector-drawer');
  var outlineView = document.getElementById('outline-view');
  var outlineToggleBtn = document.getElementById('btn-toggle-outline');
  var minimapBox = document.getElementById('minimap-container');
  var minimapBody = document.getElementById('minimap-body');
  var minimapCanvas = document.getElementById('minimap-canvas');
  var minimapRect = document.getElementById('minimap-viewport-rect');
  var focusBar = document.getElementById('focus-bar');
  var focusCrumbs = document.getElementById('focus-crumbs');
  var toastEl = document.getElementById('export-toast');

  var state = {
    theme: DATA.theme || (DATA.editorTheme ? 'editor' : 'mindmanager'),
    layout: DATA.layout || 'balanced',
    connectorStyle: DATA.connectorStyle || 'organic',
    branchGrowth: DATA.branchGrowth || 'regular',
    zoom: 1,
    panX: 0,
    panY: 0,
    dragging: false,
    dragX: 0,
    dragY: 0,
    minimapDragging: false,
    minimapScale: 1,
    minimapOffX: 0,
    minimapOffY: 0,
    selectedId: null,
    focusedId: null,
    outlineOpen: false,
    query: '',
    matches: [],
    matchIndex: -1,
    effectiveRoot: ROOT,
    toastTimer: 0
  };

  var THEMES = {
    mindmanager: {
      canvasBg: '#f5f6f8', surfaceBg: '#ffffff', border: '#cbd5e1', text: '#2b3a4a', muted: '#5c6b7d',
      primary: '#3b53a4', primaryLight: '#eef2fa', rootBg: '#2e4184', rootColor: '#ffffff', rootBorder: '#1d2d5a',
      palette: ['#3b53a4', '#2a8a58', '#c26a1d', '#8b3ba4', '#00828a', '#c94040', '#4f46e5']
    },
    dark: {
      canvasBg: '#0b0f19', surfaceBg: '#1e293b', border: '#334155', text: '#f1f5f9', muted: '#94a3b8',
      primary: '#38bdf8', primaryLight: 'rgba(56,189,248,0.16)', rootBg: '#0284c7', rootColor: '#ffffff', rootBorder: '#38bdf8',
      palette: ['#38bdf8', '#34d399', '#fbbf24', '#f87171', '#a78bfa', '#22d3ee', '#f472b6']
    },
    light: {
      canvasBg: '#f8fafc', surfaceBg: '#ffffff', border: '#e2e8f0', text: '#1e293b', muted: '#64748b',
      primary: '#2563eb', primaryLight: '#eff6ff', rootBg: '#2563eb', rootColor: '#ffffff', rootBorder: '#1d4ed8',
      palette: ['#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#db2777']
    },
    warm: {
      canvasBg: '#faf7f2', surfaceBg: '#ffffff', border: '#e5dacd', text: '#382d24', muted: '#786a5e',
      primary: '#ea580c', primaryLight: '#fff7ed', rootBg: '#ea580c', rootColor: '#ffffff', rootBorder: '#c2410c',
      palette: ['#ea580c', '#059669', '#0284c7', '#c026d3', '#ca8a04', '#dc2626', '#0d9488']
    }
  };

  if (DATA.editorTheme) THEMES.editor = DATA.editorTheme;

  function getTheme() { return THEMES[state.theme] || THEMES.editor || THEMES.mindmanager; }

  function svgEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k) && attrs[k] !== undefined) {
          el.setAttribute(k, String(attrs[k]));
        }
      }
    }
    return el;
  }

  function clearEl(el) {
    while (el && el.firstChild) el.removeChild(el.firstChild);
  }

  function safeUrl(u) {
    if (typeof u !== 'string') return null;
    var s = u.trim();
    return /^(?:https?:|mailto:)/i.test(s) ? s : null;
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }

  // Assign depths + fallback ids once on load
  var seqId = 0;
  function normalizeTree(node, depth) {
    if (!node.id) node.id = 'n' + (++seqId);
    node._depth = depth;
    node._folded = !!node.collapsed;
    var kids = node.children || [];
    node.children = kids;
    for (var i = 0; i < kids.length; i++) normalizeTree(kids[i], depth + 1);
  }
  normalizeTree(ROOT, 0);
  var FLOATING = Array.isArray(DATA.floating) ? DATA.floating : [];
  for (var fi = 0; fi < FLOATING.length; fi++) normalizeTree(FLOATING[fi], 1);

  // Text measurement + CJK-aware line wrapping
  function charUnits(ch) { return ch.charCodeAt(0) > 255 ? 1.85 : 1.0; }
  function strUnits(s) {
    var u = 0;
    for (var i = 0; i < s.length; i++) u += charUnits(s[i]);
    return u;
  }
  function wrapLines(text, maxUnits) {
    var raw = String(text || 'Untitled').split('\\n');
    var out = [];
    for (var r = 0; r < raw.length; r++) {
      var line = raw[r];
      if (!line) { out.push(''); continue; }
      if (strUnits(line) <= maxUnits) { out.push(line); continue; }
      var cur = '', curU = 0;
      for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        var cu = charUnits(ch);
        if (curU + cu > maxUnits && cur.length > 0) {
          out.push(cur);
          cur = ch === ' ' ? '' : ch;
          curU = ch === ' ' ? 0 : cu;
        } else {
          cur += ch;
          curU += cu;
        }
      }
      if (cur) out.push(cur);
    }
    return out.length ? out : ['Untitled'];
  }

  function calloutMetrics(c) {
    var lines = wrapLines(c.text || '…', 22);
    var maxU = 4;
    for (var i = 0; i < lines.length; i++) maxU = Math.max(maxU, strUnits(lines[i]));
    return {
      lines: lines,
      w: Math.max(44, Math.min(180, Math.round(maxU * 6.8 + 18))),
      h: lines.length * 15 + 10
    };
  }

  function calloutHeadroom(node) {
    var cs = node.callouts;
    if (!cs || !cs.length) return { top: 0, bottom: 0 };
    var top = 0, bottom = 0;
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      var m = calloutMetrics(c);
      var dy = typeof c.dy === 'number' ? c.dy : (-18 - i * 44);
      var a = m.h - dy + 6;
      if (a > top) top = a;
      var b = dy - node._h + 6;
      if (b > bottom) bottom = b;
    }
    return { top: top, bottom: bottom };
  }

  function sizeNode(node, relDepth) {
    var fs = relDepth === 0 ? 15 : (relDepth === 1 ? 13.5 : 12.5);
    var prefix = '';
    if (node.icons && node.icons.length) prefix += node.icons.slice(0, 3).join('') + ' ';
    if (node.note) prefix += '📝 ';
    if (node.links && node.links.length) prefix += '🔗 ';
    if (node.attachments && node.attachments.length) prefix += '📎 ';
    var rawTopic = (node.topic || '').trim();
    var imageOnly = Boolean(node.image && node.image.url && !rawTopic && !prefix);
    var lines = imageOnly ? [] : wrapLines(prefix + (rawTopic || 'Untitled'), relDepth === 0 ? 28 : 30);
    var maxU = 1;
    for (var i = 0; i < lines.length; i++) maxU = Math.max(maxU, strUnits(lines[i]));
    var w = Math.max(relDepth === 0 ? 104 : 68, Math.min(300, Math.round(maxU * (fs * 0.56) + 28)));
    var metaRow = (node.tags && node.tags.length) || (node.task && (node.task.priority || typeof node.task.progress === 'number')) ? 20 : 0;
    var h = Math.max(34, Math.round(lines.length * (fs + 5.5) + 14 + metaRow));
    node._textW = w;
    node._textH = h;
    if (node.image && node.image.url) {
      var iw = Math.min(800, Math.max(32, node.image.width || 120));
      var ih = Math.min(800, Math.max(16, node.image.height || 120));
      var pos = node.image.position || 'top';
      node._imgW = iw;
      node._imgH = ih;
      node._imgPos = pos;
      if (imageOnly) {
        w = iw + 24;
        h = ih + 16 + metaRow;
      } else if (pos === 'left' || pos === 'right') {
        w = w + iw + 10;
        h = Math.max(h, ih + 16);
      } else {
        w = Math.max(w, iw + 24);
        h = h + ih + 8;
      }
    } else {
      node._imgW = 0;
      node._imgH = 0;
      node._imgPos = '';
    }
    node._lines = lines;
    node._fs = fs;
    node._w = w;
    node._h = h;
    node._relDepth = relDepth;
    node._metaRow = metaRow;
  }

  var ROW_GAP = 16;
  var COL_GAP = 54;

  function measureSubtree(node, dir, relDepth) {
    sizeNode(node, relDepth);
    node._dir = dir;
    var pad = calloutHeadroom(node);
    var halfSelf = node._h / 2;
    if (!node.children.length || node._folded) {
      node._above = halfSelf + pad.top;
      node._below = halfSelf + pad.bottom;
      return node._above + node._below;
    }
    var stacked = 0;
    for (var i = 0; i < node.children.length; i++) {
      stacked += measureSubtree(node.children[i], dir, relDepth + 1);
      if (i > 0) stacked += ROW_GAP;
    }
    var halfKids = stacked / 2;
    node._above = Math.max(halfSelf + pad.top, halfKids);
    node._below = Math.max(halfSelf + pad.bottom, halfKids);
    return node._above + node._below;
  }

  function positionSubtree(node, startX, centerY, dir) {
    node._x = dir === 'right' ? startX : startX - node._w;
    node._y = centerY - node._h / 2;
    if (!node.children.length || node._folded) return;
    var gap = node._relDepth === 0 ? 64 : COL_GAP;
    var nextX = dir === 'right' ? (node._x + node._w + gap) : (node._x - gap);
    var span = 0;
    for (var i = 0; i < node.children.length; i++) {
      var ch = node.children[i];
      span += ch._above + ch._below;
      if (i > 0) span += ROW_GAP;
    }
    var cursor = centerY - span / 2;
    for (var j = 0; j < node.children.length; j++) {
      var c = node.children[j];
      positionSubtree(c, nextX, cursor + c._above, dir);
      cursor += c._above + c._below + ROW_GAP;
    }
  }

  function assignBalancedSides(kids) {
    var right = [], left = [];
    var rCount = 0, lCount = 0;
    for (var i = 0; i < kids.length; i++) {
      var ch = kids[i];
      if (ch.side === 'left') { left.push(ch); lCount++; }
      else if (ch.side === 'right') { right.push(ch); rCount++; }
      else if (rCount <= lCount) { right.push(ch); rCount++; }
      else { left.push(ch); lCount++; }
    }
    return { right: right, left: left };
  }

  function computeLayout() {
    var root = ROOT;
    if (state.focusedId) {
      var found = findById(ROOT, state.focusedId);
      if (found) root = found;
    }
    state.effectiveRoot = root;
    sizeNode(root, 0);
    root._dir = state.layout === 'left' ? 'left' : 'right';

    var kids = root.children || [];
    if (!kids.length || root._folded) {
      root._x = -root._w / 2;
      root._y = -root._h / 2;
      return;
    }

    if (state.layout === 'balanced' && !state.focusedId) {
      var sides = assignBalancedSides(kids);
      var rSpan = 0, lSpan = 0;
      for (var ri = 0; ri < sides.right.length; ri++) {
        rSpan += measureSubtree(sides.right[ri], 'right', 1);
        if (ri > 0) rSpan += ROW_GAP + 4;
      }
      for (var li = 0; li < sides.left.length; li++) {
        lSpan += measureSubtree(sides.left[li], 'left', 1);
        if (li > 0) lSpan += ROW_GAP + 4;
      }
      root._x = -root._w / 2;
      root._y = -root._h / 2;
      var curY = -rSpan / 2;
      for (var rj = 0; rj < sides.right.length; rj++) {
        var rch = sides.right[rj];
        positionSubtree(rch, root._x + root._w + 64, curY + rch._above, 'right');
        curY += rch._above + rch._below + ROW_GAP + 4;
      }
      curY = -lSpan / 2;
      for (var lj = 0; lj < sides.left.length; lj++) {
        var lch = sides.left[lj];
        positionSubtree(lch, root._x - 64, curY + lch._above, 'left');
        curY += lch._above + lch._below + ROW_GAP + 4;
      }
    } else {
      var dir = state.layout === 'left' ? 'left' : 'right';
      measureSubtree(root, dir, 0);
      positionSubtree(root, dir === 'right' ? 0 : root._w, 0, dir);
    }

    // Place floating topics: honor explicit free positions (fl.pos) when present, and stack any
    // pos-less floating topics cleanly below the central map when not drilled-down.
    if (!state.focusedId && FLOATING.length) {
      var maxBottom = root._y + root._h;
      var walkBottom = function (n) {
        if (n._y + n._h > maxBottom) maxBottom = n._y + n._h;
        if (!n._folded) for (var i = 0; i < n.children.length; i++) walkBottom(n.children[i]);
      };
      walkBottom(root);
      var fy = maxBottom + 72;
      for (var k = 0; k < FLOATING.length; k++) {
        var fl = FLOATING[k];
        var fDir = fl.side === 'left' ? 'left' : 'right';
        measureSubtree(fl, fDir, 1);
        if (fl.pos && typeof fl.pos.x === 'number' && typeof fl.pos.y === 'number') {
          var anchorX = fDir === 'left' ? fl.pos.x + fl._w : fl.pos.x;
          positionSubtree(fl, anchorX, fl.pos.y + fl._h / 2, fDir);
        } else {
          var stackX = fDir === 'left' ? root._x + fl._w : root._x;
          positionSubtree(fl, stackX, fy + fl._above, fDir);
          fy += fl._above + fl._below + 36;
        }
      }
    }
  }

  function isUnderlineLeaf(node) {
    return node._relDepth >= 3 && !node.hasBox;
  }

  function r2(n) { return Math.round(n * 100) / 100; }

  function growthFactor() {
    return state.branchGrowth === 'fine' ? 0.72 : (state.branchGrowth === 'bold' ? 1.3 : 1);
  }

  function fanTrunkFactor(fan) {
    return fan <= 3 ? 1 : Math.max(0.7, 1 - (fan - 3) * 0.08);
  }

  function slideCoord(lo, hi, v, inset) {
    var pad = Math.min(inset, (hi - lo) / 2);
    return Math.max(lo + pad, Math.min(hi - pad, v));
  }

  function taperedBranchPath(p, c, side, depth, fan, su, tu) {
    var ov = Math.min(7, p._w / 2, p._h / 2, c._w / 2, c._h / 2);
    var pcy = p._y + p._h / 2;
    var sx = side === 'left' ? (su ? p._x : p._x + ov) : (su ? p._x + p._w : p._x + p._w - ov);
    var sy = su ? p._y + p._h - 1 : pcy;
    var tx = side === 'left' ? (tu ? c._x + c._w : c._x + c._w - ov) : (tu ? c._x : c._x + ov);
    var ty = tu ? c._y + c._h - 1 : slideCoord(c._y, c._y + c._h, pcy, 9);
    var f = growthFactor();
    var trunkHW = Math.max(7.5 - depth * 1.2, 3) * f * fanTrunkFactor(fan);
    var tipHW = Math.max(2.4 - depth * 0.3, 0.9) * f;
    var dx = tx - sx, dy = ty - sy;
    var chordLen = Math.hypot(dx, dy) || 1;
    var cnx = -dy / chordLen, cny = dx / chordLen;
    var c1x = sx + dx * 0.5, c1y = sy;
    var c2x = tx - dx * 0.5, c2y = ty;
    var sl = Math.hypot(c1x - sx, c1y - sy);
    var spx = sl < 1e-6 ? cnx : -(c1y - sy) / sl;
    var spy = sl < 1e-6 ? cny : (c1x - sx) / sl;
    var tl = Math.hypot(tx - c2x, ty - c2y);
    var tpx = tl < 1e-6 ? cnx : -(ty - c2y) / tl;
    var tpy = tl < 1e-6 ? cny : (tx - c2x) / tl;
    return [
      'M ' + r2(sx + spx * trunkHW) + ' ' + r2(sy + spy * trunkHW),
      'C ' + r2(c1x + spx * trunkHW) + ' ' + r2(c1y + spy * trunkHW) + ' ' +
        r2(c2x + tpx * tipHW) + ' ' + r2(c2y + tpy * tipHW) + ' ' +
        r2(tx + tpx * tipHW) + ' ' + r2(ty + tpy * tipHW),
      'L ' + r2(tx - tpx * tipHW) + ' ' + r2(ty - tpy * tipHW),
      'C ' + r2(c2x - tpx * tipHW) + ' ' + r2(c2y - tpy * tipHW) + ' ' +
        r2(c1x - spx * trunkHW) + ' ' + r2(c1y - spy * trunkHW) + ' ' +
        r2(sx - spx * trunkHW) + ' ' + r2(sy - spy * trunkHW),
      'Z'
    ].join(' ');
  }

  function sideEnds(p, c, side, su, tu) {
    return {
      sx: side === 'left' ? p._x : p._x + p._w,
      sy: su ? p._y + p._h - 1 : p._y + p._h / 2,
      tx: side === 'left' ? c._x + c._w : c._x,
      ty: tu ? c._y + c._h - 1 : c._y + c._h / 2
    };
  }

  function elbowBranchPath(p, c, side, su, tu) {
    var ep = sideEnds(p, c, side, su, tu);
    var mx = (ep.sx + ep.tx) / 2;
    var vy = ep.ty >= ep.sy ? 1 : -1;
    var hx = mx >= ep.sx ? 1 : -1;
    var r = Math.max(0, Math.min(6, Math.abs(ep.ty - ep.sy) / 2, Math.abs(mx - ep.sx), Math.abs(ep.tx - mx)));
    if (r < 0.5) {
      return 'M ' + r2(ep.sx) + ' ' + r2(ep.sy) + ' L ' + r2(mx) + ' ' + r2(ep.sy) +
        ' L ' + r2(mx) + ' ' + r2(ep.ty) + ' L ' + r2(ep.tx) + ' ' + r2(ep.ty);
    }
    return [
      'M ' + r2(ep.sx) + ' ' + r2(ep.sy),
      'L ' + r2(mx - hx * r) + ' ' + r2(ep.sy),
      'Q ' + r2(mx) + ' ' + r2(ep.sy) + ' ' + r2(mx) + ' ' + r2(ep.sy + vy * r),
      'L ' + r2(mx) + ' ' + r2(ep.ty - vy * r),
      'Q ' + r2(mx) + ' ' + r2(ep.ty) + ' ' + r2(mx + hx * r) + ' ' + r2(ep.ty),
      'L ' + r2(ep.tx) + ' ' + r2(ep.ty)
    ].join(' ');
  }

  function curvedBranchPath(p, c, side, su, tu) {
    var ep = sideEnds(p, c, side, su, tu);
    var mx = (ep.sx + ep.tx) / 2;
    return 'M ' + r2(ep.sx) + ' ' + r2(ep.sy) +
      ' C ' + r2(mx) + ' ' + r2(ep.sy) + ' ' + r2(mx) + ' ' + r2(ep.ty) + ' ' + r2(ep.tx) + ' ' + r2(ep.ty);
  }

  function straightBranchPath(p, c, side, su, tu) {
    var ep = sideEnds(p, c, side, su, tu);
    return 'M ' + r2(ep.sx) + ' ' + r2(ep.sy) + ' L ' + r2(ep.tx) + ' ' + r2(ep.ty);
  }

  function renderBranches(parent, inheritedColor, inheritedDash) {
    if (!parent.children.length || parent._folded) return;
    var theme = getTheme();
    var leftCount = 0, rightCount = 0;
    for (var fi = 0; fi < parent.children.length; fi++) {
      if (parent.children[fi]._dir === 'left') leftCount++; else rightCount++;
    }
    var su = isUnderlineLeaf(parent);
    for (var i = 0; i < parent.children.length; i++) {
      var ch = parent.children[i];
      var color = ch.branchColor || inheritedColor || theme.palette[i % theme.palette.length];
      ch._color = color;
      var side = ch._dir === 'left' ? 'left' : 'right';
      var fan = side === 'left' ? leftCount : rightCount;
      var tu = isUnderlineLeaf(ch);
      var effDash = ch.lineDash || inheritedDash || 'solid';
      var dashArr = effDash === 'dashed' ? '6 4' : (effDash === 'dotted' ? '2 4' : '');
      var cs = state.connectorStyle || 'organic';
      if (cs === 'organic' && !dashArr) {
        linksG.appendChild(svgEl('path', {
          d: taperedBranchPath(parent, ch, side, ch._relDepth, fan, su, tu),
          class: 'branch-path',
          fill: color,
          stroke: 'none'
        }));
      } else {
        var d = cs === 'elbow'
          ? elbowBranchPath(parent, ch, side, su, tu)
          : (cs === 'straight'
            ? straightBranchPath(parent, ch, side, su, tu)
            : curvedBranchPath(parent, ch, side, su, tu));
        var sw = r2(Math.max(1.6, 3.4 - ch._relDepth * 0.5) * growthFactor());
        linksG.appendChild(svgEl('path', {
          d: d,
          class: 'branch-path',
          fill: 'none',
          stroke: color,
          'stroke-width': sw,
          'stroke-dasharray': dashArr || undefined
        }));
      }
      renderBranches(ch, color, effDash);
    }
  }

  function renderCalloutTree(c, hostX, hostY, hostW, hostH, idx, parentDir) {
    var m = calloutMetrics(c);
    var dx = typeof c.dx === 'number' ? c.dx : 0;
    var dy = typeof c.dy === 'number' ? c.dy : (-22 - idx * 44);
    var below = dy > hostH / 2;
    var ax = hostX + hostW / 2;
    var ay = below ? hostY + hostH : hostY;
    var bx = ax + dx;
    var by = hostY + dy;
    var rx = bx - m.w / 2;
    var ry = by - m.h;
    var bg = c.color || '#fff8c5';
    var stroke = c.color || '#d4a72c';
    var g = svgEl('g', { class: 'callout-group', style: 'cursor:pointer' });
    g.appendChild(svgEl('line', {
      x1: ax, y1: ay, x2: bx, y2: below ? ry : by,
      stroke: stroke, 'stroke-width': 1.5
    }));
    g.appendChild(svgEl('rect', {
      x: rx, y: ry, width: m.w, height: m.h, rx: 9, ry: 9,
      fill: bg, stroke: stroke, 'stroke-width': 1.5
    }));
    var txt = svgEl('text', {
      x: rx + 9, y: ry + 15, 'font-size': 11.5, fill: '#3b2f00',
      'font-family': 'var(--font-family)'
    });
    for (var li = 0; li < m.lines.length; li++) {
      var sp = svgEl('tspan', { x: rx + 9, dy: li === 0 ? 0 : 15 });
      sp.textContent = m.lines[li];
      txt.appendChild(sp);
    }
    g.appendChild(txt);
    (function (co) {
      g.addEventListener('click', function (e) {
        e.stopPropagation();
        openInspector({
          id: '',
          topic: co.text || '…',
          note: co.note,
          tags: co.tags,
          icons: co.icons,
          links: co.links,
          image: co.image,
          attachments: co.attachments,
          children: co.children || [],
          callouts: co.callouts || []
        });
      });
    })(c);
    calloutsG.appendChild(g);
    var dir = c.side === 'left' ? -1 : (c.side === 'right' ? 1 : (parentDir || 1));
    if (!c.collapsed && c.children && c.children.length) {
      renderCalloutChildren(c.children, rx, ry, m.w, m.h, dir, bg, stroke);
    }
    if (c.callouts && c.callouts.length) {
      for (var ni = 0; ni < c.callouts.length; ni++) {
        renderCalloutTree(c.callouts[ni], rx, ry, m.w, m.h, ni, dir);
      }
    }
  }

  function calloutSubHeight(node) {
    var m = calloutMetrics({ text: node.topic });
    if (node.collapsed || !node.children || !node.children.length) return m.h;
    var sum = 0;
    for (var i = 0; i < node.children.length; i++) {
      sum += calloutSubHeight(node.children[i]);
      if (i > 0) sum += 10;
    }
    return Math.max(m.h, sum);
  }

  function renderCalloutChildren(kids, px, py, pw, ph, dir, bg, stroke) {
    var total = 0;
    var hs = [];
    for (var i = 0; i < kids.length; i++) {
      var sh = calloutSubHeight(kids[i]);
      hs.push(sh);
      total += sh;
      if (i > 0) total += 10;
    }
    var curY = py + ph / 2 - total / 2;
    for (var j = 0; j < kids.length; j++) {
      var ch = kids[j];
      var cm = calloutMetrics({ text: ch.topic });
      var cx = dir > 0 ? px + pw + 26 : px - 26 - cm.w;
      var cy = curY + hs[j] / 2 - cm.h / 2;
      var pBox = { _x: px, _y: py, _w: pw, _h: ph };
      var cBox = { _x: cx, _y: cy, _w: cm.w, _h: cm.h };
      var side = dir > 0 ? 'right' : 'left';
      var cs = state.connectorStyle || 'organic';
      var cg = svgEl('g', { class: 'callout-group' });
      if (cs === 'organic') {
        cg.appendChild(svgEl('path', {
          d: taperedBranchPath(pBox, cBox, side, 2, kids.length, false, false),
          fill: stroke, stroke: 'none'
        }));
      } else {
        var bd = cs === 'elbow'
          ? elbowBranchPath(pBox, cBox, side, false, false)
          : (cs === 'straight'
            ? straightBranchPath(pBox, cBox, side, false, false)
            : curvedBranchPath(pBox, cBox, side, false, false));
        cg.appendChild(svgEl('path', {
          d: bd,
          fill: 'none', stroke: stroke, 'stroke-width': r2(2.0 * growthFactor()),
          'stroke-linejoin': 'round'
        }));
      }
      cg.appendChild(svgEl('rect', {
        x: cx, y: cy, width: cm.w, height: cm.h, rx: 7, ry: 7,
        fill: bg, stroke: stroke, 'stroke-width': 1.5
      }));
      var ctxt = svgEl('text', {
        x: cx + 9, y: cy + 15, 'font-size': 11.5, fill: '#3b2f00',
        'font-family': 'var(--font-family)'
      });
      for (var li = 0; li < cm.lines.length; li++) {
        var sp = svgEl('tspan', { x: cx + 9, dy: li === 0 ? 0 : 15 });
        sp.textContent = cm.lines[li];
        ctxt.appendChild(sp);
      }
      cg.appendChild(ctxt);
      calloutsG.appendChild(cg);
      if (!ch.collapsed && ch.children && ch.children.length) {
        renderCalloutChildren(ch.children, cx, cy, cm.w, cm.h, dir, bg, stroke);
      }
      if (ch.callouts && ch.callouts.length) {
        for (var ci = 0; ci < ch.callouts.length; ci++) {
          renderCalloutTree(ch.callouts[ci], cx, cy, cm.w, cm.h, ci, dir);
        }
      }
      curY += hs[j] + 10;
    }
  }

  function renderCalloutsForNode(node) {
    if (!calloutsG || !node.callouts || !node.callouts.length) return;
    var hostDir = node._dir === 'left' ? -1 : 1;
    for (var i = 0; i < node.callouts.length; i++) {
      renderCalloutTree(node.callouts[i], node._x, node._y, node._w, node._h, i, hostDir);
    }
  }

  function renderNode(node) {
    var theme = getTheme();
    var isRoot = node._relDepth === 0;
    var filledMain = node._relDepth === 1 && !node.hasBox;
    var underlineLeaf = isUnderlineLeaf(node);
    var branchCol = node._color || theme.primary;
    var cls = 'node-group ' + (isRoot ? 'node-root' : 'node-level-' + node._relDepth);
    if (node.id === state.selectedId) cls += ' selected';
    var mi = state.matches.indexOf(node.id);
    if (mi !== -1) {
      cls += ' search-match';
      if (mi === state.matchIndex) cls += ' search-match-active';
    }
    var g = svgEl('g', {
      class: cls,
      'data-id': node.id,
      transform: 'translate(' + node._x + ',' + node._y + ')'
    });

    var fill = node.bg || (isRoot ? theme.rootBg : (filledMain ? branchCol : (underlineLeaf ? 'transparent' : theme.surfaceBg)));
    var bCol = null, bW = 0, bDash = '';
    if (node.border) {
      var cm = node.border.match(/#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)/);
      bCol = cm ? cm[0] : branchCol;
      bW = parseFloat(node.border) || 2;
      if (node.border.indexOf('dashed') !== -1) bDash = '6 4';
      else if (node.border.indexOf('dotted') !== -1) bDash = '2 4';
    }
    var stroke = bCol || (isRoot ? theme.rootBorder : (filledMain ? branchCol : (underlineLeaf ? 'transparent' : branchCol)));
    var sw = bW || (isRoot || filledMain ? 2 : (underlineLeaf ? 1 : 1.75));
    var rectAttrs = {
      class: 'node-rect',
      width: node._w, height: node._h,
      rx: isRoot ? 14 : (filledMain ? 12 : 10), ry: isRoot ? 14 : (filledMain ? 12 : 10),
      fill: fill, stroke: stroke, 'stroke-width': sw
    };
    if (bDash) rectAttrs['stroke-dasharray'] = bDash;
    g.appendChild(svgEl('rect', rectAttrs));

    if (underlineLeaf) {
      g.appendChild(svgEl('line', {
        x1: 0, y1: node._h - 1, x2: node._w, y2: node._h - 1,
        stroke: branchCol, 'stroke-width': 2, 'stroke-linecap': 'round', 'pointer-events': 'none'
      }));
    }

    var lineH = node._fs + 5.5;
    var textBlockH = node._lines.length * lineH;
    var textX = 13;
    var textTopOff = 0;
    var textAvailH = node._h - node._metaRow;
    if (node.image && node.image.url && node._imgW > 0) {
      var imgX = (node._w - node._imgW) / 2;
      var imgY = node._lines.length === 0 ? (node._h - node._metaRow - node._imgH) / 2 : 8;
      if (node._lines.length > 0 && node._imgPos === 'bottom') {
        imgY = node._h - node._metaRow - node._imgH - 8;
        textAvailH = Math.max(textBlockH + 8, imgY);
      } else if (node._lines.length > 0 && node._imgPos === 'left') {
        imgX = 10;
        imgY = (node._h - node._imgH) / 2;
        textX = imgX + node._imgW + 10;
      } else if (node._lines.length > 0 && node._imgPos === 'right') {
        imgX = node._w - node._imgW - 10;
        imgY = (node._h - node._imgH) / 2;
      } else if (node._lines.length > 0) {
        textTopOff = imgY + node._imgH + 4;
        textAvailH = Math.max(textBlockH + 8, node._h - node._metaRow - textTopOff);
      }
      g.appendChild(svgEl('image', {
        x: r2(imgX), y: r2(imgY), width: node._imgW, height: node._imgH,
        href: node.image.url, preserveAspectRatio: 'xMidYMid meet'
      }));
    }
    if (node._lines.length > 0) {
      var topStart = textTopOff + (textAvailH - textBlockH) / 2 + node._fs * 0.88;
      var txtAttrs = {
        class: 'node-text',
        x: textX, y: topStart,
        'font-size': node._fs,
        fill: node.fg || ((isRoot || filledMain) ? theme.rootColor : theme.text),
        'font-weight': node.fontWeight || (isRoot ? 700 : (filledMain ? 650 : 450))
      };
      if (node.fontStyle) txtAttrs['font-style'] = node.fontStyle;
      if (node.textDecoration) txtAttrs['text-decoration'] = node.textDecoration;
      var txt = svgEl('text', txtAttrs);
      for (var i = 0; i < node._lines.length; i++) {
        var tspan = svgEl('tspan', { x: textX, dy: i === 0 ? 0 : lineH });
        tspan.textContent = node._lines[i];
        txt.appendChild(tspan);
      }
      g.appendChild(txt);
    }

    // Compact metadata chips (task priority/progress + up to 2 tags)
    if (node._metaRow) {
      var chipX = 13;
      var chipY = node._h - 19;
      var chips = [];
      if (node.task && node.task.priority) chips.push('P' + node.task.priority);
      if (node.task && typeof node.task.progress === 'number') chips.push(Math.round(node.task.progress * 100) + '%');
      if (node.tags) {
        for (var ti = 0; ti < Math.min(2, node.tags.length); ti++) chips.push(node.tags[ti]);
      }
      for (var ci = 0; ci < chips.length; ci++) {
        var lbl = chips[ci].length > 10 ? chips[ci].slice(0, 9) + '…' : chips[ci];
        var cw = Math.round(strUnits(lbl) * 6 + 10);
        if (chipX + cw > node._w - 8) break;
        g.appendChild(svgEl('rect', {
          x: chipX, y: chipY, width: cw, height: 14, rx: 4, ry: 4,
          fill: (isRoot || filledMain) ? 'rgba(255,255,255,0.22)' : theme.primaryLight
        }));
        var ct = svgEl('text', {
          x: chipX + 5, y: chipY + 10.5, 'font-size': 9.5, 'font-weight': 600,
          fill: (isRoot || filledMain) ? '#ffffff' : theme.primary, class: 'node-text'
        });
        ct.textContent = lbl;
        g.appendChild(ct);
        chipX += cw + 5;
      }
    }

    (function (n) {
      g.addEventListener('click', function (e) {
        e.stopPropagation();
        selectNode(n);
      });
    })(node);

    nodesG.appendChild(g);
    renderCalloutsForNode(node);

    if (node.children.length) {
      renderExpander(node);
      if (!node._folded) {
        for (var k = 0; k < node.children.length; k++) renderNode(node.children[k]);
      }
    }
  }

  function renderExpander(node) {
    if (node._relDepth === 0 && state.layout === 'balanced' && !state.focusedId) return;
    var theme = getTheme();
    var r = 9;
    var left = node._dir === 'left';
    var gap = node._relDepth === 0 ? 64 : COL_GAP;
    var onBus = state.connectorStyle === 'elbow' && !node._folded;
    var ex = onBus
      ? (left ? node._x - gap / 2 : node._x + node._w + gap / 2)
      : (left ? node._x - r - 3 : node._x + node._w + r + 3);
    var ey = isUnderlineLeaf(node) ? node._y + node._h - 1 : node._y + node._h / 2;
    var color = node._color || theme.primary;
    var eg = svgEl('g', { class: 'expander-group', transform: 'translate(' + ex + ',' + ey + ')' });
    eg.appendChild(svgEl('circle', { r: r + 5, fill: 'transparent', 'pointer-events': 'all' }));
    eg.appendChild(svgEl('circle', {
      class: 'expander-circle', r: r, fill: theme.surfaceBg, stroke: color, 'stroke-width': 1.5
    }));
    if (node._folded) {
      var bt = svgEl('text', {
        class: 'expander-badge', 'text-anchor': 'middle', 'dominant-baseline': 'central',
        fill: color, 'font-size': 10, 'font-weight': 700
      });
      bt.textContent = node.children.length > 99 ? '99+' : String(node.children.length);
      eg.appendChild(bt);
    } else {
      eg.appendChild(svgEl('line', {
        class: 'expander-icon', x1: -4, y1: 0, x2: 4, y2: 0,
        stroke: color, 'stroke-width': 1.6, 'stroke-linecap': 'round'
      }));
    }
    eg.addEventListener('click', function (e) {
      e.stopPropagation();
      node._folded = !node._folded;
      render();
    });
    nodesG.appendChild(eg);
  }

  function boxEdgePoint(box, towardX, towardY) {
    var dx = towardX - box.cx;
    var dy = towardY - box.cy;
    var hw = Math.max(box.w / 2, 1);
    var hh = Math.max(box.h / 2, 1);
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return { x: box.cx, y: box.cy };
    var sx = Math.abs(dx) > 0.001 ? hw / Math.abs(dx) : 1e9;
    var sy = Math.abs(dy) > 0.001 ? hh / Math.abs(dy) : 1e9;
    var t = Math.min(sx, sy);
    return { x: box.cx + dx * t, y: box.cy + dy * t };
  }

  function relArrowPath(tipX, tipY, fromX, fromY, size) {
    var ang = Math.atan2(tipY - fromY, tipX - fromX);
    var a1 = ang - Math.PI / 6;
    var a2 = ang + Math.PI / 6;
    return 'M ' + r2(tipX) + ' ' + r2(tipY) +
      ' L ' + r2(tipX - size * Math.cos(a1)) + ' ' + r2(tipY - size * Math.sin(a1)) +
      ' L ' + r2(tipX - size * Math.cos(a2)) + ' ' + r2(tipY - size * Math.sin(a2)) + ' Z';
  }

  function collectVisibleBoxes(node, map) {
    if (!node) return;
    map[node.id] = { cx: node._x + node._w / 2, cy: node._y + node._h / 2, w: node._w, h: node._h };
    if (!node._folded && node.children) {
      for (var i = 0; i < node.children.length; i++) collectVisibleBoxes(node.children[i], map);
    }
  }

  function boundaryShapePath(shape, x, y, w, h) {
    if (shape === 'rect') {
      return 'M ' + r2(x) + ' ' + r2(y) + ' H ' + r2(x + w) + ' V ' + r2(y + h) + ' H ' + r2(x) + ' Z';
    }
    if (shape === 'ellipse') {
      var rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry;
      return 'M ' + r2(cx - rx) + ' ' + r2(cy) +
        ' A ' + r2(rx) + ' ' + r2(ry) + ' 0 1 0 ' + r2(cx + rx) + ' ' + r2(cy) +
        ' A ' + r2(rx) + ' ' + r2(ry) + ' 0 1 0 ' + r2(cx - rx) + ' ' + r2(cy) + ' Z';
    }
    if (shape === 'polygon') {
      var c = Math.min(18, w * 0.16, h * 0.16);
      return 'M ' + r2(x + c) + ' ' + r2(y) + ' L ' + r2(x + w - c) + ' ' + r2(y) +
        ' L ' + r2(x + w) + ' ' + r2(y + c) + ' L ' + r2(x + w) + ' ' + r2(y + h - c) +
        ' L ' + r2(x + w - c) + ' ' + r2(y + h) + ' L ' + r2(x + c) + ' ' + r2(y + h) +
        ' L ' + r2(x) + ' ' + r2(y + h - c) + ' L ' + r2(x) + ' ' + r2(y + c) + ' Z';
    }
    if (shape === 'cloud') {
      var pts = [];
      var nx = Math.max(3, Math.round(w / 32));
      var ny = Math.max(2, Math.round(h / 32));
      var bump = 8;
      var i, sx, sy, ex, ey, mx, my;
      pts.push('M ' + r2(x) + ' ' + r2(y));
      for (i = 0; i < nx; i++) {
        sx = x + (w * i) / nx; ex = x + (w * (i + 1)) / nx; mx = (sx + ex) / 2;
        pts.push('Q ' + r2(mx) + ' ' + r2(y - bump) + ' ' + r2(ex) + ' ' + r2(y));
      }
      for (i = 0; i < ny; i++) {
        sy = y + (h * i) / ny; ey = y + (h * (i + 1)) / ny; my = (sy + ey) / 2;
        pts.push('Q ' + r2(x + w + bump) + ' ' + r2(my) + ' ' + r2(x + w) + ' ' + r2(ey));
      }
      for (i = nx; i > 0; i--) {
        sx = x + (w * i) / nx; ex = x + (w * (i - 1)) / nx; mx = (sx + ex) / 2;
        pts.push('Q ' + r2(mx) + ' ' + r2(y + h + bump) + ' ' + r2(ex) + ' ' + r2(y + h));
      }
      for (i = ny; i > 0; i--) {
        sy = y + (h * i) / ny; ey = y + (h * (i - 1)) / ny; my = (sy + ey) / 2;
        pts.push('Q ' + r2(x - bump) + ' ' + r2(my) + ' ' + r2(x) + ' ' + r2(ey));
      }
      return pts.join(' ') + ' Z';
    }
    var r = Math.min(12, w / 2, h / 2);
    return 'M ' + r2(x + r) + ' ' + r2(y) + ' H ' + r2(x + w - r) +
      ' Q ' + r2(x + w) + ' ' + r2(y) + ' ' + r2(x + w) + ' ' + r2(y + r) +
      ' V ' + r2(y + h - r) +
      ' Q ' + r2(x + w) + ' ' + r2(y + h) + ' ' + r2(x + w - r) + ' ' + r2(y + h) +
      ' H ' + r2(x + r) +
      ' Q ' + r2(x) + ' ' + r2(y + h) + ' ' + r2(x) + ' ' + r2(y + h - r) +
      ' V ' + r2(y + r) +
      ' Q ' + r2(x) + ' ' + r2(y) + ' ' + r2(x + r) + ' ' + r2(y) + ' Z';
  }

  function renderBoundaries(boxes) {
    if (!boundsG || !BOUNDARIES.length) return;
    var theme = getTheme();
    var pad = 16;
    for (var i = 0; i < BOUNDARIES.length; i++) {
      var b = BOUNDARIES[i];
      var ids = Array.isArray(b.nodeIds) ? b.nodeIds : [];
      var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, found = 0;
      for (var j = 0; j < ids.length; j++) {
        var box = boxes[ids[j]];
        if (!box) continue;
        minX = Math.min(minX, box.cx - box.w / 2);
        minY = Math.min(minY, box.cy - box.h / 2);
        maxX = Math.max(maxX, box.cx + box.w / 2);
        maxY = Math.max(maxY, box.cy + box.h / 2);
        found++;
      }
      if (!found) continue;
      var x = minX - pad, y = minY - pad;
      var w = maxX - minX + 2 * pad, h = maxY - minY + 2 * pad;
      var col = b.color || theme.primary || '#5b6ce0';
      var dash = b.dash === 'dashed' ? '6 4' : (b.dash === 'dotted' ? '2 4' : '');
      var attrs = {
        d: boundaryShapePath(b.shape || 'roundRect', x, y, w, h),
        fill: col,
        'fill-opacity': 0.1,
        stroke: col,
        'stroke-width': 1.5
      };
      if (dash) attrs['stroke-dasharray'] = dash;
      boundsG.appendChild(svgEl('path', attrs));
      if (b.label) {
        var tw = Math.max(32, strUnits(b.label) * 7.2 + 18);
        var th = 20;
        boundsG.appendChild(svgEl('rect', {
          x: r2(x + 14),
          y: r2(y - th + 1),
          width: r2(tw),
          height: th,
          rx: 6,
          fill: col
        }));
        var bt = svgEl('text', {
          x: r2(x + 14 + tw / 2),
          y: r2(y - 5),
          'text-anchor': 'middle',
          fill: '#ffffff',
          'font-size': 11.5,
          'font-weight': 600
        });
        bt.textContent = b.label;
        boundsG.appendChild(bt);
      }
    }
  }

  function summaryBracePath(left, top, width, height, onLeft) {
    var y0 = top;
    var y1 = top + Math.max(height, 4);
    var midY = (y0 + y1) / 2;
    var halfH = (y1 - y0) / 2;
    var r = Math.min(8, halfH / 2, width * 0.45);
    var innerX = onLeft ? left + width : left;
    var spineX = onLeft ? left + width * 0.45 : left + width * 0.55;
    var tipX = onLeft ? left : left + width;
    return [
      'M ' + r2(innerX) + ' ' + r2(y0),
      'Q ' + r2(spineX) + ' ' + r2(y0) + ' ' + r2(spineX) + ' ' + r2(y0 + r),
      'L ' + r2(spineX) + ' ' + r2(midY - r),
      'Q ' + r2(spineX) + ' ' + r2(midY) + ' ' + r2(tipX) + ' ' + r2(midY),
      'Q ' + r2(spineX) + ' ' + r2(midY) + ' ' + r2(spineX) + ' ' + r2(midY + r),
      'L ' + r2(spineX) + ' ' + r2(y1 - r),
      'Q ' + r2(spineX) + ' ' + r2(y1) + ' ' + r2(innerX) + ' ' + r2(y1)
    ].join(' ');
  }

  function renderSummaries(boxes) {
    if (!summariesG || !SUMMARIES.length) return;
    var theme = getTheme();
    var rootBox = boxes[state.effectiveRoot.id];
    var rootCenterX = rootBox ? rootBox.cx : 0;
    var pad = 10, gap = 22, bw = 14;
    for (var i = 0; i < SUMMARIES.length; i++) {
      var s = SUMMARIES[i];
      var ids = Array.isArray(s.nodeIds) ? s.nodeIds : [];
      var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, found = 0;
      for (var j = 0; j < ids.length; j++) {
        var box = boxes[ids[j]];
        if (!box) continue;
        minX = Math.min(minX, box.cx - box.w / 2);
        minY = Math.min(minY, box.cy - box.h / 2);
        maxX = Math.max(maxX, box.cx + box.w / 2);
        maxY = Math.max(maxY, box.cy + box.h / 2);
        found++;
      }
      if (!found) continue;
      var onLeft = (minX + maxX) / 2 < rootCenterX;
      var y0 = minY - pad;
      var h = maxY - minY + 2 * pad;
      var bracketLeft = onLeft ? minX - gap - bw : maxX + gap;
      var col = s.color || '#27852f';
      summariesG.appendChild(svgEl('path', {
        d: summaryBracePath(bracketLeft, y0, bw, h, onLeft),
        fill: 'none',
        stroke: col,
        'stroke-width': 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      }));
      var lbl = (s.label && s.label.trim()) ? s.label.trim() : 'Summary';
      var midY = y0 + h / 2;
      var lw = Math.max(36, strUnits(lbl) * 7.2 + 16);
      var lx = onLeft ? bracketLeft - 6 - lw : bracketLeft + bw + 6;
      summariesG.appendChild(svgEl('rect', {
        x: r2(lx),
        y: r2(midY - 11),
        width: r2(lw),
        height: 22,
        rx: 8,
        fill: theme.surfaceBg,
        stroke: col,
        'stroke-width': 1
      }));
      var st = svgEl('text', {
        x: r2(lx + lw / 2),
        y: r2(midY + 4),
        'text-anchor': 'middle',
        fill: col,
        'font-size': 12,
        'font-weight': 600
      });
      st.textContent = lbl;
      summariesG.appendChild(st);
    }
  }

  function renderRelationships(boxes) {
    if (!relsG || !RELATIONSHIPS.length) return;
    var theme = getTheme();
    for (var i = 0; i < RELATIONSHIPS.length; i++) {
      var rel = RELATIONSHIPS[i];
      var sb = boxes[rel.from];
      var tb = boxes[rel.to];
      if (!sb || !tb) continue;
      var p1 = rel.c1 && Math.hypot(rel.c1.x, rel.c1.y) > 1
        ? boxEdgePoint(sb, sb.cx + rel.c1.x, sb.cy + rel.c1.y)
        : boxEdgePoint(sb, tb.cx, tb.cy);
      var p2 = rel.c2 && Math.hypot(rel.c2.x, rel.c2.y) > 1
        ? boxEdgePoint(tb, tb.cx + rel.c2.x, tb.cy + rel.c2.y)
        : boxEdgePoint(tb, sb.cx, sb.cy);
      var dx = p2.x - p1.x;
      var dy = p2.y - p1.y;
      var len = Math.hypot(dx, dy) || 1;
      var bow = typeof rel.curve === 'number' ? rel.curve : len * 0.14;
      var nx = -dy / len;
      var ny = dx / len;
      var c1x = rel.c1 ? sb.cx + rel.c1.x : p1.x + dx / 3 + nx * bow;
      var c1y = rel.c1 ? sb.cy + rel.c1.y : p1.y + dy / 3 + ny * bow;
      var c2x = rel.c2 ? tb.cx + rel.c2.x : p2.x - dx / 3 + nx * bow;
      var c2y = rel.c2 ? tb.cy + rel.c2.y : p2.y - dy / 3 + ny * bow;
      var midX = (p1.x + 3 * c1x + 3 * c2x + p2.x) / 8;
      var midY = (p1.y + 3 * c1y + 3 * c2y + p2.y) / 8;
      var col = rel.color || '#cf4d0c';
      var sw = rel.width || 1.6;
      var dash = rel.dash === 'solid' ? '' : (rel.dash === 'dotted' ? '2 4' : '6 4');
      var pathAttrs = {
        d: 'M ' + r2(p1.x) + ' ' + r2(p1.y) + ' C ' + r2(c1x) + ' ' + r2(c1y) + ' ' + r2(c2x) + ' ' + r2(c2y) + ' ' + r2(p2.x) + ' ' + r2(p2.y),
        fill: 'none',
        stroke: col,
        'stroke-width': sw,
        'stroke-linecap': 'round'
      };
      if (dash) pathAttrs['stroke-dasharray'] = dash;
      relsG.appendChild(svgEl('path', pathAttrs));
      var arrow = rel.arrow || 'to';
      var head = 6 + sw * 2;
      if (arrow === 'to' || arrow === 'both') {
        relsG.appendChild(svgEl('path', { d: relArrowPath(p2.x, p2.y, c2x, c2y, head), fill: col }));
      }
      if (arrow === 'from' || arrow === 'both') {
        relsG.appendChild(svgEl('path', { d: relArrowPath(p1.x, p1.y, c1x, c1y, head), fill: col }));
      }
      if (rel.label) {
        var lw = Math.max(28, strUnits(rel.label) * 7.5 + 14);
        var lh = 20;
        relsG.appendChild(svgEl('rect', {
          x: r2(midX - lw / 2),
          y: r2(midY - lh / 2),
          width: r2(lw),
          height: lh,
          rx: 6,
          fill: theme.surfaceBg,
          stroke: col,
          'stroke-width': 1
        }));
        var lt = svgEl('text', {
          x: r2(midX),
          y: r2(midY + 4),
          'text-anchor': 'middle',
          fill: col,
          'font-size': 11.5,
          'font-weight': 600
        });
        lt.textContent = rel.label;
        relsG.appendChild(lt);
      }
    }
  }

  function render() {
    computeLayout();
    if (boundsG) clearEl(boundsG);
    clearEl(linksG);
    clearEl(nodesG);
    clearEl(calloutsG);
    if (summariesG) clearEl(summariesG);
    if (relsG) clearEl(relsG);
    var boxes = {};
    collectVisibleBoxes(state.effectiveRoot, boxes);
    if (!state.focusedId && FLOATING.length) {
      for (var fi = 0; fi < FLOATING.length; fi++) collectVisibleBoxes(FLOATING[fi], boxes);
    }
    renderBoundaries(boxes);
    renderBranches(state.effectiveRoot, null, state.effectiveRoot.lineDash || null);
    renderNode(state.effectiveRoot);
    if (!state.focusedId && FLOATING.length) {
      var pal = getTheme().palette;
      for (var i = 0; i < FLOATING.length; i++) {
        FLOATING[i]._color = FLOATING[i].branchColor || pal[i % pal.length];
        renderBranches(FLOATING[i], FLOATING[i]._color, FLOATING[i].lineDash || null);
        renderNode(FLOATING[i]);
      }
    }
    renderSummaries(boxes);
    renderRelationships(boxes);
    updateTransform();
    updateMinimap();
    updateFocusBar();
  }

  function updateTransform() {
    rootG.setAttribute('transform', 'translate(' + state.panX + ',' + state.panY + ') scale(' + state.zoom + ')');
    if (zoomBadge) zoomBadge.textContent = Math.round(state.zoom * 100) + '%';
  }

  function safeBBox() {
    try {
      var b = rootG.getBBox();
      if (b && b.width > 0 && b.height > 0) return b;
    } catch (e) {}
    return { x: -100, y: -50, width: 200, height: 100 };
  }

  function fitView() {
    var b = safeBBox();
    var vr = viewport.getBoundingClientRect();
    if (!vr.width || !vr.height) return;
    var pad = 84;
    var z = Math.min((vr.width - pad * 2) / b.width, (vr.height - pad * 2) / b.height);
    state.zoom = Math.max(0.25, Math.min(1.4, z));
    state.panX = vr.width / 2 - (b.x + b.width / 2) * state.zoom;
    state.panY = vr.height / 2 - (b.y + b.height / 2) * state.zoom;
    updateTransform();
    updateMinimap();
  }

  function animatePan(tx, ty) {
    var sx = state.panX, sy = state.panY;
    var t0 = performance.now();
    function step(now) {
      var p = Math.min(1, (now - t0) / 220);
      var ease = 1 - Math.pow(1 - p, 3);
      state.panX = sx + (tx - sx) * ease;
      state.panY = sy + (ty - sy) * ease;
      updateTransform();
      updateMinimap();
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function centerNode(node) {
    var vr = viewport.getBoundingClientRect();
    var tx = vr.width / 2 - (node._x + node._w / 2) * state.zoom;
    var ty = vr.height / 2 - (node._y + node._h / 2) * state.zoom;
    animatePan(tx, ty);
  }

  function setZoom(next, ox, oy) {
    var z = Math.max(0.25, Math.min(4.0, next));
    var vr = viewport.getBoundingClientRect();
    var cx = typeof ox === 'number' ? ox : vr.width / 2;
    var cy = typeof oy === 'number' ? oy : vr.height / 2;
    var ratio = z / state.zoom;
    state.panX = cx - (cx - state.panX) * ratio;
    state.panY = cy - (cy - state.panY) * ratio;
    state.zoom = z;
    updateTransform();
    updateMinimap();
  }

  // Tree lookups (include floating topics)
  function allRoots() { return [ROOT].concat(FLOATING); }
  function findById(node, id) {
    if (node.id === id) return node;
    for (var i = 0; i < node.children.length; i++) {
      var f = findById(node.children[i], id);
      if (f) return f;
    }
    return null;
  }
  function findAny(id) {
    var roots = allRoots();
    for (var i = 0; i < roots.length; i++) {
      var f = findById(roots[i], id);
      if (f) return f;
    }
    return null;
  }
  function getPath(id) {
    var path = [];
    function walk(n) {
      path.push(n);
      if (n.id === id) return true;
      for (var i = 0; i < n.children.length; i++) {
        if (walk(n.children[i])) return true;
      }
      path.pop();
      return false;
    }
    var roots = allRoots();
    for (var r = 0; r < roots.length; r++) {
      if (walk(roots[r])) return path;
    }
    return [];
  }
  function unfoldAncestors(id) {
    var path = getPath(id);
    for (var i = 0; i < path.length - 1; i++) path[i]._folded = false;
  }

  // Safe DOM-based Markdown renderer (pure createElement + textContent)
  function appendInlineMd(parent, line) {
    var re = /(\\*\\*([^*]+)\\*\\*|\\*([^*]+)\\*|\`([^\`]+)\`|~~([^~]+)~~)/g;
    var last = 0, m;
    while ((m = re.exec(line)) !== null) {
      if (m.index > last) parent.appendChild(document.createTextNode(line.slice(last, m.index)));
      var el;
      if (m[2] !== undefined) { el = document.createElement('strong'); el.textContent = m[2]; }
      else if (m[3] !== undefined) { el = document.createElement('em'); el.textContent = m[3]; }
      else if (m[4] !== undefined) { el = document.createElement('code'); el.textContent = m[4]; }
      else { el = document.createElement('del'); el.textContent = m[5]; }
      parent.appendChild(el);
      last = re.lastIndex;
    }
    if (last < line.length) parent.appendChild(document.createTextNode(line.slice(last)));
  }

  function renderNoteDom(container, noteText) {
    clearEl(container);
    var blocks = String(noteText).split(/\\n\\n+/);
    for (var bi = 0; bi < blocks.length; bi++) {
      var lines = blocks[bi].split('\\n');
      var allBullets = lines.every(function (l) { return /^\\s*[-*•]\\s+/.test(l); });
      if (allBullets) {
        var ul = document.createElement('ul');
        for (var i = 0; i < lines.length; i++) {
          var li = document.createElement('li');
          appendInlineMd(li, lines[i].replace(/^\\s*[-*•]\\s+/, ''));
          ul.appendChild(li);
        }
        container.appendChild(ul);
      } else {
        var p = document.createElement('p');
        for (var j = 0; j < lines.length; j++) {
          if (j > 0) p.appendChild(document.createElement('br'));
          appendInlineMd(p, lines[j]);
        }
        container.appendChild(p);
      }
    }
  }

  // Selection + Right Inspector Drawer (opens immediately on node click)
  function selectNode(node) {
    state.selectedId = node.id;
    var gs = nodesG.querySelectorAll('.node-group');
    for (var i = 0; i < gs.length; i++) {
      gs[i].classList.toggle('selected', gs[i].getAttribute('data-id') === node.id);
    }
    openInspector(node);
  }

  function jumpToNodeId(id) {
    unfoldAncestors(id);
    if (state.focusedId && !findById(state.effectiveRoot, id)) state.focusedId = null;
    render();
    var n = findAny(id);
    if (!n) return;
    centerNode(n);
    selectNode(n);
  }

  function openInspector(node) {
    if (!inspectorDrawer) return;
    var titleEl = document.getElementById('inspector-topic-title');
    var imgEl = document.getElementById('inspector-image');
    var crumbsEl = document.getElementById('inspector-breadcrumbs');
    var notesEl = document.getElementById('inspector-notes');
    var taskEl = document.getElementById('inspector-task');
    var tagsEl = document.getElementById('inspector-labels');
    var linksEl = document.getElementById('inspector-links');
    var attsEl = document.getElementById('inspector-attachments');
    var calloutsEl = document.getElementById('inspector-callouts');
    var kidsEl = document.getElementById('inspector-children');
    var focusBtn = document.getElementById('inspector-focus-btn');

    if (titleEl) {
      var prefix = node.icons && node.icons.length ? node.icons.join(' ') + ' ' : '';
      titleEl.textContent = prefix + (node.topic || (node.image ? '' : 'Untitled'));
    }
    if (imgEl) {
      clearEl(imgEl);
      if (node.image && node.image.url && /^data:image\//i.test(node.image.url)) {
        var im = document.createElement('img');
        im.src = node.image.url;
        im.alt = '';
        im.style.maxWidth = '100%';
        im.style.borderRadius = '8px';
        im.style.display = 'block';
        imgEl.appendChild(im);
        imgEl.parentElement.style.display = 'flex';
      } else {
        imgEl.parentElement.style.display = 'none';
      }
    }
    if (crumbsEl) {
      clearEl(crumbsEl);
      var path = getPath(node.id);
      for (var i = 0; i < path.length; i++) {
        if (i > 0) crumbsEl.appendChild(document.createTextNode(' › '));
        var item = path[i];
        if (i === path.length - 1) {
          var sp = document.createElement('span');
          sp.textContent = item.topic;
          crumbsEl.appendChild(sp);
        } else {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'focus-crumb';
          btn.textContent = item.topic;
          (function (tid) { btn.addEventListener('click', function () { jumpToNodeId(tid); }); })(item.id);
          crumbsEl.appendChild(btn);
        }
      }
    }
    if (notesEl) {
      if (node.note && node.note.trim()) {
        renderNoteDom(notesEl, node.note);
        notesEl.parentElement.style.display = 'flex';
      } else {
        notesEl.parentElement.style.display = 'none';
      }
    }
    if (taskEl) {
      clearEl(taskEl);
      var tk = node.task;
      var chips = [];
      if (tk) {
        if (tk.priority) chips.push('P' + tk.priority);
        if (typeof tk.progress === 'number') chips.push(Math.round(tk.progress * 100) + '%');
        if (tk.start) chips.push('▶ ' + tk.start);
        if (tk.due) chips.push('⏰ ' + tk.due);
        if (tk.durationDays) chips.push(tk.durationDays + 'd');
        if (tk.resources && tk.resources.length) chips.push('@' + tk.resources.join(', '));
      }
      if (chips.length) {
        for (var tki = 0; tki < chips.length; tki++) {
          var tc = document.createElement('span');
          tc.className = 'task-chip';
          tc.textContent = chips[tki];
          taskEl.appendChild(tc);
        }
        taskEl.parentElement.style.display = 'flex';
      } else {
        taskEl.parentElement.style.display = 'none';
      }
    }
    if (tagsEl) {
      clearEl(tagsEl);
      if (node.tags && node.tags.length) {
        for (var ti = 0; ti < node.tags.length; ti++) {
          var tg = document.createElement('span');
          tg.className = 'tag-item';
          tg.textContent = node.tags[ti];
          tagsEl.appendChild(tg);
        }
        tagsEl.parentElement.style.display = 'flex';
      } else {
        tagsEl.parentElement.style.display = 'none';
      }
    }
    if (linksEl) {
      clearEl(linksEl);
      var safeLinks = [];
      if (node.links) {
        for (var li = 0; li < node.links.length; li++) {
          var su = safeUrl(node.links[li]);
          if (su) safeLinks.push(su);
        }
      }
      if (safeLinks.length) {
        for (var lj = 0; lj < safeLinks.length; lj++) {
          var a = document.createElement('a');
          a.className = 'inspector-link-btn';
          a.href = safeLinks[lj];
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = '🔗 ' + safeLinks[lj];
          linksEl.appendChild(a);
        }
        linksEl.parentElement.style.display = 'flex';
      } else {
        linksEl.parentElement.style.display = 'none';
      }
    }
    if (attsEl) {
      clearEl(attsEl);
      var atts = node.attachments || [];
      var shownAtts = 0;
      for (var ai = 0; ai < atts.length; ai++) {
        var att = atts[ai];
        if (!att || !att.dataUrl || !/^data:/i.test(att.dataUrl)) continue;
        var dl = document.createElement('a');
        dl.className = 'inspector-link-btn';
        dl.href = att.dataUrl;
        dl.download = att.name || 'attachment';
        var sz = att.size ? (att.size < 1024 ? att.size + ' B' : (att.size < 1048576 ? Math.round(att.size / 1024) + ' KB' : (att.size / 1048576).toFixed(1) + ' MB')) : '';
        dl.textContent = '📎 ' + (att.name || 'attachment') + (sz ? ' (' + sz + ')' : '');
        attsEl.appendChild(dl);
        shownAtts++;
      }
      attsEl.parentElement.style.display = shownAtts ? 'flex' : 'none';
    }
    if (calloutsEl) {
      clearEl(calloutsEl);
      if (node.callouts && node.callouts.length) {
        for (var ci = 0; ci < node.callouts.length; ci++) {
          var cp = document.createElement('div');
          cp.className = 'inspector-callout-pill';
          if (node.callouts[ci].color) {
            cp.style.background = node.callouts[ci].color;
            cp.style.borderColor = node.callouts[ci].color;
          }
          cp.textContent = node.callouts[ci].text || '…';
          calloutsEl.appendChild(cp);
        }
        calloutsEl.parentElement.style.display = 'flex';
      } else {
        calloutsEl.parentElement.style.display = 'none';
      }
    }
    if (kidsEl) {
      clearEl(kidsEl);
      if (node.children.length) {
        for (var ki = 0; ki < node.children.length; ki++) {
          var kb = document.createElement('button');
          kb.type = 'button';
          kb.className = 'inspector-child-btn';
          kb.textContent = '• ' + node.children[ki].topic;
          (function (cid) { kb.addEventListener('click', function () { jumpToNodeId(cid); }); })(node.children[ki].id);
          kidsEl.appendChild(kb);
        }
        kidsEl.parentElement.style.display = 'flex';
      } else {
        kidsEl.parentElement.style.display = 'none';
      }
    }
    if (focusBtn) {
      focusBtn.dataset.nodeId = node.id;
      focusBtn.style.display = node.id === ROOT.id ? 'none' : 'inline-flex';
    }
    inspectorDrawer.classList.add('open');
    if (minimapBox) minimapBox.classList.add('shifted');
  }

  function closeInspector() {
    if (inspectorDrawer) inspectorDrawer.classList.remove('open');
    if (minimapBox) minimapBox.classList.remove('shifted');
  }

  // Focus / Drill-down
  function setFocusNode(id) {
    state.focusedId = (!id || id === ROOT.id) ? null : id;
    if (state.focusedId) unfoldAncestors(state.focusedId);
    render();
    fitView();
  }

  function updateFocusBar() {
    if (!focusBar || !focusCrumbs) return;
    if (!state.focusedId) { focusBar.classList.remove('active'); return; }
    focusBar.classList.add('active');
    clearEl(focusCrumbs);
    var homeBtn = document.createElement('button');
    homeBtn.type = 'button';
    homeBtn.className = 'focus-crumb';
    homeBtn.textContent = '🏠 ' + (UI.fullMap || 'Full map');
    homeBtn.addEventListener('click', function () { setFocusNode(null); });
    focusCrumbs.appendChild(homeBtn);
    var path = getPath(state.focusedId);
    for (var i = 0; i < path.length; i++) {
      focusCrumbs.appendChild(document.createTextNode(' › '));
      var item = path[i];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'focus-crumb' + (i === path.length - 1 ? ' current' : '');
      b.textContent = item.topic;
      if (i < path.length - 1) {
        (function (tid) { b.addEventListener('click', function () { setFocusNode(tid); }); })(item.id);
      }
      focusCrumbs.appendChild(b);
    }
  }

  // Level expand / collapse
  function expandToLevel(lvl) {
    function walk(n, d) {
      n._folded = d >= lvl && n.children.length > 0;
      for (var i = 0; i < n.children.length; i++) walk(n.children[i], d + 1);
    }
    walk(state.effectiveRoot, 0);
    render();
    fitView();
  }
  function expandAll() {
    function walk(n) {
      n._folded = false;
      for (var i = 0; i < n.children.length; i++) walk(n.children[i]);
    }
    var roots = allRoots();
    for (var r = 0; r < roots.length; r++) walk(roots[r]);
    render();
    fitView();
  }

  // Instant Full-Text Search
  function runSearch(raw) {
    state.query = String(raw || '').trim().toLowerCase();
    state.matches = [];
    state.matchIndex = -1;
    if (!state.query) {
      if (searchCounter) searchCounter.textContent = '';
      render();
      return;
    }
    function walk(n) {
      var hit = (n.topic || '').toLowerCase().indexOf(state.query) !== -1;
      if (!hit && n.note && n.note.toLowerCase().indexOf(state.query) !== -1) hit = true;
      if (!hit && n.tags) {
        for (var i = 0; i < n.tags.length; i++) {
          if (n.tags[i].toLowerCase().indexOf(state.query) !== -1) { hit = true; break; }
        }
      }
      if (!hit && n.callouts) {
        for (var j = 0; j < n.callouts.length; j++) {
          if ((n.callouts[j].text || '').toLowerCase().indexOf(state.query) !== -1) { hit = true; break; }
        }
      }
      if (hit) {
        state.matches.push(n.id);
        unfoldAncestors(n.id);
      }
      for (var k = 0; k < n.children.length; k++) walk(n.children[k]);
    }
    var roots = allRoots();
    for (var r = 0; r < roots.length; r++) walk(roots[r]);
    if (state.matches.length) {
      state.matchIndex = 0;
      if (searchCounter) searchCounter.textContent = '1 / ' + state.matches.length;
      jumpToNodeId(state.matches[0]);
    } else {
      if (searchCounter) searchCounter.textContent = '0 / 0';
      render();
    }
  }
  function stepSearch(delta) {
    if (!state.matches.length) return;
    state.matchIndex = (state.matchIndex + delta + state.matches.length) % state.matches.length;
    if (searchCounter) searchCounter.textContent = (state.matchIndex + 1) + ' / ' + state.matches.length;
    jumpToNodeId(state.matches[state.matchIndex]);
  }

  // Interactive Minimap (click & drag to pan)
  function updateMinimap() {
    if (!minimapCanvas || !minimapBox || minimapBox.classList.contains('collapsed')) return;
    var ctx = minimapCanvas.getContext('2d');
    if (!ctx) return;
    var w = minimapCanvas.width = minimapCanvas.offsetWidth || 216;
    var h = minimapCanvas.height = minimapCanvas.offsetHeight || 120;
    ctx.clearRect(0, 0, w, h);
    var b = safeBBox();
    var scale = Math.min((w - 18) / b.width, (h - 18) / b.height);
    var offX = (w - b.width * scale) / 2 - b.x * scale;
    var offY = (h - b.height * scale) / 2 - b.y * scale;
    state.minimapScale = scale;
    state.minimapOffX = offX;
    state.minimapOffY = offY;
    var theme = getTheme();
    function draw(n) {
      ctx.fillStyle = n._relDepth === 0 ? theme.primary : (n._color || theme.muted);
      ctx.fillRect(n._x * scale + offX, n._y * scale + offY, Math.max(3, n._w * scale), Math.max(2, n._h * scale));
      if (!n._folded) for (var i = 0; i < n.children.length; i++) draw(n.children[i]);
    }
    draw(state.effectiveRoot);
    if (minimapRect) {
      var vr = viewport.getBoundingClientRect();
      var vx = (-state.panX / state.zoom) * scale + offX;
      var vy = (-state.panY / state.zoom) * scale + offY;
      var vw = (vr.width / state.zoom) * scale;
      var vh = (vr.height / state.zoom) * scale;
      minimapRect.style.left = Math.max(0, Math.min(w - 10, vx)) + 'px';
      minimapRect.style.top = Math.max(0, Math.min(h - 10, vy)) + 'px';
      minimapRect.style.width = Math.max(12, Math.min(w, vw)) + 'px';
      minimapRect.style.height = Math.max(10, Math.min(h, vh)) + 'px';
    }
  }

  function panFromMinimapEvent(e) {
    if (!minimapBody) return;
    var r = minimapBody.getBoundingClientRect();
    var mx = e.clientX - r.left;
    var my = e.clientY - r.top;
    var worldX = (mx - state.minimapOffX) / state.minimapScale;
    var worldY = (my - state.minimapOffY) / state.minimapScale;
    var vr = viewport.getBoundingClientRect();
    state.panX = vr.width / 2 - worldX * state.zoom;
    state.panY = vr.height / 2 - worldY * state.zoom;
    updateTransform();
    updateMinimap();
  }

  // Theme & Layout switchers
  function syncMenuMarks() {
    var lBtns = document.querySelectorAll('[data-layout]');
    for (var i = 0; i < lBtns.length; i++) {
      lBtns[i].classList.toggle('current', lBtns[i].getAttribute('data-layout') === state.layout);
    }
    var cBtns = document.querySelectorAll('[data-connector]');
    for (var j = 0; j < cBtns.length; j++) {
      cBtns[j].classList.toggle('current', cBtns[j].getAttribute('data-connector') === state.connectorStyle);
    }
    var tBtns = document.querySelectorAll('[data-theme-choice]');
    for (var k = 0; k < tBtns.length; k++) {
      tBtns[k].classList.toggle('current', tBtns[k].getAttribute('data-theme-choice') === state.theme);
    }
  }
  function setTheme(name) {
    document.body.classList.remove('theme-mindmanager', 'theme-dark', 'theme-light', 'theme-warm');
    var bs = document.body.style;
    if (name === 'editor' && THEMES.editor) {
      var et = THEMES.editor;
      document.body.classList.add(et.dark ? 'theme-dark' : 'theme-light');
      bs.setProperty('--canvas-bg', et.canvasBg);
      bs.setProperty('--bg-color', et.canvasBg);
      bs.setProperty('--primary-color', et.primary);
      bs.setProperty('--primary-light', et.primaryLight);
    } else {
      document.body.classList.add('theme-' + name);
      bs.removeProperty('--canvas-bg');
      bs.removeProperty('--bg-color');
      bs.removeProperty('--primary-color');
      bs.removeProperty('--primary-light');
    }
    state.theme = name;
    syncMenuMarks();
    render();
  }
  function setLayout(name) {
    state.layout = name;
    syncMenuMarks();
    render();
    fitView();
  }
  function setConnectorStyle(name) {
    state.connectorStyle = name;
    syncMenuMarks();
    render();
  }
  function toggleOutline(force) {
    state.outlineOpen = typeof force === 'boolean' ? force : !state.outlineOpen;
    if (outlineView) outlineView.classList.toggle('active', state.outlineOpen);
    if (outlineToggleBtn) outlineToggleBtn.classList.toggle('active', state.outlineOpen);
  }

  // Built-in Export helpers (PNG, SVG, Copy Markdown)
  function cloneCleanSvg() {
    var b = safeBBox();
    var pad = 48;
    var w = Math.ceil(b.width + pad * 2);
    var h = Math.ceil(b.height + pad * 2);
    var out = svgEl('svg', { xmlns: SVG_NS, width: w, height: h, viewBox: '0 0 ' + w + ' ' + h });
    out.appendChild(svgEl('rect', { width: w, height: h, fill: getTheme().canvasBg }));
    var g = rootG.cloneNode(true);
    g.setAttribute('transform', 'translate(' + (-b.x + pad) + ',' + (-b.y + pad) + ') scale(1)');
    out.appendChild(g);
    return { svg: out, width: w, height: h };
  }

  function triggerDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportSvgFile() {
    var res = cloneCleanSvg();
    var xml = new XMLSerializer().serializeToString(res.svg);
    triggerDownload(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }), (DATA.title || 'mindmap') + '.svg');
  }

  function exportPngFile() {
    var res = cloneCleanSvg();
    var xml = new XMLSerializer().serializeToString(res.svg);
    var blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var img = new Image();
    img.onload = function () {
      var scale = 2;
      var canvas = document.createElement('canvas');
      canvas.width = res.width * scale;
      canvas.height = res.height * scale;
      var ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(function (png) {
          if (png) triggerDownload(png, (DATA.title || 'mindmap') + '.png');
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  function toMarkdownText() {
    var lines = [];
    function walk(n, depth) {
      var indent = '';
      for (var i = 0; i < Math.max(0, depth - 1); i++) indent += '  ';
      lines.push(depth === 0 ? '# ' + n.topic : indent + '- ' + n.topic);
      if (n.note && n.note.trim()) lines.push(indent + '  > ' + n.note.trim().replace(/\\n/g, ' '));
      for (var k = 0; k < n.children.length; k++) walk(n.children[k], depth + 1);
    }
    walk(ROOT, 0);
    return lines.join('\\n');
  }

  function copyMarkdown() {
    var md = toMarkdownText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(md).then(function () {
        showToast(UI.markdownCopied || 'Markdown copied.');
      }).catch(function () { fallbackCopy(md); });
    } else {
      fallbackCopy(md);
    }
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showToast(UI.markdownCopied || 'Markdown copied.'); } catch (e) {}
    ta.remove();
  }

  // Dropdown menus
  function closeMenus() {
    var ms = document.querySelectorAll('.menu-dropdown');
    for (var i = 0; i < ms.length; i++) ms[i].classList.remove('active');
  }
  function wireMenu(btnId, menuId) {
    var btn = document.getElementById(btnId);
    var menu = document.getElementById(menuId);
    if (!btn || !menu) return;
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = menu.classList.contains('active');
      closeMenus();
      if (!open) menu.classList.add('active');
    });
  }
  wireMenu('btn-layout-menu', 'layout-menu');
  wireMenu('btn-theme-menu', 'theme-menu');
  wireMenu('btn-export-menu', 'export-menu');
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('.menu-wrap')) closeMenus();
  });

  // Wire controls via addEventListener (zero inline onclick)
  function onClick(id, fn) {
    var el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
  }
  onClick('btn-l1', function () { expandToLevel(1); });
  onClick('btn-l2', function () { expandToLevel(2); });
  onClick('btn-l3', function () { expandToLevel(3); });
  onClick('btn-expand-all', expandAll);
  onClick('btn-search-prev', function () { stepSearch(-1); });
  onClick('btn-search-next', function () { stepSearch(1); });
  onClick('btn-toggle-outline', function () { toggleOutline(); });
  onClick('btn-close-outline', function () { toggleOutline(false); });
  onClick('btn-exit-focus', function () { setFocusNode(null); });
  onClick('btn-zoom-out', function () { setZoom(state.zoom / 1.2); });
  onClick('btn-zoom-in', function () { setZoom(state.zoom * 1.2); });
  onClick('btn-fit', fitView);
  onClick('btn-center', function () { centerNode(state.effectiveRoot); });
  onClick('btn-minimap', function () { if (minimapBox) { minimapBox.classList.toggle('collapsed'); updateMinimap(); } });
  onClick('btn-minimap-close', function () { if (minimapBox) minimapBox.classList.add('collapsed'); });
  onClick('btn-inspector-close', closeInspector);
  onClick('inspector-focus-btn', function () {
    var btn = document.getElementById('inspector-focus-btn');
    if (btn && btn.dataset.nodeId) setFocusNode(btn.dataset.nodeId);
  });
  onClick('btn-export-png', function () { closeMenus(); exportPngFile(); });
  onClick('btn-export-svg', function () { closeMenus(); exportSvgFile(); });
  onClick('btn-copy-md', function () { closeMenus(); copyMarkdown(); });

  var layoutBtns = document.querySelectorAll('[data-layout]');
  for (var lb = 0; lb < layoutBtns.length; lb++) {
    layoutBtns[lb].addEventListener('click', function () { setLayout(this.getAttribute('data-layout')); closeMenus(); });
  }
  var connBtns = document.querySelectorAll('[data-connector]');
  for (var cb = 0; cb < connBtns.length; cb++) {
    connBtns[cb].addEventListener('click', function () { setConnectorStyle(this.getAttribute('data-connector')); closeMenus(); });
  }
  var themeBtns = document.querySelectorAll('[data-theme-choice]');
  for (var tb = 0; tb < themeBtns.length; tb++) {
    themeBtns[tb].addEventListener('click', function () { setTheme(this.getAttribute('data-theme-choice')); closeMenus(); });
  }

  // Semantic outline tree interaction (collapse toggle + jump to canvas node)
  var treeEl = document.getElementById('tree');
  if (treeEl) {
    treeEl.addEventListener('click', function (e) {
      var target = e.target;
      var li = target && target.closest ? target.closest('li.node') : null;
      if (!li) return;
      if (target.classList.contains('toggle')) {
        li.classList.toggle('collapsed');
      } else if (target.classList.contains('topic')) {
        var nid = li.getAttribute('data-id');
        if (nid) { toggleOutline(false); jumpToNodeId(nid); }
      }
    });
  }

  // Pan & zoom pointer interactions
  viewport.addEventListener('mousedown', function (e) {
    if (e.target.closest && (e.target.closest('.node-group') || e.target.closest('.expander-group'))) return;
    state.dragging = true;
    state.dragX = e.clientX - state.panX;
    state.dragY = e.clientY - state.panY;
    viewport.classList.add('dragging');
  });
  window.addEventListener('mousemove', function (e) {
    if (state.dragging) {
      state.panX = e.clientX - state.dragX;
      state.panY = e.clientY - state.dragY;
      updateTransform();
      updateMinimap();
    } else if (state.minimapDragging) {
      panFromMinimapEvent(e);
    }
  });
  window.addEventListener('mouseup', function () {
    state.dragging = false;
    state.minimapDragging = false;
    viewport.classList.remove('dragging');
  });
  viewport.addEventListener('dblclick', function (e) {
    if (e.target.closest && e.target.closest('.node-group')) return;
    fitView();
  });
  viewport.addEventListener('wheel', function (e) {
    e.preventDefault();
    var factor = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(state.zoom * factor, e.clientX, e.clientY);
  }, { passive: false });

  if (minimapBody) {
    minimapBody.addEventListener('mousedown', function (e) {
      e.preventDefault();
      state.minimapDragging = true;
      panFromMinimapEvent(e);
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', function () { runSearch(searchInput.value); });
    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); stepSearch(e.shiftKey ? -1 : 1); }
      else if (e.key === 'Escape') { searchInput.value = ''; runSearch(''); searchInput.blur(); }
    });
  }

  window.addEventListener('keydown', function (e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      if (searchInput) { searchInput.focus(); searchInput.select(); }
    } else if (e.key === 'Escape') {
      closeInspector();
      if (state.outlineOpen) toggleOutline(false);
    } else if (e.key === '+' || e.key === '=') {
      setZoom(state.zoom * 1.2);
    } else if (e.key === '-') {
      setZoom(state.zoom / 1.2);
    } else if (e.key === '0') {
      state.zoom = 1;
      centerNode(state.effectiveRoot);
    }
  });
  window.addEventListener('resize', updateMinimap);

  // Initial render
  setTheme(state.theme);
  setTimeout(fitView, 40);
})();
`;
