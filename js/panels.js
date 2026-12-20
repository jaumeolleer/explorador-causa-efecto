(function () {
    "use strict";

    var U = window.CE_U;
    var REVIEW = { confirmed: "confirmado", corrected: "corregido", pending: "pendiente" };

    function badge(review) {
        return U.el("span", review === "pending" ? "badge pend" : "badge", REVIEW[review] || review);
    }

    function actionText(D, link) {
        return D.actions[link.action] + " (" + link.letter + ")";
    }

    function resetLabel(value) {
        return value === null || value === undefined ? "sin condición escrita" : value;
    }

    function cites(D, link) {
        var ul = U.el("ul", "cits");
        var li;
        if (link.xlsx) {
            li = U.attrs(U.el("li"), { "data-src": "xlsx" });
            U.add(li, U.el("span", "src", "Excel"), "celda " + link.xlsx);
            ul.appendChild(li);
        }
        if (link.pdf) {
            li = U.attrs(U.el("li"), { "data-src": "pdf" });
            U.add(li, U.el("span", "src", "PDF"), "hoja " + link.pdf.page + ", fila " + link.pdf.row + ", columna " + link.pdf.col);
            ul.appendChild(li);
        }
        if (link.text) {
            li = U.attrs(U.el("li"), { "data-src": "text" });
            U.add(li, U.el("span", "src", "Texto"), link.text + ": ", U.el("q", null, D.sentences[link.text]));
            if (link.flags.indexOf("citation_failed") !== -1) {
                U.add(li, U.el("p", "mini", "La regla fija no reconoció esta frase de alarma («suena…»); se leyó a mano."));
            }
            ul.appendChild(li);
        }
        return ul;
    }

    var VERB = { stop: "para", inhibit_start: "impide arrancar", close: "cierra", open: "abre", alarm: "activa la alarma" };

    function resetWord(value) {
        if (value === null || value === undefined) {
            return "sin condición escrita";
        }
        return value === "manual" ? "manual (desde el SCADA o con un pulsador local)" : (value === "auto" ? "auto (se rearma solo al normalizarse)" : value);
    }

    function reason(D, c, link) {
        var word = D.actions[link.action];
        return "Por qué: " + c.tag + " (" + c.desc.toLowerCase() + ") con umbral «" + c.threshold + "» durante " + c.delay + " ⇒ " + word +
            " " + link.effect_tag + ". Rearme: " + resetWord(c.reset) + ".";
    }

    // The technical part (reason + sources) is folded away: most people never need it.
    function tech(D, c, link) {
        var det = U.el("details", "tech");
        U.add(det, U.el("summary", null, "Ver detalle técnico y fuentes"), U.el("p", "mini reason", reason(D, c, link)), cites(D, link));
        return det;
    }

    function pendingWhy(link) {
        return link.review === "pending" && link.why ? U.el("p", "why", link.why) : null;
    }

    function empty(root, D, onPick) {
        var chips = U.el("ul", "chips");
        U.clear(root);
        root.removeAttribute("data-kind");
        root.removeAttribute("data-tag");
        ["LSHH-102", "XV-301", "TT-202", "XV-305"].forEach(function (tag) {
            var li = U.el("li");
            li.appendChild(U.button("chip", tag, function () { onPick(tag); }));
            chips.appendChild(li);
        });
        U.add(root, U.el("h3", null, "Elige una causa o un efecto"),
            U.el("p", "hint", "Pulsa una fila de la matriz, o un tag de la planta, para ver sus efectos con la cita de cada enlace; pulsa un objeto (bomba, válvula) para ver qué lo enclava y por qué."),
            U.el("p", "hint", "Prueba con:"), chips);
    }

    function hoverable(li, hooks, from, to, pending) {
        li.setAttribute("tabindex", "0");
        li.addEventListener("mouseenter", function () { hooks.onHover({ from: from, to: to, pending: pending }); });
        li.addEventListener("mouseleave", function () { hooks.onHover(null); });
        li.addEventListener("focus", function () { hooks.onHover({ from: from, to: to, pending: pending }); });
        li.addEventListener("blur", function () { hooks.onHover(null); });
    }

    function names(tags) {
        return tags.length > 1 ? tags.slice(0, -1).join(", ") + " y " + tags[tags.length - 1] : tags.join("");
    }

    var KIND_LABEL = { close: "cierran", stop: "paran", inhibit: "inhiben el arranque de", open: "abren", alarm: "suenan" };

    // «¿Qué pasa?»: condition, actions by kind, consequence on the product path (cons = flow.consequences for this cause).
    function steps(D, c, eff, cons, hooks) {
        var ol = U.el("ol", "steps");
        var li;
        var kinds = ["close", "stop", "inhibit", "open", "alarm"].filter(function (k) { return eff.groups[k].length; });
        var cut = cons.close.concat(cons.stop);
        var lost = cons.lost;
        li = U.el("li");
        U.add(li, U.el("b", null, "Condición. "), c.tag + " (" + c.desc.toLowerCase() + ") alcanza el umbral «" + c.threshold + "» durante " + c.delay +
            ". Rearme: " + resetWord(c.reset) + ".");
        ol.appendChild(li);
        li = U.el("li");
        li.appendChild(U.el("b", null, "Acciones. "));
        if (!kinds.length) {
            li.appendChild(document.createTextNode("Ninguna confirmada."));
        }
        kinds.forEach(function (k) {
            var span = U.el("span", "ak k-" + k);
            span.appendChild(document.createTextNode(eff.groups[k].length + " " + KIND_LABEL[k] + ": "));
            eff.groups[k].forEach(function (tag, i) {
                span.appendChild(U.button("tagbtn", tag, function () { hooks.onPickTag(tag); }));
                if (i < eff.groups[k].length - 1) {
                    span.appendChild(document.createTextNode(" "));
                }
            });
            li.appendChild(span);
            li.appendChild(document.createTextNode(" "));
        });
        if (eff.pending.length) {
            li.appendChild(U.el("span", "ak pend", "Pendientes (no cuentan): " + eff.pending.map(function (p) { return p.tag; }).join(", ") + "."));
        }
        ol.appendChild(li);
        li = U.el("li");
        li.appendChild(U.el("b", null, "Camino del producto. "));
        li.appendChild(document.createTextNode(cut.length
            ? lost + " tramos quedan sin aporte aguas abajo de " + names(cut) + ". Es una representación de la matriz, no una simulación."
            : "No corta ningún tramo del camino del producto."));
        ol.appendChild(li);
        return ol;
    }

    function cause(root, D, idx, tag, focusEffect, hooks, eff, cons) {
        var c = idx.causeByTag[tag];
        var links = idx.byCause[tag] || [];
        var ul = U.el("ul", "effs");
        U.clear(root);
        root.setAttribute("data-kind", "cause");
        root.setAttribute("data-tag", tag);
        U.add(root, U.el("h3", null, tag), U.el("p", "desc", c.desc), U.el("h4", null, "¿Qué pasa si salta?"), steps(D, c, eff, cons, hooks),
            U.el("h4", null, "Efectos (" + links.length + ")"));
        links.forEach(function (link) {
            var e = idx.effectByTag[link.effect_tag];
            var li = U.attrs(U.el("li", "eff" + (link.review === "pending" ? " pend" : "") + (focusEffect === link.effect_tag ? " focus" : "")),
                { "data-tag": link.effect_tag, "data-review": link.review });
            var hd = U.el("div", "hd");
            U.add(hd, U.el("span", "tg", link.effect_tag), U.el("span", "ac", actionText(D, link)), badge(link.review));
            U.add(li, hd, U.el("p", "mini", e.desc + (e.in_plant ? "" : " · este tag no está en la planta")),
                pendingWhy(link), tech(D, c, link));
            hoverable(li, hooks, tag, link.effect_tag, link.review === "pending");
            ul.appendChild(li);
        });
        root.appendChild(ul);
    }

    function effect(root, D, X, idx, tag, hooks, causes) {
        var e = idx.effectByTag[tag];
        U.clear(root);
        root.setAttribute("data-kind", "effect");
        root.setAttribute("data-tag", tag);
        U.add(root, U.el("h3", null, "¿Qué actúa sobre " + tag + "?"), U.el("p", "desc", e.desc));
        if (!e.in_plant) {
            root.appendChild(U.el("p", "why", "Este tag no existe en el dibujo de la planta: sin resolver, revisar a mano (discrepancia D1, puesta a propósito)."));
        }
        [["confirmed", "Causas confirmadas"], ["pending", "Pendientes de revisar"]].forEach(function (group) {
            var mine = causes.filter(function (c) { return c.role === group[0]; });
            var ul = U.attrs(U.el("ul", "rev"), { "data-role": group[0] });
            U.add(root, U.el("h4", null, group[1] + " (" + mine.length + ")"));
            if (!mine.length) {
                root.appendChild(U.el("p", "hint", "Ninguna."));
                return;
            }
            mine.forEach(function (c) {
                var cd = idx.causeByTag[c.tag];
                var li = U.attrs(U.el("li", "rvi" + (group[0] === "pending" ? " pend" : "")), { "data-role": group[0], "data-tag": c.tag, "data-n": c.n });
                var hd = U.el("div", "hd");
                U.add(hd, U.el("span", "numb" + (group[0] === "pending" ? " pend" : ""), String(c.n)), U.el("span", "tg", c.tag), U.el("span", "mini", cd.desc));
                li.appendChild(hd);
                c.links.forEach(function (l) {
                    U.add(li, U.el("p", "plain-s", "Si " + c.tag + " salta, " + VERB[l.action] + " " + tag + "."), pendingWhy(l), tech(D, cd, l));
                });
                hoverable(li, hooks, c.tag, tag, group[0] === "pending");
                ul.appendChild(li);
            });
            root.appendChild(ul);
        });
    }

    function coverage(root, D, X, idx, onPick) {
        var cov = X.coverage(D);
        var defs = [
            ["effects_without_cause", "Efectos sin ninguna causa confirmada", "effect"],
            ["causes_without_effect", "Causas sin ningún efecto confirmado", "cause"],
            ["causes_without_reset", "Causas sin condición de rearme", "cause"]
        ];
        U.clear(root);
        defs.forEach(function (def) {
            var box = U.attrs(U.el("div"), { "data-cov": def[0] });
            var ul = U.el("ul", "chips");
            var only = [];
            U.add(box, U.el("h4", null, def[1] + " (" + cov[def[0]].length + ")"));
            cov[def[0]].forEach(function (tag) {
                var li = U.attrs(U.el("li"), { "data-tag": tag });
                li.appendChild(U.button("chip", tag, function () { onPick(def[2], tag); }));
                ul.appendChild(li);
                if ((idx.byEffect[tag] || idx.byCause[tag] || []).length && def[0] !== "causes_without_reset") {
                    only.push(tag);
                }
            });
            box.appendChild(cov[def[0]].length ? ul : U.el("p", "hint", "Ninguno."));
            if (only.length) {
                box.appendChild(U.el("p", null, only.join(", ") + (only.length === 1 ? ": su único enlace está pendiente." : ": sus únicos enlaces están pendientes.")));
            }
            root.appendChild(box);
        });
    }

    function findings(root, D, idx, onPick) {
        var failed = D.links.filter(function (l) { return l.flags.indexOf("citation_failed") !== -1; }).length;
        var other;
        U.clear(root);
        D.findings.forEach(function (f) {
            var art = U.attrs(U.el("article", "fnd"), { "data-finding": f.id });
            var dl = U.el("dl");
            var pl = U.el("div", "pl");
            f.says.forEach(function (row) {
                U.add(dl, U.el("dt", null, row[0]), U.el("dd", null, row[1]));
            });
            f.tags.forEach(function (tag) {
                pl.appendChild(U.button("chip", tag, function () { onPick(idx.effectByTag[tag] ? "effect" : "cause", tag); }));
            });
            U.add(art, U.el("h3", null, f.id + " · " + f.title), U.el("p", "rule", "Hallada por la " + f.rule + " · enlaces pendientes: " + f.links.join(", ")),
                dl, U.el("p", "res", f.result), pl);
            root.appendChild(art);
        });
        other = U.attrs(U.el("article", "fnd"), { "data-finding": "otros" });
        U.add(other, U.el("h3", null, "Otros avisos de las reglas (no puestos a propósito)"),
            U.el("p", "res", failed + " citas de texto no las reconoció la regla fija: son frases de alarma («suena…», «suenan…») que su vocabulario no incluía. Se leyeron a mano y los enlaces están confirmados; la página lo avisa en cada cita."));
        root.appendChild(other);
    }

    function focusFinding(root, id) {
        Array.prototype.forEach.call(root.querySelectorAll("[data-finding]"), function (art) {
            art.classList.toggle("focus", art.getAttribute("data-finding") === id);
        });
    }

    function results(root, items, onPick) {
        U.clear(root);
        root.hidden = !items.length;
        items.slice(0, 12).forEach(function (item) {
            var li = U.el("li");
            var btn = U.button(null, null, function () { onPick(item.kind === "effect" ? "effect" : "cause", item.tag); });
            U.add(btn, U.el("span", "t", item.tag + " · " + (item.kind === "effect" ? "efecto" : item.kind === "cause" ? "causa" : "causa y efecto")),
                U.el("span", "d", item.desc));
            li.appendChild(btn);
            root.appendChild(li);
        });
    }

    window.CE_PANELS = { empty: empty, cause: cause, effect: effect, coverage: coverage, findings: findings, focusFinding: focusFinding, results: results };
}());
