import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initMonacoLocally } from "./services/monacoSetup";
import "./index.css";
import App from "./App";

initMonacoLocally();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
