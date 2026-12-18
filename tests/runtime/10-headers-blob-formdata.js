// Headers / Blob / File / FormData
const h = new Headers([["b", "2"], ["a", "1"], ["b", "3"]]);
console.log(h.get("b"), h.get("A"), h.has("a"), h.get("missing"));
console.log([...h.entries()].map((p) => p.join("=")).join(","));
h.set("a", "9");
h.append("x-new", "v");
h.delete("b");
console.log([...h.keys()].join(","), [...h.values()].join(","));
const cookies = new Headers();
cookies.append("set-cookie", "a=1");
cookies.append("set-cookie", "b=2");
console.log(cookies.getSetCookie().join("|"), cookies.get("set-cookie"));
console.log(new Headers({ "X-Test": "yes" }).get("x-test"));
try { h.append("bad name", "v"); console.log("no-throw"); }
catch (e) { console.log("header-err", e.name); }

async function main() {
  const blob = new Blob(["hello ", new Uint8Array([119, 111, 114, 108, 100])],
    { type: "Text/Plain" });
  console.log(blob.size, blob.type, blob instanceof Blob);
  console.log(await blob.text());
  console.log(new Uint8Array(await blob.arrayBuffer()).join(","));
  console.log((await blob.bytes()).join(","));
  console.log(await blob.slice(0, 5).text(), blob.slice(6).size);
  const file = new File(["data"], "note.txt",
    { type: "text/plain", lastModified: 1234 });
  console.log(file.name, file.size, file.type.startsWith("text/plain"), file.lastModified,
    file instanceof File, file instanceof Blob);

  const fd = new FormData();
  fd.append("name", "erin");
  fd.append("name", "second");
  fd.append("upload", file);
  fd.set("name", "only");
  console.log(fd.get("name"), fd.getAll("name").length, fd.has("upload"));
  const uploaded = fd.get("upload");
  console.log(uploaded.name, uploaded.size, uploaded instanceof File);
  console.log([...fd.keys()].join(","));
  fd.delete("name");
  console.log(fd.has("name"), fd.get("missing"));
}
main();
