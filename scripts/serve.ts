// Servidor local com Range (o PMTiles lê por pedaços). Uso: bun scripts/serve.ts [porta] [pasta]
const porta = Number(process.argv[2] || 8765), raiz = process.argv[3] || ".";
Bun.serve({ port: porta, async fetch(req) {
  let p = decodeURIComponent(new URL(req.url).pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = Bun.file(raiz + p);
  if (!(await f.exists())) return new Response("404", { status: 404 });
  const r = req.headers.get("range");
  if (r) {
    const [a, b] = r.replace("bytes=", "").split("-");
    const ini = Number(a), fim = b ? Number(b) : f.size - 1;
    return new Response(f.slice(ini, fim + 1), { status: 206, headers: { "Content-Range": `bytes ${ini}-${fim}/${f.size}`, "Accept-Ranges": "bytes", "Content-Type": f.type } });
  }
  return new Response(f, { headers: { "Accept-Ranges": "bytes" } });
}});
console.log(`http://localhost:${porta}/`);
