(function () {
    "use strict";

    var U = window.CE_U;

    function cellInfo(links) {
        var letters = [];
        var pending = 0;
        var corrected = 0;
        var i;
        var ordered = links.slice().sort(function (a, b) {
            return (b.xlsx ? 1 : 0) - (a.xlsx ? 1 : 0);
        });
        for (i = 0; i < ordered.length; i += 1) {
            if (letters.indexOf(ordered[i].letter) === -1) {
                letters.push(ordered[i].letter);
            }
            if (ordered[i].review === "pending") {
                pending += 1;
            } else if (ordered[i].review === "corrected") {
                corrected += 1;
            }
        }
        return {
            text: letters.join("|"),
            state: pending > 0 ? (letters.length > 1 ? "conflict" : "pending") : (corrected > 0 ? "corrected" : "confirmed")
        };
    }

    function resetText(cause) {
        return cause.reset === null ? "sin escrito" : cause.reset;
    }

    function build(table, D, idx, onCause, onEffect) {
        var thead = U.el("thead");
        var head = U.el("tr");
        var body = U.el("tbody");
        var refs = { rows: [], heads: {}, wrap: table.parentNode };
        var th;
        U.add(head, U.attrs(U.el("th", "cause", "Causa"), { scope: "col" }),
            U.attrs(U.el("th", "info", "Umbral"), { scope: "col" }),
            U.attrs(U.el("th", "info", "Rearme"), { scope: "col" }));
        D.effects.forEach(function (effect) {
            var btn = U.button("", effect.tag, function () { onEffect(effect.tag); });
            btn.setAttribute("title", effect.desc + (effect.in_plant ? "" : " (este tag no está en la planta)"));
            th = U.attrs(U.el("th", effect.in_plant ? "eff" : "eff unknown"), { scope: "col", "data-tag": effect.tag });
            U.add(th, btn);
            refs.heads[effect.tag] = th;
            head.appendChild(th);
        });
        thead.appendChild(head);
        D.causes.forEach(function (cause) {
            var tr = U.el("tr");
            var row = { tr: tr, tag: cause.tag, cells: {} };
            var first = U.attrs(U.el("th", "cause"), { scope: "row" });
            var btn = U.button("rowbtn", null, function () { onCause(cause.tag); });
            U.add(btn, U.el("span", "t", cause.tag), U.el("span", "d", cause.desc));
            first.appendChild(btn);
            tr.appendChild(first);
            U.add(tr, U.el("td", "info", cause.threshold),
                U.attrs(U.el("td", cause.reset === null ? "info warn" : "info", resetText(cause)),
                    { title: cause.reset === "manual" ? "Manual: lo rearma una persona, desde el SCADA o con un pulsador local" :
                        (cause.reset === "auto" ? "Auto: se rearma solo al normalizarse" : "Sin condición de rearme escrita") }));
            D.effects.forEach(function (effect) {
                var links = idx.pair[cause.tag + "|" + effect.tag] || [];
                var td = U.el("td", "c");
                var info;
                if (links.length) {
                    info = cellInfo(links);
                    td.className = "c c-" + info.state;
                    td.textContent = info.text;
                    td.setAttribute("title", cause.tag + " → " + effect.tag + ": " + info.text + " (" + info.state + ")");
                    td.addEventListener("click", function () { onCause(cause.tag, effect.tag); });
                }
                row.cells[effect.tag] = td;
                tr.appendChild(td);
            });
            refs.rows.push(row);
            body.appendChild(tr);
        });
        U.clear(table);
        U.add(table, U.el("caption", "sr", "Matriz causa-efecto de la planta de ejemplo"), thead, body);
        return refs;
    }

    function reveal(wrap, tr) {
        var top = tr.offsetTop;
        var bottom = top + tr.offsetHeight;
        if (!wrap || top < wrap.scrollTop + 110 || bottom > wrap.scrollTop + wrap.clientHeight) {
            wrap.scrollTop = Math.max(0, top - wrap.clientHeight / 2);
        }
    }

    function update(refs, st) {
        var sel = st.sel;
        refs.rows.forEach(function (row, i) {
            row.tr.classList.toggle("lit", !!sel && sel.kind === "cause" && sel.tag === row.tag);
            row.tr.classList.toggle("rv", i < st.marks);
            Object.keys(row.cells).forEach(function (tag) {
                row.cells[tag].classList.toggle("col-lit", !!sel && sel.kind === "effect" && sel.tag === tag);
            });
        });
        Object.keys(refs.heads).forEach(function (tag) {
            refs.heads[tag].classList.toggle("col-lit", !!sel && sel.kind === "effect" && sel.tag === tag);
        });
        if (sel && sel.kind === "cause" && refs.wrap) {
            refs.rows.forEach(function (row) {
                if (row.tag === sel.tag) {
                    reveal(refs.wrap, row.tr);
                }
            });
        }
    }

    function buildList(container, D, idx, onCause) {
        var buttons = {};
        U.clear(container);
        D.causes.forEach(function (cause) {
            var n = (idx.byCause[cause.tag] || []).length;
            var btn = U.button("", null, function () { onCause(cause.tag); });
            U.add(btn, U.el("span", "t", cause.tag), U.el("span", "n", n + (n === 1 ? " efecto" : " efectos")), U.el("span", "d", cause.desc));
            buttons[cause.tag] = btn;
            container.appendChild(btn);
        });
        return buttons;
    }

    function updateList(buttons, st) {
        Object.keys(buttons).forEach(function (tag) {
            buttons[tag].classList.toggle("on", !!st.sel && st.sel.kind === "cause" && st.sel.tag === tag);
        });
    }

    window.CE_MATRIX = { build: build, update: update, buildList: buildList, updateList: updateList, cellInfo: cellInfo };
}());
