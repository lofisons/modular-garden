import { createRoot } from "react-dom/client";
import { App } from "../src/desktop/App";
import { Desk } from "./Desk";
import "./desk.css";

createRoot(document.getElementById("root")!).render(
  <App above={(garden) => <Desk garden={garden} />} />,
);
