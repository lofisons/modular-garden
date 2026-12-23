// node lab/mg.mjs <tool> ['{"json":"arguments"}'] · knock on the door by hand.
const url = process.env.MG_URL ?? "http://127.0.0.1:47822/mcp";
let next = 0;
export async function rpc(method, params, to = url) {
  const r = await fetch(to, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++next, method, params }),
  });
  const { result, error } = await r.json();
  if (error) throw Error(error.message);
  return result;
}
export async function call(name, args = {}, to = url) {
  const { content, isError } = await rpc(
    "tools/call",
    { name, arguments: args },
    to,
  );
  if (isError) throw Error(content[0].text);
  return JSON.parse(content[0].text);
}
if (import.meta.main) {
  const [name, args = "{}"] = process.argv.slice(2);
  try {
    console.log(
      name
        ? JSON.stringify(await call(name, JSON.parse(args)), null, 2)
        : (await rpc("tools/list")).tools.map((t) => t.name).join("\n"),
    );
  } catch (e) {
    console.error(
      e.cause?.code === "ECONNREFUSED"
        ? "La puerta está cerrada. Ejecuta node lab/run.mjs."
        : e.message,
    );
    process.exitCode = 1;
  }
}
