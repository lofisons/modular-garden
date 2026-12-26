import "./greet";
import { createRoot } from "react-dom/client";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(<App />);

if (import.meta.env.MODE === "web" && "serviceWorker" in navigator) {
  // Only the published instrument has a cache. Portable HTML is already complete.
  navigator.serviceWorker.register("./garden-worker.js").catch(() => {});
}
