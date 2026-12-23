/* The page's end of the door. Orders come in as server events and each answer
   goes back in a POST. The garden stays in the page, with its clock. */
export type Line =
  | { state: "connecting" }
  | { state: "open"; url: string }
  | { state: "replaced" };
type Answer = (name: string, args: Record<string, unknown>) => Promise<unknown>;

export function connect(answer: Answer, listen: (line: Line) => void) {
  let source: EventSource | undefined;
  function start(take: boolean) {
    source?.close();
    const s = (source = new EventSource(
      "/stage/events" + (take ? "?take=1" : ""),
    ));
    let page = "";
    s.addEventListener("hello", (e) => {
      const data = JSON.parse((e as MessageEvent).data);
      page = data.page;
      listen({ state: "open", url: data.url });
    });
    s.addEventListener("replaced", () => {
      s.close();
      listen({ state: "replaced" });
    });
    s.addEventListener("call", async (e) => {
      const { id, name, args } = JSON.parse((e as MessageEvent).data);
      let body: { result: unknown } | { error: string };
      try {
        body = { result: await answer(name, args) };
      } catch (x) {
        body = { error: x instanceof Error ? x.message : String(x) };
      }
      await fetch("/stage/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page, id, ...body }),
      }).catch(() => {});
    });
    // EventSource tries again by itself when the door comes back.
    s.onerror = () => {
      if (source === s && s.readyState !== EventSource.CLOSED)
        listen({ state: "connecting" });
    };
  }
  start(false);
  return { take: () => start(true), close: () => source?.close() };
}
