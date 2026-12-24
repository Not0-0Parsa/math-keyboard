import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import jquery from "jquery";
import "../node_modules/mathquill/build/mathquill.css";
import "./index.css";
import { App } from "./App";

(window as any).jQuery = jquery;
(window as any).$ = jquery;

import("../node_modules/mathquill/build/mathquill.min.js").then(() => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
});
