(function () {
    "use strict";

    var D = window.TOOL_DATA;
    var G = window.PLANT_GRAPH;
    var X = window.CE_EXPLORE;
    var F = window.CE_FLOW;
    var FO = window.CE_FOCUS;
    var U = window.CE_U;
    var M = window.CE_MATRIX;
    var PL = window.CE_PLANT;
    var P = window.CE_PANELS;
    var DEMO = window.CE_DEMO;
    var idx = { pair: {}, byCause: {}, byEffect: {}, causeByTag: {}, effectByTag: {} };
    var params = new URLSearchParams(window.location.search);
    var demoMode = params.get("demo") === "1";
    var cur = { view: "matriz", sel: null, focus: null, marks: D.causes.length, phase: "free", finding: null, caption: "", trip: false, t: 0,
        hover: null, group: null, play: false };
    var refs = {};
    var q = document.getElementById("q");
    var narrow = window.matchMedia("(max-width: 700px)");
    var tripBtn = document.getElementById("trip");
    var hasPts = {};
    var KIND_TEXT = { close: ["cierra", "cierran"], stop: ["para", "paran"], inhibit: ["inhibe el arranque", "inhiben el arranque"], open: ["abre", "abren"], alarm: ["suena", "suenan"] };

    D.causes.forEach(function (c) { idx.causeByTag[c.tag] = c; });
    D.effects.forEach(function (e) { idx.effectByTag[e.tag] = e; });
    G.edges.forEach(function (e) { hasPts[e.id] = e.pts.length > 0; });
    D.links.forEach(function (l) {
        var key = l.cause_tag + "|" + l.effect_tag;
        (idx.pair[key] = idx.pair[key] || []).push(l);
        (idx.byCause[l.cause_tag] = idx.byCause[l.cause_tag] || []).push(l);
        (idx.byEffect[l.effect_tag] = idx.byEffect[l.effect_tag] || []).push(l);
    });
    D.causes.forEach(function (c) {
        var order = {};
        D.effects.forEach(function (e, i) { order[e.tag] = i; });
        (idx.byCause[c.tag] || []).sort(function (a, b) { return order[a.effect_tag] - order[b.effect_tag] || (a.id < b.id ? -1 : 1); });
    });

    function names(tags) {
        return tags.length > 1 ? tags.slice(0, -1).join(", ") + " y " + tags[tags.length - 1] : tags.join("");
    }

    function consOf(tag) {
        var cons = F.consequences(D, G, tag);
        cons.lost = cons.dark.filter(function (id) { return hasPts[id]; }).length;
        return cons;
    }

    function caption() {
        var c = idx.causeByTag[D.demo.cause];
        var o = idx.effectByTag[D.demo.object];
        var cons;
        if (cur.caption === "doc") {
            return "La matriz, como un documento: Excel y PDF.";
        }
        if (cur.caption === "marks") {
            return "Cada enlace llega con su marca de revisión: confirmado o pendiente.";
        }
        if (cur.caption === "object") {
            return cur.sel ? o.tag + " (" + o.desc.toLowerCase() + "): qué la enclava y por qué. En ámbar, lo que las fuentes no aclaran."
                : "La planta: pulsa un objeto para ver qué lo enclava.";
        }
        if (cur.caption === "trace" || cur.caption === "trip") {
            cons = consOf(c.tag);
            return cur.trip ? c.tag + " salta: se cierran " + names(cons.close) + ", los tramos de aguas abajo quedan sin aporte y suena " + names(cons.alarm) + "."
                : c.tag + " (" + c.desc.toLowerCase() + "): esto es lo que activa.";
        }
        return "XV-305: sin resolver, revisar a mano (discrepancia puesta a propósito).";
    }

    function summary(el, eff, cons, causes) {
        var sel = cur.sel;
        U.clear(el);
        if (!sel) {
            return;
        }
        if (sel.kind === "cause") {
            el.appendChild(U.el("b", null, sel.tag + " salta →"));
            FO.KINDS.forEach(function (k) {
                var n = eff.groups[k].length;
                var btn;
                if (!n) {
                    return;
                }
                btn = U.button("gbtn k-" + k + (cur.group === k ? " on" : ""), n + " " + KIND_TEXT[k][n === 1 ? 0 : 1], function () {
                    cur.group = cur.group === k ? null : k;
                    render();
                });
                btn.setAttribute("data-kind", k);
                btn.setAttribute("aria-pressed", cur.group === k ? "true" : "false");
                el.appendChild(document.createTextNode(" "));
                el.appendChild(btn);
            });
            if (eff.pending.length) {
                el.appendChild(document.createTextNode(" "));
                el.appendChild(U.el("span", "gpend", eff.pending.length + " pendiente" + (eff.pending.length === 1 ? "" : "s") + " (ámbar, no cuentan)"));
            }
            el.appendChild(document.createTextNode(cur.trip && (cons.close.length || cons.stop.length)
                ? " · " + cons.lost + " tramos sin aporte"
                : (cons.close.length || cons.stop.length ? " · pulsa Disparar para ver el efecto en el camino" : "")));
        } else {
            el.appendChild(U.el("b", null, sel.tag + " ←"));
            el.appendChild(document.createTextNode(" " + causes.filter(function (c) { return c.role === "confirmed"; }).length + " causas confirmadas" +
                (causes.some(function (c) { return c.role === "pending"; })
                    ? " + " + causes.filter(function (c) { return c.role === "pending"; }).length + " pendiente(s) en ámbar" : "") +
                ". Pasa el ratón por un número para ver su enlace."));
        }
    }

    function render() {
        var detail = document.getElementById("detail");
        var isCause = !!cur.sel && cur.sel.kind === "cause";
        var eff = isCause ? FO.effectsOf(D, cur.sel.tag) : null;
        var cons = isCause ? consOf(cur.sel.tag) : null;
        var causes = cur.sel && !isCause ? FO.causesOf(D, cur.sel.tag) : null;
        document.body.setAttribute("data-phase", cur.phase);
        document.body.setAttribute("data-view", cur.view);
        ["matriz", "planta"].forEach(function (v) {
            document.getElementById("vista-" + v).hidden = v !== cur.view;
            document.getElementById("tab-" + v).setAttribute("aria-selected", v === cur.view ? "true" : "false");
        });
        M.update(refs.matrix, cur);
        M.updateList(refs.list, cur);
        if (!cur.sel) {
            P.empty(detail, D, function (tag) { choose(idx.effectByTag[tag] ? "effect" : "cause", tag); });
        } else if (isCause) {
            P.cause(detail, D, idx, cur.sel.tag, cur.focus, refs.hooks, eff, cons);
        } else {
            P.effect(detail, D, X, idx, cur.sel.tag, refs.hooks, causes);
        }
        refs.plantState = PL.update(refs.plant, { sel: cur.sel, trip: cur.trip && isCause, play: cur.play, group: isCause ? cur.group : null,
            hover: cur.hover, demo: demoMode, t: cur.t });
        summary(document.getElementById("psum"), eff, cons, causes);
        tripBtn.disabled = !isCause;
        tripBtn.setAttribute("aria-pressed", cur.trip && isCause ? "true" : "false");
        tripBtn.textContent = cur.trip && isCause ? "Reiniciar" : "Disparar";
        P.focusFinding(document.getElementById("findings"), cur.finding);
        document.getElementById("cap").textContent = demoMode ? caption() : "";
        cur.play = false;
    }

    function choose(kind, tag, focus) {
        cur.sel = { kind: kind, tag: tag };
        cur.focus = focus || null;
        cur.trip = false;
        cur.group = null;
        cur.hover = null;
        render();
        centerPlant();
        if (!demoMode && narrow.matches && cur.view === "matriz") {
            document.getElementById("detalle").scrollIntoView();
        }
    }

    function centerPlant() {
        var box = document.getElementById("sheets");
        var sheet = box.querySelector(".sheet:not(.off)");
        var els, x0 = Infinity, x1 = -Infinity, r, b, mid;
        if (demoMode || !narrow.matches || cur.view !== "planta" || !sheet || !cur.sel) {
            return;
        }
        els = sheet.querySelectorAll(".ring,.pipe-dark,.pipe-lit");
        Array.prototype.forEach.call(els, function (e) {
            r = e.getBoundingClientRect();
            if (r.width || r.height) {
                x0 = Math.min(x0, r.left);
                x1 = Math.max(x1, r.right);
            }
        });
        if (x0 === Infinity) {
            return;
        }
        b = box.getBoundingClientRect();
        mid = (x0 + x1) / 2 - b.left + box.scrollLeft;
        box.scrollTo({ left: Math.max(0, mid - box.clientWidth / 2), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }

    function setView(view) {
        cur.view = view;
        render();
        if (!demoMode && narrow.matches && view === "planta") {
            document.querySelector(".ptools").scrollIntoView();
        }
        centerPlant();
    }

    function parseSel(text) {
        var m = /^(cause|effect):([A-Za-z0-9-]+)$/.exec(text || "");
        if (!m) {
            return null;
        }
        return (m[1] === "cause" ? idx.causeByTag : idx.effectByTag)[m[2]] ? { kind: m[1], tag: m[2] } : null;
    }

    function pickTag(tag) {
        choose(idx.causeByTag[tag] ? "cause" : "effect", tag);
    }

    refs.hooks = {
        onPick: pickTag,
        onPickTag: pickTag,
        onHover: function (h) {
            cur.hover = h;
            PL.drawHover(refs.plant, h);
        }
    };
    refs.matrix = M.build(document.getElementById("matrix"), D, idx,
        function (tag, focus) { choose("cause", tag, focus); }, function (tag) { choose("effect", tag); });
    refs.list = M.buildList(document.getElementById("clist"), D, idx, function (tag) { choose("cause", tag); });
    refs.plant = PL.build({ sheets: document.getElementById("sheets"), tabs: document.getElementById("tabs"), notes: document.getElementById("pnotes") },
        D, G, F, refs.hooks);
    PL.legend(refs.plant, document.getElementById("ilegend"));
    P.coverage(document.getElementById("cov"), D, X, idx, choose);
    P.findings(document.getElementById("findings"), D, idx, choose);

    q.addEventListener("input", function () {
        P.results(document.getElementById("q-results"), X.searchTags(D, q.value), function (kind, tag) {
            document.getElementById("q-results").hidden = true;
            choose(kind, tag);
        });
    });
    q.addEventListener("keydown", function (ev) {
        var first = document.querySelector("#q-results button");
        if (ev.key === "Enter" && first) {
            ev.preventDefault();
            first.click();
        } else if (ev.key === "Escape") {
            document.getElementById("q-results").hidden = true;
        }
    });
    document.getElementById("tab-matriz").addEventListener("click", function () { setView("matriz"); });
    document.getElementById("tab-planta").addEventListener("click", function () { setView("planta"); });
    tripBtn.addEventListener("click", function () {
        cur.trip = !cur.trip;
        cur.play = cur.trip;
        cur.group = null;
        render();
    });

    if (demoMode) {
        document.body.setAttribute("data-demo", "1");
        cur = DEMO.state(params.get("t"), D.demo, D.causes.length);
        cur.group = null;
        cur.play = false;
    } else {
        cur.sel = parseSel(params.get("sel"));
        cur.view = params.get("view") === "planta" ? "planta" : "matriz";
        cur.trip = params.get("trip") === "1";
        D.links.forEach(function (l) {
            if (l.id === params.get("link")) {
                cur.hover = { from: l.cause_tag, to: l.effect_tag, pending: l.review === "pending" };
            }
        });
    }
    render();
    window.setTimeout(centerPlant, 60);
}());
