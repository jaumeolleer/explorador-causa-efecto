/* Cine mode renderer (?demo=1&cine=1&t=<ms>): draws one frame of the clip from cine.js, a pure function of t.
   Full-bleed 16:9 screen: the matrix with the chosen cause, then the plant sheets under a slow camera, the blocked paths spreading. */
(function () {
    "use strict";

    var params = new URLSearchParams(window.location.search);
    if (params.get("demo") !== "1" || params.get("cine") !== "1" || !window.CE_CINE) {
        return;
    }

    var D = window.TOOL_DATA;
    var G = window.PLANT_GRAPH;
    var C = window.CE_CINE;
    var F = window.CE_FLOW;
    var NS = document.querySelector("svg").namespaceURI;
    var ICON = {
        close: { d: "M-3.6,-3.6 L3.6,3.6 M3.6,-3.6 L-3.6,3.6", mode: "st" },
        stop: { d: "M-3.4,-3.4 L3.4,-3.4 L3.4,3.4 L-3.4,3.4 Z", mode: "fl" },
        inhibit: { d: "M-3.6,0 A3.6,3.6 0 1 0 3.6,0 A3.6,3.6 0 1 0 -3.6,0 Z", mode: "st" },
        open: { d: "M-3.6,3.6 L3.6,-3.6 M-1,-3.6 L3.6,-3.6 L3.6,1", mode: "st" },
        alarm: { d: "M0,-5 C-3,-5 -4,-3 -4,0 L-4,2 L-5,3.5 L5,3.5 L4,2 L4,0 C4,-3 3,-5 0,-5 Z M-1.6,4.4 A1.6,1.6 0 0 0 1.6,4.4 Z", mode: "fl" }
    };
    var WORD = { close: "cierra", stop: "para", inhibit: "inhibe", open: "abre", alarm: "alarma" };
    var COLOR = { violet: "#b690ff", red: "#ff6b6b", pink: "#ff7ac6" };
    var aspect = 16 / 9;   // fixed 16:9 stage: the layout viewport is not final when the script runs in a headless capture
    var geo = C.makeGeo(D, G, aspect, F);
    var plan = C.matrixPlan(D);
    var sheets = D.sheets;
    var pending = D.links.filter(function (l) { return l.review === "pending"; }).length;
    var root;
    var mat;
    var world;
    var layers = {};
    var hud = {};

    function mk(name, attrs, parent, text) {
        var node = document.createElementNS(NS, name);
        Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, String(attrs[k])); });
        if (text !== undefined) { node.textContent = text; }
        if (parent) { parent.appendChild(node); }
        return node;
    }

    function h(tag, cls, text, parent) {
        var node = document.createElement(tag);
        if (cls) { node.className = cls; }
        if (text !== undefined && text !== null) { node.textContent = text; }
        if (parent) { parent.appendChild(node); }
        return node;
    }

    function clear(node) {
        while (node.firstChild) { node.removeChild(node.firstChild); }
    }

    function pathOf(pts) {
        return "M" + pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" L");
    }

    function pathsOf(list) {
        return list.filter(function (pts) { return pts.length > 1; }).map(pathOf).join(" ");
    }

    function center(tag) {
        var b = C.worldBox(geo.tagBy[tag]);
        return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    }

    function targets() {
        var list = [];
        ["close", "stop", "inhibit", "open", "alarm"].forEach(function (kind) {
            geo.cons[kind].forEach(function (tag) { if (geo.tagBy[tag]) { list.push({ tag: tag, kind: kind }); } });
        });
        return list;
    }

    // ------------------------------------------------------------------ build
    function build() {
        var screen = h("div", null, null, document.body);
        var defs;
        screen.id = "cine";
        root = h("div", "cn-stage", null, screen);
        mat = mk("svg", { id: "cn-mat", viewBox: "0 0 1120 630", preserveAspectRatio: "xMidYMid slice" });
        root.appendChild(mat);
        world = mk("svg", { id: "cn-world", viewBox: "0 0 100 100", preserveAspectRatio: "xMidYMid slice" });
        root.appendChild(world);
        defs = mk("defs", {}, world);
        layers.clip = mk("clipPath", { id: "cn-spot" }, defs);
        sheets.forEach(function (s) {
            var x = C.offset(s.n);
            mk("image", { "class": "cn-sheet", href: s.file, x: x, y: 0, width: s.w, height: s.h }, world);
            mk("text", { x: x + 62, y: 78, "class": "cn-sheetname" }, world, "HOJA " + s.n);
        });
        layers.spot = mk("image", { "class": "cn-spot", href: sheets[0].file, x: 0, y: 0, width: sheets[0].w, height: sheets[0].h, "clip-path": "url(#cn-spot)" }, world);
        ["pipes", "arcs", "rings", "icons", "labels"].forEach(function (n) { layers[n] = mk("g", { "class": "cn-l-" + n }, world); });
        hud.tag = h("div", "cn-tag", "Ejemplo sintético · datos inventados", root);
        hud.cap = h("div", "cn-cap", null, root);
        hud.main = h("div", "cn-main", null, hud.cap);
        hud.sub = h("div", "cn-sub", null, hud.cap);
        hud.end = h("div", "cn-end", null, root);
        h("p", "cn-end-1", "Una matriz sintética, leída con IA fuera del navegador, comprobada con reglas fijas y revisada a mano.", hud.end);
        h("p", "cn-end-2", "Lógica candidata, no protección validada.", hud.end);
        h("p", "cn-end-3", "Ejemplo sintético. En una planta real, contrasta siempre con la documentación aprobada. Nunca para pruebas de disparo, puenteos ni consignaciones.", hud.end);
        hud.prog = h("div", "cn-prog", null, root);
    }

    // ------------------------------------------------------------------ matrix scene
    var GX = 262;
    var GY = 106;
    var CW = 33;
    var CH = 16.8;

    function drawMatrix(t) {
        var targetsSet = {};
        var rowIdx = -1;
        var shown = C.matrixShown(plan, t);
        var ra = C.rowAlpha(t);
        var i;
        clear(mat);
        mk("text", { x: 34, y: 205, "class": "cn-mtitle" }, mat, "Matriz de");
        mk("text", { x: 34, y: 233, "class": "cn-mtitle" }, mat, "causa-efecto");
        mk("text", { x: 34, y: 262, "class": "cn-msub" }, mat, "filas: causas");
        mk("text", { x: 34, y: 282, "class": "cn-msub" }, mat, "columnas: efectos");
        D.causes.forEach(function (c, r) { if (c.tag === geo.cause) { rowIdx = r; } });
        targets().forEach(function (x) { targetsSet[x.tag] = true; });
        D.effects.forEach(function (e, c) {
            var on = ra > 0 && targetsSet[e.tag];
            if (on) {
                mk("rect", { x: GX + c * CW, y: GY - 2, width: CW, height: plan.rows * CH + 2, fill: COLOR.violet, opacity: (0.16 * ra).toFixed(3) }, mat);
            }
            mk("text", { x: GX + c * CW + CW / 2 + 4, y: GY - 8, transform: "rotate(-90 " + (GX + c * CW + CW / 2 + 4) + " " + (GY - 8) + ")",
                "class": "cn-col" + (on ? " on" : "") }, mat, e.tag);
        });
        D.causes.forEach(function (c, r) {
            mk("text", { x: GX - 10, y: GY + r * CH + CH * 0.72, "class": "cn-row" + (r === rowIdx && ra > 0 ? " on" : ""), "text-anchor": "end" }, mat, c.tag);
            for (i = 0; i < plan.cols; i += 1) {
                mk("rect", { x: GX + i * CW + 1, y: GY + r * CH + 1, width: CW - 2, height: CH - 2, rx: 2, "class": "cn-cell" }, mat);
            }
        });
        plan.cells.forEach(function (cell) {
            var age = t - cell.at;
            var p;
            var g;
            var grow;
            if (age < 0) { return; }
            p = C.ease(age / 0.25);
            grow = (1 - p) * 4;
            g = mk("g", { opacity: p.toFixed(3) }, mat);
            mk("rect", { x: GX + cell.c * CW + 1 - grow, y: GY + cell.r * CH + 1 - grow, width: CW - 2 + 2 * grow, height: CH - 2 + 2 * grow, rx: 2,
                "class": cell.pending ? "cn-cell-p" : "cn-cell-ok" }, g);
            mk("text", { x: GX + cell.c * CW + CW / 2, y: GY + cell.r * CH + CH * 0.72, "class": cell.pending ? "cn-let p" : "cn-let", "text-anchor": "middle" }, g,
                cell.letter + (cell.pending ? "?" : ""));
        });
        if (ra > 0 && rowIdx >= 0) {
            D.causes.forEach(function (c, r) {
                if (r !== rowIdx) {
                    mk("rect", { x: GX, y: GY + r * CH, width: plan.cols * CW, height: CH, fill: "#0b1118", opacity: (0.7 * ra).toFixed(3) }, mat);
                }
            });
            mk("rect", { x: GX - 6, y: GY + rowIdx * CH - 1, width: plan.cols * CW + 12, height: CH + 2, rx: 3, fill: "none", stroke: COLOR.violet, "stroke-width": 2.6, opacity: ra.toFixed(3) }, mat);
            mk("text", { x: 34, y: GY + rowIdx * CH + CH * 0.85, "class": "cn-rowbig", opacity: ra.toFixed(3) }, mat, geo.cause);
            plan.cells.forEach(function (cell) {
                if (cell.cause === geo.cause && cell.at <= t) {
                    mk("rect", { x: GX + cell.c * CW - 1, y: GY + cell.r * CH - 1, width: CW + 2, height: CH + 2, rx: 3, "class": "cn-cell-hot", opacity: ra.toFixed(3) }, mat);
                    mk("text", { x: GX + cell.c * CW + CW / 2, y: GY + cell.r * CH + CH * 0.76, "class": "cn-let hot", "text-anchor": "middle", opacity: ra.toFixed(3) }, mat, cell.letter);
                }
            });
        }
        mk("text", { x: 940, y: 232, "class": "cn-bignum" }, mat, String(shown));
        mk("text", { x: 944, y: 262, "class": "cn-biglab" }, mat, shown === 1 ? "enlace" : "enlaces");
        mk("rect", { x: 944, y: 296, width: 16, height: 12, rx: 2, "class": "cn-cell-ok" }, mat);
        mk("text", { x: 968, y: 307, "class": "cn-legend" }, mat, (D.links.length - pending) + " confirmados");
        mk("rect", { x: 944, y: 326, width: 16, height: 12, rx: 2, "class": "cn-cell-p" }, mat);
        mk("text", { x: 968, y: 337, "class": "cn-legend p" }, mat, pending + " en ámbar");
    }

    // ------------------------------------------------------------------ plant scene
    function lineEl(pts, cls, parent, extra) {
        var attrs = { "class": cls, d: pathOf(pts) };
        Object.keys(extra || {}).forEach(function (k) { attrs[k] = extra[k]; });
        return mk("path", attrs, parent);
    }

    function icon(parent, kind, c, scale, solid, pop) {
        var g = mk("g", { transform: "translate(" + c[0].toFixed(1) + "," + c[1].toFixed(1) + ") scale(" + (scale * (0.4 + 0.6 * pop)).toFixed(3) + ")", opacity: pop.toFixed(3) }, parent);
        var col = kind === "alarm" ? COLOR.pink : COLOR.red;
        var ic = ICON[kind];
        mk("circle", { r: 9.5, fill: solid ? col : "#0b1118", stroke: col, "stroke-width": 1.3 }, g);
        mk("path", { d: ic.d, fill: ic.mode === "fl" ? (solid ? "#0b1118" : col) : "none", stroke: ic.mode === "st" ? (solid ? "#0b1118" : col) : "none",
            "stroke-width": 1.7, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);
    }

    function label(parent, text, c, dy, size) {
        mk("text", { x: c[0], y: c[1] + dy, "class": "cn-lab", "font-size": size || 19, "text-anchor": "middle" }, parent, text);
    }

    function drawPlant(t) {
        var tg = targets();
        var cc = center(geo.cause);
        var vb = C.viewBox(C.camera(t, geo), aspect);
        var bright = C.ringAlpha(t);
        var fade = C.arcFade(t);
        var off = -t * 40;
        var flash = C.tripFlash(t);
        var teal = [];
        var red = [];
        var tips = [];
        world.setAttribute("viewBox", vb.map(function (x) { return x.toFixed(2); }).join(" "));
        Object.keys(layers).forEach(function (k) { if (layers[k].tagName === "g") { clear(layers[k]); } });
        clear(layers.clip);
        // the objects involved are drawn at full brightness, the rest of the sheet stays dim
        geo.involved.forEach(function (tag) {
            var b;
            if (!geo.tagBy[tag]) { return; }
            b = geo.tagBy[tag].bbox;
            mk("rect", { x: b[0] - 8, y: b[1] - 8, width: b[2] - b[0] + 16, height: b[3] - b[1] + 16 }, layers.clip);
        });
        layers.spot.setAttribute("opacity", bright.toFixed(3));
        // paths: flowing product (teal) and, behind the front, blocked stretches (red dotted)
        geo.block.base.forEach(function (e) { teal.push(e.poly.pts); });
        geo.block.ids.forEach(function (id) {
            var e = geo.block.edges[id];
            var p = C.edgeProgress(geo, id, t);
            if (p < 1) { teal.push(C.slice(e.poly, p * e.poly.len, e.poly.len)); }
            if (p > 0) { red.push(C.slice(e.poly, 0, p * e.poly.len)); }
            if (p > 0 && p < 1) { tips.push(C.posAt(e.poly, p * e.poly.len)); }
        });
        mk("path", { "class": "cn-glow", d: pathsOf(teal), opacity: "0.35" }, layers.pipes);
        mk("path", { "class": "cn-flow", d: pathsOf(teal), "stroke-dashoffset": off.toFixed(1) }, layers.pipes);
        if (red.length) {
            mk("path", { "class": "cn-redglow", d: pathsOf(red) }, layers.pipes);
            mk("path", { "class": "cn-blocked", d: pathsOf(red) }, layers.pipes);
        }
        tips.forEach(function (p) {
            mk("circle", { cx: p[0], cy: p[1], r: 9, "class": "cn-tip-halo" }, layers.pipes);
            mk("circle", { cx: p[0], cy: p[1], r: 4.5, "class": "cn-tip" }, layers.pipes);
        });
        // the chosen cause
        if (bright > 0) {
            mk("circle", { cx: cc[0], cy: cc[1], r: 24 + 3 * Math.sin(t * 5), "class": "cn-ring", opacity: bright.toFixed(3) }, layers.rings);
            if (flash > 0) {
                mk("circle", { cx: cc[0], cy: cc[1], r: 24 + 60 * (1 - flash), "class": "cn-ring hot", opacity: flash.toFixed(3) }, layers.rings);
            }
            label(layers.labels, geo.cause, cc, -34, 21);
        }
        // arcs cause -> objects, then the icon of what each one does
        tg.forEach(function (x, i) {
            var to = center(x.tag);
            var p = C.arcProgress(t, i);
            var pop = C.iconPop(t, i);
            var pts;
            var pg;
            if (p > 0 && fade > 0) {
                pts = C.curvePoints(cc, to, p, 36);
                lineEl(pts, "cn-arc", layers.arcs, { opacity: fade.toFixed(3) });
                if (p < 1) { mk("circle", { cx: pts[pts.length - 1][0], cy: pts[pts.length - 1][1], r: 6, "class": "cn-head" }, layers.arcs); }
            }
            if (pop > 0) {
                icon(layers.icons, x.kind, [to[0] + 20, to[1] - 20], 2.05, C.closed(t) && x.kind !== "alarm", pop);
                label(layers.labels, x.tag, to, 40, 19);
                mk("circle", { cx: to[0], cy: to[1], r: 22, "class": "cn-ring tgt " + x.kind, opacity: pop.toFixed(3) }, layers.rings);
            }
            pg = C.ping(t);
            if (x.kind !== "alarm" && pg !== null) {
                mk("circle", { cx: to[0], cy: to[1], r: (12 + 56 * pg).toFixed(1), "class": "cn-ping", opacity: (1 - pg).toFixed(3) }, layers.rings);
            }
            if (x.kind === "alarm" && C.ringing(t) !== null) {
                [0, 0.4, 0.8].forEach(function (d) {
                    var k = ((C.ringing(t) * 0.8 + d) % 1);
                    mk("circle", { cx: to[0], cy: to[1], r: (12 + 60 * k).toFixed(1), "class": "cn-ring pinkr", opacity: (1 - k).toFixed(3) }, layers.rings);
                });
            }
        });
    }

    // ------------------------------------------------------------------ HUD
    function chipsFor() {
        return targets().map(function (x) { return { tag: x.tag, word: WORD[x.kind], kind: x.kind }; });
    }

    function effectsLine() {
        return "En la matriz: " + targets().map(function (x) { return WORD[x.kind] + " " + x.tag; }).join(" · ");
    }

    function drawHud(t) {
        var ctx = { plan: plan, geo: geo, chips: chipsFor(), effects: effectsLine() };
        var cap = C.caption(t, ctx);
        clear(hud.main);
        clear(hud.sub);
        hud.main.textContent = cap.main || "";
        if (cap.chips) {
            cap.chips.forEach(function (c, i) {
                var chip = h("span", "cn-chip " + c.kind, null, hud.sub);
                if (i) { chip.style.marginLeft = "0.9cqw"; }
                h("b", null, c.tag, chip);
                chip.appendChild(document.createTextNode(" " + c.word));
            });
        } else if (cap.num) {
            h("span", "cn-num", String(cap.num.n), hud.sub);
            hud.sub.appendChild(document.createTextNode(" " + cap.num.label + " · " + (cap.sub || "")));
        } else {
            hud.sub.textContent = cap.sub || "";
        }
        hud.cap.style.display = C.stage(t) === "end" ? "none" : "block";
        hud.end.style.opacity = C.endAlpha(t).toFixed(3);
        hud.end.style.display = C.endAlpha(t) > 0 ? "flex" : "none";
        hud.prog.style.width = (C.progress(t) * 100).toFixed(2) + "%";
    }

    function apply(ms) {
        var t = ms / 1000;
        var out = C.matrixOut(t);
        drawMatrix(t);
        drawPlant(t);
        mat.style.opacity = (1 - out).toFixed(3);
        world.style.opacity = (C.plantAlpha(t) * (1 - 0.86 * C.endAlpha(t))).toFixed(3);
        mat.style.display = out >= 1 ? "none" : "block";
        world.style.display = C.plantAlpha(t) <= 0 ? "none" : "block";
        drawHud(t);
    }

    document.body.classList.add("cine");
    build();
    apply(/[?&]t=(\d+)/.test(window.location.search) ? parseInt(/[?&]t=(\d+)/.exec(window.location.search)[1], 10) : 0);
    window.CE_CINEMA = { apply: apply };
}());
