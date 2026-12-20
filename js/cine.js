/* Cine mode (?demo=1&cine=1&t=<ms>): the script of the announcement clip (GIF / MP4). Pure functions of the time t (seconds):
   scenes, camera, the spread of the blocked paths, counters, captions. No DOM, no clock, no randomness; cinema.js draws it.
   World: sheet 1 at (0,0), sheet 2 at (X2,0), both 1190.55 x 841.89 sheet units. The clip is slow on purpose: one idea per scene. */
(function (root) {
    "use strict";

    var X2 = 1290;
    var T = { matEnd: 3.6, xfEnd: 4.2, selAt: 4.5, tripAt: 9.6, closeAt: 9.8, frontAt: 10.4, exitAt: 15.2, camOut: 12.4, endAt: 16.6, total: 18.5 };
    // the interlock shown: its effects stop pumps and close a valve on the product path (everything on sheet 1, all confirmed)
    var CINE = { cause: "LSLL-101" };
    var MATRIX_WAVE = [-0.6, 0.9];   // part of the links is already on screen in frame 0 (the thumbnail)
    var ROW_AT = 1.2;

    function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
    function ease(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
    function lerp(a, b, k) { return a + (b - a) * k; }
    function list(v) { return Object.prototype.toString.call(v) === "[object Array]" ? v : []; }
    function dist(a, b) { return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }
    function offset(sheet) { return sheet === 2 ? X2 : 0; }

    function stage(t) {
        if (t < T.matEnd) { return "matrix"; }
        if (t < T.xfEnd) { return "cross"; }
        if (t < T.tripAt) { return "select"; }
        if (t < T.endAt) { return "trip"; }
        return "end";
    }

    // ---------------------------------------------------------------- polylines
    function mkPoly(pts) {
        var cum = [0];
        var i;
        for (i = 1; i < pts.length; i += 1) { cum.push(cum[i - 1] + dist(pts[i - 1], pts[i])); }
        return { pts: pts, cum: cum, len: pts.length ? cum[cum.length - 1] : 0 };
    }

    function posAt(poly, s) {
        var i;
        var k;
        s = clamp(s, 0, poly.len);
        for (i = 1; i < poly.cum.length; i += 1) {
            if (poly.cum[i] >= s) {
                k = poly.cum[i] === poly.cum[i - 1] ? 0 : (s - poly.cum[i - 1]) / (poly.cum[i] - poly.cum[i - 1]);
                return [lerp(poly.pts[i - 1][0], poly.pts[i][0], k), lerp(poly.pts[i - 1][1], poly.pts[i][1], k)];
            }
        }
        return poly.pts[poly.pts.length - 1].slice();
    }

    // the part of the polyline between arc lengths s0 and s1
    function slice(poly, s0, s1) {
        var out = [];
        var i;
        s0 = clamp(s0, 0, poly.len);
        s1 = clamp(s1, 0, poly.len);
        if (s1 <= s0) { return out; }
        out.push(posAt(poly, s0));
        for (i = 0; i < poly.cum.length; i += 1) {
            if (poly.cum[i] > s0 && poly.cum[i] < s1) { out.push(poly.pts[i].slice()); }
        }
        out.push(posAt(poly, s1));
        return out;
    }

    // quadratic curve a -> b bulging upwards; points from 0 to progress p (0..1)
    function curvePoints(a, b, p, n) {
        var d = dist(a, b);
        var c = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - Math.max(36, d * 0.2)];
        var pts = [];
        var i;
        var u;
        n = n || 30;
        for (i = 0; i <= n; i += 1) {
            u = p * i / n;
            pts.push([(1 - u) * (1 - u) * a[0] + 2 * (1 - u) * u * c[0] + u * u * b[0],
                (1 - u) * (1 - u) * a[1] + 2 * (1 - u) * u * c[1] + u * u * b[1]]);
        }
        return pts;
    }

    // ---------------------------------------------------------------- how the blocked paths spread
    // Each edge is oriented along the flow. The blockage starts at the stopped pumps and closed valves and moves downstream at constant
    // speed (arc length along the pipes): an edge starts to turn red when the front reaches its upstream end.
    function worldEdge(e) {
        var off = offset(e.sheet);
        var pts = list(e.pts).map(function (p) { return [p[0] + off, p[1]]; });
        var from = e.a;
        var to = e.b;
        if (e.flow === "b>a") { pts.reverse(); from = e.b; to = e.a; }
        return { id: e.id, from: from, to: to, poly: mkPoly(pts), len: pts.length > 1 ? mkPoly(pts).len : 100 };
    }

    function blocking(G, cons, tagBy) {
        var edges = list(G.edges).map(worldEdge);
        var out = Object.create(null);
        var dist0 = Object.create(null);
        var queue = [];
        var darkSet = Object.create(null);
        var res = { edges: {}, ids: [], dmax: 0, total: 0 };
        var maxFinite = 0;
        cons.dark.forEach(function (id) { darkSet[id] = true; });
        edges.forEach(function (e) { (out[e.from] = out[e.from] || []).push(e); });
        cons.close.concat(cons.stop).forEach(function (tag) {
            var node = list(G.nodes).filter(function (n) { return n.tag === tag; })[0];
            if (node) { dist0[node.id] = 0; queue.push(node.id); }
        });
        // Dijkstra over the directed pipes (small graph: a plain scan is enough)
        while (queue.length) {
            queue.sort(function (a, b) { return dist0[a] - dist0[b]; });
            (function (u) {
                (out[u] || []).forEach(function (e) {
                    var nd = dist0[u] + e.len;
                    if (dist0[e.to] === undefined || nd < dist0[e.to]) { dist0[e.to] = nd; queue.push(e.to); }
                });
            }(queue.shift()));
        }
        Object.keys(dist0).forEach(function (k) { maxFinite = Math.max(maxFinite, dist0[k]); });
        edges.forEach(function (e) {
            var d0;
            if (!darkSet[e.id] || !e.poly.pts.length) { return; }
            d0 = dist0[e.from] !== undefined ? dist0[e.from] : maxFinite;
            res.edges[e.id] = { id: e.id, d0: d0, len: e.len, poly: e.poly };
            res.ids.push(e.id);
            res.dmax = Math.max(res.dmax, d0 + e.len);
        });
        res.ids.sort(function (a, b) { return res.edges[a].d0 - res.edges[b].d0 || (a < b ? -1 : 1); });
        res.total = res.ids.length;
        res.base = edges.filter(function (e) { return e.poly.pts.length && !darkSet[e.id] && cons.baseline.indexOf(e.id) !== -1; });
        return res;
    }

    function frontR(geo, t) {
        if (t < T.frontAt) { return null; }
        return lerp(0, geo.block.dmax, clamp((t - T.frontAt) / (T.exitAt - T.frontAt), 0, 1));
    }

    // how far (0..1) the blockage has gone into an edge
    function edgeProgress(geo, id, t) {
        var R = frontR(geo, t);
        var e = geo.block.edges[id];
        if (R === null || !e) { return 0; }
        return clamp((R - e.d0) / e.len, 0, 1);
    }

    function lostCount(t, geo) {
        var R = frontR(geo, t);
        if (R === null) { return 0; }
        return geo.block.ids.filter(function (id) { return geo.block.edges[id].d0 <= R + 0.01; }).length;
    }

    // ---------------------------------------------------------------- camera
    function fit(boxes, aspect, pad, minW) {
        var x0 = 1e9;
        var y0 = 1e9;
        var x1 = -1e9;
        var y1 = -1e9;
        var w;
        var h;
        boxes.forEach(function (b) { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); });
        w = (x1 - x0) * (1 + 2 * pad);
        h = (y1 - y0) * (1 + 2 * pad) * aspect;
        w = Math.max(w, h, minW || 0);
        return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: w };
    }

    function worldBox(tag) { return [tag.bbox[0] + offset(tag.sheet), tag.bbox[1], tag.bbox[2] + offset(tag.sheet), tag.bbox[3]]; }

    function makeGeo(D, G, aspect, F) {
        var cause = (D.cine && D.cine.cause) || CINE.cause;
        var tagBy = {};
        var cons;
        var involved;
        var boxes;
        var geo;
        D.tags.forEach(function (t) { tagBy[t.tag] = t; });
        cons = F.consequences(D, G, cause);
        involved = [cause].concat(cons.close, cons.stop, cons.inhibit, cons.open, cons.alarm);
        boxes = involved.filter(function (tag) { return tagBy[tag]; }).map(function (tag) { return worldBox(tagBy[tag]); });
        geo = {
            aspect: aspect, cause: cause, cons: cons, involved: involved, tagBy: tagBy,
            wide: { cx: X2 / 2 + 595, cy: 430, w: 2540 },
            shot: fit(boxes, aspect, 0.12, 1040),
            block: blocking(G, cons, tagBy)
        };
        geo.shot.cy += geo.shot.w / aspect * 0.06;       // keeps the action above the caption bar
        geo.total = geo.block.total;
        return geo;
    }

    function camera(t, geo) {
        var S = geo.shot;
        function at(f) { return { cx: S.cx, cy: S.cy, w: S.w * f }; }
        function mix(c0, c1, k) { return { cx: lerp(c0.cx, c1.cx, k), cy: lerp(c0.cy, c1.cy, k), w: lerp(c0.w, c1.w, k) }; }
        var f;
        if (t < T.xfEnd) { return at(1.06); }
        if (t < T.tripAt) { return at(lerp(1.06, 0.95, ease((t - T.xfEnd) / (T.tripAt - T.xfEnd)))); }
        if (t < T.camOut) { return at(lerp(0.95, 1.05, ease((t - T.tripAt) / (T.camOut - T.tripAt)))); }
        f = ease((t - T.camOut) / (T.exitAt - T.camOut));
        return mix(at(1.05), geo.wide, f);
    }

    function viewBox(cam, aspect) {
        var h = cam.w / aspect;
        return [cam.cx - cam.w / 2, cam.cy - h / 2, cam.w, h];
    }

    // ---------------------------------------------------------------- matrix scene
    function matrixPlan(D) {
        var row = {};
        var col = {};
        var cells;
        D.causes.forEach(function (c, i) { row[c.tag] = i; });
        D.effects.forEach(function (e, i) { col[e.tag] = i; });
        cells = D.links.map(function (l) {
            return { id: l.id, r: row[l.cause_tag], c: col[l.effect_tag], letter: l.letter, pending: l.review === "pending", cause: l.cause_tag };
        });
        cells.slice().sort(function (a, b) { return (a.r + a.c * 0.8) - (b.r + b.c * 0.8) || (a.id < b.id ? -1 : 1); }).forEach(function (c, i, all) {
            c.at = lerp(MATRIX_WAVE[0], MATRIX_WAVE[1], all.length > 1 ? i / (all.length - 1) : 0);
        });
        return { cells: cells, rows: D.causes.length, cols: D.effects.length };
    }
    function matrixShown(plan, t) { return plan.cells.filter(function (c) { return c.at <= t; }).length; }
    function rowAlpha(t) { return ease((t - ROW_AT) / 0.5); }
    function matrixOut(t) { return t < T.matEnd ? 0 : ease((t - T.matEnd) / 0.4); }

    // ---------------------------------------------------------------- the plant scene
    function ringAlpha(t) { return ease((t - T.selAt) / 0.5); }
    function armAt(i) { return T.selAt + 0.6 + i * 0.95; }          // when the i-th arc to an affected object starts
    function arcProgress(t, i) { return ease((t - armAt(i)) / 0.8); }
    function iconPop(t, i) { return clamp((t - armAt(i) - 0.65) / 0.3, 0, 1); }
    function tripFlash(t) { var p = (t - T.tripAt) / 0.7; return p >= 0 && p <= 1 ? 1 - p : 0; }
    function closed(t) { return t >= T.closeAt; }
    function ping(t) { var p = (t - T.closeAt) / 0.9; return p >= 0 && p <= 1 ? p : null; }
    function ringing(t) { return t >= T.closeAt ? (t - T.closeAt) : null; }
    function plantAlpha(t) { return t < T.matEnd ? 0 : ease((t - T.matEnd - 0.2) / 0.4); }
    function endAlpha(t) { return ease((t - T.endAt) / 0.6); }
    function progress(t) { return clamp(t / T.total, 0, 1); }
    function arcFade(t) { return t > T.frontAt ? 1 - ease((t - T.frontAt) / 0.8) : 1; }

    var CAP = {
        wave: ["¿Qué se bloquea cuando salta una protección?", "Una matriz de causa-efecto lo dice"],
        row: ["Eliges una causa: LSLL-101, nivel muy bajo", null],
        touch: ["En la planta, LSLL-101 toca cuatro equipos", null],
        trip1: ["LSLL-101 salta: se paran las bombas y se cierra XV-103", null],
        trip2: ["Los caminos del producto quedan bloqueados", "Representación de la matriz, no una simulación"]
    };

    // {main, sub, num:{n,label}|null, chips:[{tag,word,kind}]|null}
    function caption(t, ctx) {
        var n;
        if (t < T.matEnd) {
            if (t < ROW_AT) {
                n = matrixShown(ctx.plan, t);
                return { main: CAP.wave[0], sub: CAP.wave[1] + " · " + n + (n === 1 ? " enlace" : " enlaces"), num: null, chips: null };
            }
            return { main: CAP.row[0], sub: ctx.effects, num: null, chips: null };
        }
        if (t < T.tripAt) { return { main: CAP.touch[0], sub: null, num: null, chips: ctx.chips }; }
        if (t < T.endAt) {
            if (t < T.frontAt) { return { main: CAP.trip1[0], sub: null, num: null, chips: null }; }
            return { main: CAP.trip2[0], sub: CAP.trip2[1], num: { n: lostCount(t, ctx.geo), label: "tramos sin aporte" }, chips: null };
        }
        return { main: "", sub: null, num: null, chips: null };
    }

    var api = {
        T: T, X2: X2, CINE: CINE, stage: stage, mkPoly: mkPoly, posAt: posAt, slice: slice, curvePoints: curvePoints, blocking: blocking,
        frontR: frontR, edgeProgress: edgeProgress, lostCount: lostCount, makeGeo: makeGeo, camera: camera, viewBox: viewBox, fit: fit,
        matrixPlan: matrixPlan, matrixShown: matrixShown, rowAlpha: rowAlpha, matrixOut: matrixOut, ringAlpha: ringAlpha, armAt: armAt,
        arcProgress: arcProgress, iconPop: iconPop, tripFlash: tripFlash, closed: closed, ping: ping, ringing: ringing,
        plantAlpha: plantAlpha, endAlpha: endAlpha, progress: progress, arcFade: arcFade, caption: caption, ease: ease, lerp: lerp,
        offset: offset, worldBox: worldBox, CAP: CAP
    };
    if (typeof window !== "undefined") { window.CE_CINE = api; }
    if (typeof module !== "undefined") { module.exports = api; }
}(typeof window !== "undefined" ? window : this));
