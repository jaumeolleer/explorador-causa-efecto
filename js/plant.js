(function () {
    "use strict";

    var U = window.CE_U;
    var FOCUS = window.CE_FOCUS;
    var WORD = { close: "cierra", stop: "para", inhibit: "inhibe el arranque", open: "abre", alarm: "alarma", cause: "causa" };
    var LAYERS = ["spot", "pipes", "lines", "rings", "glyphs", "chips", "hits"];
    var R = 9.5;
    // Icons are drawn around (0,0) in a 12 x 12 box; "st" = stroked, "fl" = filled.
    var ICON = {
        close: { d: "M-3.6,-3.6 L3.6,3.6 M3.6,-3.6 L-3.6,3.6", mode: "st" },
        stop: { d: "M-3.4,-3.4 L3.4,-3.4 L3.4,3.4 L-3.4,3.4 Z", mode: "fl" },
        inhibit: { d: "M-3.6,0 A3.6,3.6 0 1 0 3.6,0 A3.6,3.6 0 1 0 -3.6,0 Z", mode: "st" },
        open: { d: "M-3.6,3.6 L3.6,-3.6 M-1,-3.6 L3.6,-3.6 L3.6,1", mode: "st" },
        alarm: { d: "M0,-5 C-3,-5 -4,-3 -4,0 L-4,2 L-5,3.5 L5,3.5 L4,2 L4,0 C4,-3 3,-5 0,-5 Z M-1.6,4.4 A1.6,1.6 0 0 0 1.6,4.4 Z", mode: "fl" }
    };

    function make(ns, name, attrs, text) {
        var node = document.createElementNS(ns, name);
        var keys = Object.keys(attrs || {});
        var i;
        for (i = 0; i < keys.length; i += 1) {
            node.setAttribute(keys[i], String(attrs[keys[i]]));
        }
        if (text !== undefined) {
            node.textContent = text;
        }
        return node;
    }

    function pathOf(pts) {
        return "M" + pts.map(function (p) { return p[0] + "," + p[1]; }).join(" L");
    }

    function build(host, D, G, flow, hooks) {
        var refs = { D: D, G: G, flow: flow, host: host, hooks: hooks, sheets: {}, tabs: {}, info: {}, current: 1, user: false, key: null, view: null };
        var nodeOf = {};
        G.nodes.forEach(function (n) {
            if (n.tag) {
                nodeOf[n.tag] = n;
            }
        });
        D.tags.forEach(function (t) {
            var n = nodeOf[t.tag];
            refs.info[t.tag] = {
                tag: t.tag, sheet: t.sheet, bbox: t.bbox, kind: t.kind,
                c: n ? n.c : [(t.bbox[0] + t.bbox[2]) / 2, (t.bbox[1] + t.bbox[3]) / 2], orient: n ? n.orient : null
            };
        });
        D.sheets.forEach(function (sheet) {
            var wrap = host.sheets.querySelector('[data-sheet="' + sheet.n + '"]');
            var ov = wrap.querySelector("svg");
            var ns = ov.namespaceURI;
            var rec = { wrap: wrap, ov: ov, ns: ns, g: {}, clip: make(ns, "clipPath", { id: "spot-" + sheet.n }) };
            var tab = U.button("", "Hoja " + sheet.n, function () {
                refs.user = true;
                show(refs, sheet.n);
            });
            var defs = make(ns, "defs");
            tab.setAttribute("role", "tab");
            defs.appendChild(rec.clip);
            ov.appendChild(defs);
            LAYERS.forEach(function (name) {
                rec.g[name] = make(ns, "g", { "class": "l-" + name });
                ov.appendChild(rec.g[name]);
            });
            rec.spot = make(ns, "image", { "class": "spot", width: sheet.w, height: sheet.h, "clip-path": "url(#spot-" + sheet.n + ")" });
            rec.spot.setAttribute("href", sheet.file);
            rec.g.spot.appendChild(rec.spot);
            D.tags.filter(function (t) { return t.sheet === sheet.n; }).forEach(function (t) {
                var r = make(ns, "rect", {
                    x: t.bbox[0] - 3, y: t.bbox[1] - 3, width: t.bbox[2] - t.bbox[0] + 6, height: t.bbox[3] - t.bbox[1] + 6,
                    "class": "tg", "data-tag": t.tag
                });
                r.addEventListener("click", function () { hooks.onPick(t.tag); });
                rec.g.hits.appendChild(r);
            });
            refs.sheets[sheet.n] = rec;
            refs.tabs[sheet.n] = tab;
            host.tabs.appendChild(tab);
        });
        show(refs, 1);
        return refs;
    }

    function show(refs, n) {
        refs.current = n;
        Object.keys(refs.sheets).forEach(function (k) {
            refs.sheets[k].wrap.classList.toggle("off", Number(k) !== n);
            refs.tabs[k].setAttribute("aria-selected", Number(k) === n ? "true" : "false");
        });
    }

    function describe(refs, view) {
        var D = refs.D;
        var sel = view.sel;
        var m = { spot: [], rings: [], chips: [], glyphs: [], lit: [], dark: [] };
        var seen = {};
        var eff;
        var cons;
        function mark(tag, role) {
            if (refs.info[tag] && !seen[tag]) {
                seen[tag] = true;
                m.spot.push(tag);
                m.rings.push({ tag: tag, role: role });
            }
        }
        if (!sel) {
            return m;
        }
        if (sel.kind === "cause") {
            mark(sel.tag, "cause");
            eff = FOCUS.effectsOf(D, sel.tag);
            FOCUS.KINDS.forEach(function (kind) {
                eff.groups[kind].forEach(function (tag) {
                    mark(tag, "effect");
                    m.chips.push({ tag: tag, kind: kind, pending: false, n: 0 });
                });
            });
            eff.pending.forEach(function (p) {
                mark(p.tag, "pend");
                m.chips.push({ tag: p.tag, kind: p.kind, pending: true, n: 0 });
            });
            if (view.trip) {
                cons = refs.flow.consequences(D, refs.G, sel.tag);
                cons.close.forEach(function (tag) { m.glyphs.push({ tag: tag, kind: "close" }); });
                cons.stop.forEach(function (tag) { m.glyphs.push({ tag: tag, kind: "stop" }); });
                m.lit = cons.lit;
                m.dark = cons.dark;
            }
        } else {
            mark(sel.tag, "effect");
            FOCUS.causesOf(D, sel.tag).forEach(function (c) {
                mark(c.tag, c.role === "pending" ? "pend" : "cause");
                m.chips.push({ tag: c.tag, kind: "cause", pending: c.role === "pending", n: c.n });
            });
        }
        return m;
    }

    function drawChip(rec, refs, ch, placed, view) {
        var info = refs.info[ch.tag];
        var x = info.bbox[2] + 2;
        var y = info.bbox[1] - 2;
        var g;
        var pop;
        var icon;
        var guard = 0;
        var sel = view.sel;
        function crowded() {
            return placed.some(function (p) { return Math.hypot(p[0] - x, p[1] - y) < 2 * R - 1; });
        }
        while (crowded() && guard < 8) {
            y += 2 * R - 2;
            guard += 1;
        }
        placed.push([x, y]);
        g = make(rec.ns, "g", {
            "class": "chip k-" + ch.kind + (ch.pending ? " pend" : "") + (view.group && view.group !== ch.kind ? " mute" : ""),
            "data-tag": ch.tag, "data-kind": ch.kind, transform: "translate(" + x + "," + y + ")"
        });
        if (ch.n) {
            g.setAttribute("data-n", ch.n);
        }
        pop = make(rec.ns, "g", { "class": "pop s1" });
        pop.appendChild(make(rec.ns, "circle", { "class": "bg", r: R }));
        if (ch.n) {
            pop.appendChild(make(rec.ns, "text", { "class": "num", x: 0, y: 3.8, "text-anchor": "middle" }, ch.n));
        } else {
            icon = ICON[ch.kind];
            pop.appendChild(make(rec.ns, "path", { "class": "ic " + icon.mode, d: icon.d }));
        }
        if (ch.pending) {
            pop.appendChild(make(rec.ns, "text", { "class": "q", x: R - 1, y: -R + 3, "text-anchor": "middle" }, "?"));
        }
        g.appendChild(pop);
        if (ch.n) {
            g.appendChild(make(rec.ns, "text", { "class": "tagl", x: 0, y: -R - 3, "text-anchor": "middle" }, ch.tag));
        }
        g.addEventListener("mouseenter", function () {
            if (sel) {
                refs.hooks.onHover(sel.kind === "cause" ? { from: sel.tag, to: ch.tag, pending: ch.pending } : { from: ch.tag, to: sel.tag, pending: ch.pending });
            }
        });
        g.addEventListener("mouseleave", function () { refs.hooks.onHover(null); });
        rec.g.chips.appendChild(g);
    }

    function drawGlyph(rec, refs, g) {
        var info = refs.info[g.tag];
        var x = info.c[0];
        var y = info.c[1];
        var v = info.orient === "v";
        var pts;
        if (g.kind === "close" && info.kind === "valve") {
            pts = v ? [[x - 6, y - 9], [x + 6, y + 9], [x + 6, y - 9], [x - 6, y + 9]] : [[x - 9, y - 6], [x + 9, y + 6], [x + 9, y - 6], [x - 9, y + 6]];
            rec.g.glyphs.appendChild(make(rec.ns, "path", { "class": "gl gl-close s2", "data-tag": g.tag, d: pathOf(pts) + " Z" }));
        } else {
            rec.g.glyphs.appendChild(make(rec.ns, "circle", { "class": "gl gl-stop s2", "data-tag": g.tag, cx: x, cy: y, r: 17 }));
        }
    }

    // One curved line, only for the item the person points at (never one line per link).
    function drawHover(refs, hover) {
        var a;
        var b;
        var rec;
        var len;
        var ux;
        var uy;
        var p;
        var q;
        var c;
        var tip = 7;
        var cls;
        Object.keys(refs.sheets).forEach(function (n) { U.clear(refs.sheets[n].g.lines); });
        refs.hover = hover || null;
        if (!hover || !refs.info[hover.from] || !refs.info[hover.to] || refs.info[hover.from].sheet !== refs.info[hover.to].sheet) {
            return false;
        }
        a = refs.info[hover.from].c;
        b = refs.info[hover.to].c;
        rec = refs.sheets[refs.info[hover.from].sheet];
        len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        ux = (b[0] - a[0]) / len;
        uy = (b[1] - a[1]) / len;
        p = [a[0] + ux * 13, a[1] + uy * 13];
        q = [b[0] - ux * 15, b[1] - uy * 15];
        c = [(p[0] + q[0]) / 2 - uy * len * 0.12, (p[1] + q[1]) / 2 + ux * len * 0.12];
        cls = hover.pending ? "il pend" : "il";
        rec.g.lines.appendChild(make(rec.ns, "path", { "class": cls, "data-from": hover.from, "data-to": hover.to, d: "M" + p[0] + "," + p[1] + " Q" + c[0] + "," + c[1] + " " + q[0] + "," + q[1] }));
        ux = q[0] - c[0];
        uy = q[1] - c[1];
        len = Math.hypot(ux, uy) || 1;
        ux /= len;
        uy /= len;
        rec.g.lines.appendChild(make(rec.ns, "path", {
            "class": cls + " head",
            d: pathOf([q, [q[0] - ux * tip - uy * tip * 0.5, q[1] - uy * tip + ux * tip * 0.5], [q[0] - ux * tip + uy * tip * 0.5, q[1] - uy * tip - ux * tip * 0.5]]) + " Z"
        }));
        return true;
    }

    function update(refs, view) {
        var m = describe(refs, view);
        var per = { 1: 0, 2: 0 };
        var lost = { 1: 0, 2: 0 };
        var phase = view.t ? (view.t / 60) % 28 : 0;
        var edges = {};
        var placed = { 1: [], 2: [] };
        var key = (view.sel ? view.sel.kind + ":" + view.sel.tag : "") + (view.trip ? "!" : "") + (view.group || "");
        var kindsOn = {};
        var best;
        var scoreKind = { 1: 0, 2: 0 };
        refs.view = view;
        refs.G.edges.forEach(function (e) { edges[e.id] = e; });
        Object.keys(refs.sheets).forEach(function (n) {
            var rec = refs.sheets[n];
            LAYERS.forEach(function (name) {
                if (name !== "hits" && name !== "spot") {
                    U.clear(rec.g[name]);
                }
            });
            U.clear(rec.clip);
            rec.wrap.classList.toggle("focus", !!view.sel);
            rec.wrap.classList.toggle("play", !!view.play);
        });
        m.spot.forEach(function (tag) {
            var info = refs.info[tag];
            var b = info.bbox;
            refs.sheets[info.sheet].clip.appendChild(make(refs.sheets[info.sheet].ns, "rect", { x: b[0] - 5, y: b[1] - 5, width: b[2] - b[0] + 10, height: b[3] - b[1] + 10 }));
        });
        m.lit.forEach(function (id) {
            var e = edges[id];
            if (e && e.pts.length && refs.sheets[e.sheet]) {
                refs.sheets[e.sheet].g.pipes.appendChild(make(refs.sheets[e.sheet].ns, "path", {
                    "class": "pipe-lit", "data-edge": id, d: pathOf(e.pts), "stroke-dashoffset": view.demo ? -phase : 0
                }));
            }
        });
        m.dark.forEach(function (id) {
            var e = edges[id];
            if (e && e.pts.length && refs.sheets[e.sheet]) {
                refs.sheets[e.sheet].g.pipes.appendChild(make(refs.sheets[e.sheet].ns, "path", { "class": "pipe-dark s3", "data-edge": id, d: pathOf(e.pts) }));
                lost[e.sheet] += 1;
                per[e.sheet] += 1;
            }
        });
        m.rings.forEach(function (r) {
            var info = refs.info[r.tag];
            var b = info.bbox;
            refs.sheets[info.sheet].g.rings.appendChild(make(refs.sheets[info.sheet].ns, "rect", {
                "class": "ring r-" + r.role, "data-tag": r.tag, x: b[0] - 4, y: b[1] - 4, width: b[2] - b[0] + 8, height: b[3] - b[1] + 8, rx: 4
            }));
            per[info.sheet] += 1;
        });
        m.glyphs.forEach(function (g) {
            if (refs.info[g.tag]) {
                drawGlyph(refs.sheets[refs.info[g.tag].sheet], refs, g);
            }
        });
        m.chips.forEach(function (ch) {
            var info = refs.info[ch.tag];
            drawChip(refs.sheets[info.sheet], refs, ch, placed[info.sheet], view);
            kindsOn[ch.kind] = true;
            if (view.group === ch.kind) {
                scoreKind[info.sheet] += 1;
            }
        });
        Object.keys(refs.tabs).forEach(function (n) {
            refs.tabs[n].textContent = "Hoja " + n + (per[n] ? " · " + per[n] : "");
        });
        if (refs.key !== key) {
            refs.key = key;
            refs.user = false;
        }
        if (!refs.user && (per[1] || per[2])) {
            best = view.group && (scoreKind[1] || scoreKind[2]) ? (scoreKind[2] > scoreKind[1] ? 2 : 1) : (per[2] > per[1] ? 2 : 1);
            show(refs, best);
        }
        U.clear(refs.host.notes);
        if (!view.sel) {
            refs.host.notes.textContent = "Pulsa un objeto o un instrumento de la planta, o elige una causa o un efecto en la matriz.";
        } else if (per[refs.current === 1 ? 2 : 1]) {
            refs.host.notes.textContent = "También hay objetos implicados en la hoja " + (refs.current === 1 ? 2 : 1) + ".";
        }
        drawHover(refs, view.hover);
        return { per: per, lost: lost, chips: m.chips.length, kinds: kindsOn, tags: m.rings.map(function (r) { return r.tag; }) };
    }

    // One-line legend of the icons used on the drawing.
    function legend(refs, el) {
        var ns = refs.sheets[1].ns;
        U.clear(el);
        ["close", "stop", "inhibit", "open", "alarm"].forEach(function (kind) {
            var li = U.el("li", "lg k-" + kind);
            var svg = make(ns, "svg", { viewBox: "-11 -11 22 22", width: 22, height: 22, "aria-hidden": "true" });
            var icon = ICON[kind];
            svg.appendChild(make(ns, "circle", { "class": "bg", r: R }));
            svg.appendChild(make(ns, "path", { "class": "ic " + icon.mode, d: icon.d }));
            li.appendChild(svg);
            li.appendChild(document.createTextNode(" " + WORD[kind]));
            el.appendChild(li);
        });
    }

    window.CE_PLANT = { build: build, update: update, show: show, drawHover: drawHover, legend: legend, WORD: WORD };
}());
