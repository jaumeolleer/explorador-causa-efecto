(function () {
    "use strict";

    // Demo mode (?demo=1&t=<ms>): the whole page state is a pure function of t, so a capture can ask for any frame.
    var DOC_END = 3000;
    var MARK_END = 6000;
    var OBJECT_AT = 6600;
    var HOVER_AT = 8500;
    var CAUSE_AT = 10300;
    var TRIP_AT = 12500;
    var FINDINGS_AT = 16000;
    var END = 20000;

    function state(t, cfg, rows) {
        var ms = Number(t);
        var total = rows > 0 ? rows : 0;
        var st = { t: 0, phase: "doc", view: "matriz", marks: 0, sel: null, focus: null, trip: false, hover: null, finding: null, caption: "doc" };
        if (!(ms >= 0)) {
            ms = 0;
        }
        st.t = ms;
        if (ms < DOC_END) {
            return st;
        }
        if (ms < MARK_END) {
            st.phase = "marks";
            st.caption = "marks";
            st.marks = Math.min(total, Math.floor((ms - DOC_END) / (MARK_END - DOC_END) * total));
            return st;
        }
        st.marks = total;
        st.view = "planta";
        if (ms < FINDINGS_AT) {
            if (ms < CAUSE_AT) {
                st.phase = "object";
                st.caption = "object";
                st.sel = ms >= OBJECT_AT ? { kind: "effect", tag: cfg.object } : null;
                st.hover = ms >= HOVER_AT ? { from: cfg.hover, to: cfg.object, pending: true } : null;
                return st;
            }
            st.phase = "trace";
            st.caption = ms >= TRIP_AT ? "trip" : "trace";
            st.sel = { kind: "cause", tag: cfg.cause };
            st.trip = ms >= TRIP_AT;
            return st;
        }
        st.phase = "findings";
        st.view = "matriz";
        st.caption = "findings";
        st.sel = { kind: "effect", tag: cfg.effect };
        st.finding = cfg.finding;
        return st;
    }

    var api = { state: state, DOC_END: DOC_END, MARK_END: MARK_END, OBJECT_AT: OBJECT_AT, HOVER_AT: HOVER_AT, CAUSE_AT: CAUSE_AT, TRIP_AT: TRIP_AT,
        FINDINGS_AT: FINDINGS_AT, END: END };
    if (typeof window !== "undefined") {
        window.CE_DEMO = api;
    }
    if (typeof module !== "undefined") {
        module.exports = api;
    }
}());
