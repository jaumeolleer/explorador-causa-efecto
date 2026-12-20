(function () {
    "use strict";

    function el(tag, cls, text) {
        var node = document.createElement(tag);
        if (cls) {
            node.className = cls;
        }
        if (text !== undefined && text !== null) {
            node.textContent = text;
        }
        return node;
    }

    function add(parent) {
        var i;
        var child;
        for (i = 1; i < arguments.length; i += 1) {
            child = arguments[i];
            if (child === null || child === undefined || child === false) {
                continue;
            }
            parent.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
        }
        return parent;
    }

    function clear(node) {
        while (node.firstChild) {
            node.removeChild(node.firstChild);
        }
        return node;
    }

    function attrs(node, map) {
        var keys = Object.keys(map);
        var i;
        for (i = 0; i < keys.length; i += 1) {
            node.setAttribute(keys[i], String(map[keys[i]]));
        }
        return node;
    }

    function button(cls, text, handler) {
        var node = el("button", cls, text);
        node.setAttribute("type", "button");
        if (handler) {
            node.addEventListener("click", handler);
        }
        return node;
    }

    window.CE_U = { el: el, add: add, clear: clear, attrs: attrs, button: button };
}());
