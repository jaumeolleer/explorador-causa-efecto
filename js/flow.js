(function () {
    "use strict";

    function list(value) {
        return Object.prototype.toString.call(value) === "[object Array]" ? value : [];
    }

    function items(owner, key) {
        return list(owner && owner[key]);
    }

    function has(values, value) {
        return values.indexOf(value) !== -1;
    }

    function sortedUnique(values) {
        var result = [];
        var i;
        for (i = 0; i < values.length; i += 1) {
            if (!has(result, values[i])) {
                result.push(values[i]);
            }
        }
        return result.sort();
    }

    function nodeByTag(graph, tag) {
        var nodes = items(graph, "nodes");
        var i;
        for (i = 0; i < nodes.length; i += 1) {
            if (nodes[i] && nodes[i].tag === tag) {
                return nodes[i];
            }
        }
        return null;
    }

    function trace(graph, opts) {
        var nodes = items(graph, "nodes");
        var edges = items(graph, "edges");
        var closed = items(opts, "closed");
        var open = items(opts, "open");
        var stopped = items(opts, "stopped");
        var outgoing = Object.create(null);
        var incoming = Object.create(null);
        var byId = Object.create(null);
        var reached = [];
        var supplied = [];
        var queue = [];
        var i;
        var node;
        var edge;
        var upstream;
        var downstream;
        var id;

        for (i = 0; i < nodes.length; i += 1) {
            node = nodes[i];
            if (node && node.id != null) {
                byId[node.id] = node;
            }
        }
        for (i = 0; i < edges.length; i += 1) {
            edge = edges[i];
            if (!edge || edge.a == null || edge.b == null) {
                continue;
            }
            upstream = edge.flow === "a>b" ? edge.a : edge.b;
            downstream = edge.flow === "a>b" ? edge.b : edge.a;
            if (!outgoing[upstream]) {
                outgoing[upstream] = [];
            }
            outgoing[upstream].push({ edge: edge, downstream: downstream });
            incoming[downstream] = true;
        }
        for (i = 0; i < nodes.length; i += 1) {
            node = nodes[i];
            if (node && node.id != null && outgoing[node.id] && !incoming[node.id] && !has(reached, node.id)) {
                reached.push(node.id);
                queue.push(node.id);
            }
        }
        for (i = 0; i < queue.length; i += 1) {
            id = queue[i];
            node = byId[id];
            if (incoming[id] && ((node && (node.state === "closed" || has(closed, id)) && !has(open, id)) || has(stopped, id))) {
                continue;
            }
            if (!outgoing[id]) {
                continue;
            }
            outgoing[id].forEach(function (step) {
                if (step.edge.id != null) {
                    supplied.push(step.edge.id);
                }
                if (!has(reached, step.downstream)) {
                    reached.push(step.downstream);
                    queue.push(step.downstream);
                }
            });
        }
        return { nodes: sortedUnique(reached), edges: sortedUnique(supplied) };
    }

    function consequences(data, graph, causeTag) {
        var links = items(data, "links");
        var actions = [];
        var pendingActions = [];
        var groups = { close: [], stop: [], inhibit: [], open: [], alarm: [] };
        var selected = 0;
        var i;
        var link;
        var action;
        var node;
        var nodes = items(graph, "nodes");
        var baseline;
        var tripped;
        var dark = [];
        var options = { closed: [], stopped: [], open: [] };

        for (i = 0; i < links.length; i += 1) {
            link = links[i];
            if (!link || link.cause_tag !== causeTag) {
                continue;
            }
            selected += 1;
            node = nodeByTag(graph, link.effect_tag);
            action = {
                link: link.id,
                effect_tag: link.effect_tag,
                action: link.action,
                review: link.review,
                onGraph: node !== null
            };
            if (link.review === "confirmed" || link.review === "corrected") {
                actions.push(action);
                if (link.action === "inhibit_start") {
                    groups.inhibit.push(link.effect_tag);
                } else if (Object.prototype.hasOwnProperty.call(groups, link.action)) {
                    groups[link.action].push(link.effect_tag);
                }
            } else if (link.review === "pending") {
                pendingActions.push(action);
            }
        }
        groups.close = sortedUnique(groups.close);
        groups.stop = sortedUnique(groups.stop);
        groups.inhibit = sortedUnique(groups.inhibit);
        groups.open = sortedUnique(groups.open);
        groups.alarm = sortedUnique(groups.alarm);

        if (selected) {
            for (i = 0; i < nodes.length; i += 1) {
                node = nodes[i];
                if (!node) {
                    continue;
                }
                if (has(groups.close, node.tag)) {
                    options.closed.push(node.id);
                }
                if (has(groups.stop, node.tag)) {
                    options.stopped.push(node.id);
                }
                if (has(groups.open, node.tag)) {
                    options.open.push(node.id);
                }
            }
            baseline = trace(graph, {}).edges;
            tripped = trace(graph, options).edges;
            for (i = 0; i < baseline.length; i += 1) {
                if (!has(tripped, baseline[i])) {
                    dark.push(baseline[i]);
                }
            }
        } else {
            baseline = [];
            tripped = [];
        }
        return {
            cause: causeTag,
            actions: actions,
            close: groups.close,
            stop: groups.stop,
            inhibit: groups.inhibit,
            open: groups.open,
            alarm: groups.alarm,
            pendingActions: pendingActions,
            baseline: baseline,
            tripped: tripped,
            lit: tripped.slice(),
            dark: dark.sort()
        };
    }

    function interlocksOf(data, effectTag) {
        var causes = items(data, "causes");
        var links = items(data, "links");
        var result = [];
        var i;
        var j;
        var link;
        var cause;
        var position;
        for (i = 0; i < links.length; i += 1) {
            link = links[i];
            if (!link || link.effect_tag !== effectTag) {
                continue;
            }
            cause = null;
            position = causes.length;
            for (j = 0; j < causes.length; j += 1) {
                if (causes[j] && causes[j].tag === link.cause_tag) {
                    cause = causes[j];
                    position = j;
                    break;
                }
            }
            result.push({
                link: link.id,
                cause: {
                    tag: link.cause_tag,
                    desc: cause ? cause.desc : null,
                    threshold: cause ? cause.threshold : null,
                    delay: cause ? cause.delay : null,
                    reset: cause ? cause.reset : null
                },
                action: link.action,
                letter: link.letter,
                review: link.review,
                active: link.review === "confirmed" || link.review === "corrected",
                pending: link.review === "pending",
                why: link.why,
                xlsx: link.xlsx,
                pdf: link.pdf,
                text: link.text,
                flags: link.flags,
                position: position
            });
        }
        result.sort(function (a, b) {
            if (a.position !== b.position) {
                return a.position - b.position;
            }
            return String(a.link).localeCompare(String(b.link));
        });
        return result.map(function (entry) {
            delete entry.position;
            return entry;
        });
    }

    var api = {
        nodeByTag: nodeByTag,
        trace: trace,
        consequences: consequences,
        interlocksOf: interlocksOf
    };
    if (typeof window !== "undefined") {
        window.CE_FLOW = api;
    }
    if (typeof module !== "undefined") {
        module.exports = api;
    }
}());
