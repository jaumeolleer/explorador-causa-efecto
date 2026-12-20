(function () {
    "use strict";

    // Pure helpers that decide what the plant and the side panel say about a selection (F4c, CE-D28).
    var KINDS = ["close", "stop", "inhibit", "open", "alarm"];
    var KIND_OF = { close: "close", stop: "stop", inhibit_start: "inhibit", open: "open", alarm: "alarm" };

    function list(value) {
        return Object.prototype.toString.call(value) === "[object Array]" ? value : [];
    }

    function causePosition(data, tag) {
        var causes = list(data && data.causes);
        var i;
        for (i = 0; i < causes.length; i += 1) {
            if (causes[i] && causes[i].tag === tag) {
                return i;
            }
        }
        return causes.length;
    }

    // Causes that act on an object, numbered 1..n: confirmed ones first, then the pending ones, each group in matrix order.
    function causesOf(data, effectTag) {
        var byTag = {};
        var order = [];
        var out = [];
        var n = 0;
        list(data && data.links).forEach(function (l) {
            var item;
            if (!l || l.effect_tag !== effectTag) {
                return;
            }
            item = byTag[l.cause_tag];
            if (!item) {
                item = { tag: l.cause_tag, role: "pending", links: [] };
                byTag[l.cause_tag] = item;
                order.push(item);
            }
            item.links.push(l);
            if (l.review !== "pending") {
                item.role = "confirmed";
            }
        });
        order.sort(function (a, b) { return causePosition(data, a.tag) - causePosition(data, b.tag); });
        ["confirmed", "pending"].forEach(function (role) {
            order.forEach(function (item) {
                if (item.role === role) {
                    n += 1;
                    out.push({ n: n, tag: item.tag, role: role, links: item.links.slice() });
                }
            });
        });
        return out;
    }

    // What a cause does: active links grouped by kind of action, and the pending ones apart (they change nothing).
    function effectsOf(data, causeTag) {
        var groups = { close: [], stop: [], inhibit: [], open: [], alarm: [] };
        var pending = [];
        var total = 0;
        list(data && data.links).forEach(function (l) {
            var kind;
            if (!l || l.cause_tag !== causeTag || !KIND_OF[l.action]) {
                return;
            }
            kind = KIND_OF[l.action];
            if (l.review === "pending") {
                pending.push({ tag: l.effect_tag, kind: kind, link: l.id });
            } else if (l.review === "confirmed" || l.review === "corrected") {
                if (groups[kind].indexOf(l.effect_tag) === -1) {
                    groups[kind].push(l.effect_tag);
                }
                total += 1;
            }
        });
        KINDS.forEach(function (k) { groups[k].sort(); });
        return { groups: groups, pending: pending, total: total };
    }

    var api = { KINDS: KINDS, causesOf: causesOf, effectsOf: effectsOf };
    if (typeof window !== "undefined") {
        window.CE_FOCUS = api;
    }
    if (typeof module !== "undefined") {
        module.exports = api;
    }
}());
