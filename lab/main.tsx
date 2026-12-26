import "./english";
import { createRoot } from "react-dom/client";
import { App } from "../src/web/App";
import { Desk } from "./Desk";
import "./desk.css";

createRoot(document.getElementById("root")!).render(
  <App above={(garden) => <Desk garden={garden} />} />,
);
