(function () {
    "use strict";

    function list(data, name) {
        return data && Array.isArray(data[name]) ? data[name] : [];
    }

    function containsTag(items, tag) {
        var i;
        for (i = 0; i < items.length; i += 1) {
            if (items[i] && items[i].tag === tag) {
                return true;
            }
        }
        return false;
    }

    function addUnique(items, tag) {
        if (typeof tag === "string" && items.indexOf(tag) === -1) {
            items.push(tag);
        }
    }

    function isActive(link) {
        return link && (link.review === "confirmed" || link.review === "corrected");
    }

    function activeLinks(links) {
        var result = [];
        var i;
        if (!Array.isArray(links)) {
            return result;
        }
        for (i = 0; i < links.length; i += 1) {
            if (isActive(links[i])) {
                result.push(links[i]);
            }
        }
        return result;
    }

    function reverse(data, effectTag) {
        var result = { effect: effectTag, confirmed: [], pending: [] };
        var causes = list(data, "causes");
        var links = list(data, "links");
        var i;
        var link;
        if (!containsTag(list(data, "effects"), effectTag)) {
            return result;
        }
        for (i = 0; i < links.length; i += 1) {
            link = links[i];
            if (link && link.effect_tag === effectTag &&
                    containsTag(causes, link.cause_tag)) {
                if (isActive(link)) {
                    addUnique(result.confirmed, link.cause_tag);
                } else if (link.review === "pending") {
                    addUnique(result.pending, link.cause_tag);
                }
            }
        }
        result.pending = result.pending.filter(function (tag) {
            return result.confirmed.indexOf(tag) === -1;
        });
        result.confirmed.sort();
        result.pending.sort();
        return result;
    }

    function reverseAll(data, minCauses) {
        var result = [];
        var effects = list(data, "effects");
        var minimum = minCauses === undefined ? 2 : minCauses;
        var i;
        var item;
        for (i = 0; i < effects.length; i += 1) {
            if (effects[i] && typeof effects[i].tag === "string") {
                item = reverse(data, effects[i].tag);
                if (item.confirmed.length >= minimum) {
                    result.push({ effect: effects[i].tag, causes: item.confirmed });
                }
            }
        }
        return result;
    }

    function coverage(data) {
        var effects = list(data, "effects");
        var causes = list(data, "causes");
        var links = activeLinks(list(data, "links"));
        var result = {
            effects_without_cause: [],
            causes_without_effect: [],
            causes_without_reset: []
        };
        var i;
        var j;
        var found;
        for (i = 0; i < effects.length; i += 1) {
            if (effects[i] && typeof effects[i].tag === "string") {
                found = false;
                for (j = 0; j < links.length; j += 1) {
                    if (links[j].effect_tag === effects[i].tag) {
                        found = true;
                        break;
                    }
                }
                if (!found) {
                    addUnique(result.effects_without_cause, effects[i].tag);
                }
            }
        }
        for (i = 0; i < causes.length; i += 1) {
            if (causes[i] && typeof causes[i].tag === "string") {
                found = false;
                for (j = 0; j < links.length; j += 1) {
                    if (links[j].cause_tag === causes[i].tag) {
                        found = true;
                        break;
                    }
                }
                if (!found) {
                    addUnique(result.causes_without_effect, causes[i].tag);
                }
                if (causes[i].reset === null) {
                    addUnique(result.causes_without_reset, causes[i].tag);
                }
            }
        }
        result.effects_without_cause.sort();
        result.causes_without_effect.sort();
        result.causes_without_reset.sort();
        return result;
    }

    function effectsOf(data, causeTag) {
        var result = [];
        var links = list(data, "links");
        var i;
        for (i = 0; i < links.length; i += 1) {
            if (links[i] && links[i].cause_tag === causeTag) {
                result.push(links[i]);
            }
        }
        return result;
    }

    function searchTags(data, query) {
        var causes = list(data, "causes");
        var effects = list(data, "effects");
        var tags = [];
        var result = [];
        var term;
        var i;
        var j;
        var cause;
        var effect;
        var desc;
        if (typeof query !== "string") {
            return result;
        }
        term = query.replace(/^\s+|\s+$/g, "").toLowerCase();
        if (!term) {
            return result;
        }
        for (i = 0; i < causes.length; i += 1) {
            if (causes[i] && typeof causes[i].tag === "string") {
                addUnique(tags, causes[i].tag);
            }
        }
        for (i = 0; i < effects.length; i += 1) {
            if (effects[i] && typeof effects[i].tag === "string") {
                addUnique(tags, effects[i].tag);
            }
        }
        tags.sort();
        for (i = 0; i < tags.length; i += 1) {
            cause = null;
            effect = null;
            for (j = 0; j < causes.length; j += 1) {
                if (causes[j] && causes[j].tag === tags[i]) {
                    cause = causes[j];
                    break;
                }
            }
            for (j = 0; j < effects.length; j += 1) {
                if (effects[j] && effects[j].tag === tags[i]) {
                    effect = effects[j];
                    break;
                }
            }
            desc = cause ? cause.desc : effect.desc;
            if (tags[i].toLowerCase().indexOf(term) !== -1 ||
                    (typeof desc === "string" && desc.toLowerCase().indexOf(term) !== -1)) {
                result.push({
                    tag: tags[i],
                    kind: cause && effect ? "both" : cause ? "cause" : "effect",
                    desc: desc
                });
            }
        }
        return result;
    }

    var api = {
        activeLinks: activeLinks,
        reverse: reverse,
        reverseAll: reverseAll,
        coverage: coverage,
        effectsOf: effectsOf,
        searchTags: searchTags
    };

    if (typeof window !== "undefined") {
        window.CE_EXPLORE = api;
    }
    if (typeof module !== "undefined") {
        module.exports = api;
    }
}());
