// RT6 React proof (CLI): real react 19.2.5 + react-dom/server
// (node production CJS, vendored in react_fixtures/ -- see
// PROVENANCE.md there) under tok-js, differential vs Node/Bun
// with identical stdout. Classic JSX runtime shape: the app
// is written with React.createElement calls, exactly what a
// classic-runtime JSX transform emits; no bundler involved.
process.env.NODE_ENV = "production";
const path = require("node:path");
const { createRequire } = require("node:module");
const fixtureRequire = createRequire(
  path.join(__dirname, "react_fixtures", "anchor.js"));
const React = fixtureRequire("react");
const ReactDOM = fixtureRequire("react-dom");
const ReactDOMServer = fixtureRequire("react-dom/server");
const ReactDOMClient = fixtureRequire("react-dom/client");
const h = React.createElement;

console.log("versions", React.version, ReactDOM.version,
  ReactDOMServer.version);
console.log("shape", typeof React.useState,
  typeof React.useEffect, typeof ReactDOM.createPortal,
  typeof ReactDOMClient.createRoot,
  typeof ReactDOMServer.renderToString,
  typeof ReactDOMServer.renderToStaticMarkup);

const Theme = React.createContext("light");

function Counter(props) {
  const [count] = React.useState(props.start);
  const doubled = React.useMemo(() => count * 2, [count]);
  const theme = React.useContext(Theme);
  // Effects do not run during server rendering.
  React.useEffect(() => { console.log("effect-ran"); }, []);
  return h("section", { className: "counter", "data-theme": theme },
    h("h2", null, props.title),
    h("p", { id: "count" }, "count:", count, " doubled:", doubled),
    h("button", { type: "button", onClick: () => {} },
      "increment"));
}

function ItemList(props) {
  return h("ul", { className: "items" },
    props.items.map((item) =>
      h("li", { key: item.id, "data-id": item.id },
        item.label, item.done ? h("em", null, " done") : null)));
}

function App() {
  const items = [
    { id: "a", label: "alpha", done: true },
    { id: "b", label: "beta & <gamma>", done: false },
    { id: "c", label: "delta", done: false },
  ];
  return h(Theme.Provider, { value: "dark" },
    h("div", {
        id: "app",
        style: { color: "red", marginTop: 4, opacity: 0.5 },
      },
      h(Counter, { title: "Hits", start: 41 }),
      h(ItemList, { items }),
      h(React.Fragment, null,
        h("span", null, "frag-1"),
        h("span", null, "frag-2")),
      false,
      null,
      h("input", { type: "checkbox", checked: true, readOnly: true }),
      h("br", null)));
}

console.log("renderToString:");
console.log(ReactDOMServer.renderToString(h(App)));
console.log("renderToStaticMarkup:");
console.log(ReactDOMServer.renderToStaticMarkup(h(App)));
console.log("element-shape",
  React.isValidElement(h(App)),
  h("div", { key: "k" }).key,
  typeof h(App).type);
