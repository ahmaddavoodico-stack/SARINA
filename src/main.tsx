import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import PublicProductPage from "./PublicProductPage";
import PwaInstall from "./PwaInstall";
import UpdateManager from "./UpdateManager";
import "./styles.css";
import "./sarina-design-system.css";

const isPublicProductRoute = /^\/(product|offer)\/[0-9a-f-]{36}\/?$/i.test(window.location.pathname);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {isPublicProductRoute ? <PublicProductPage /> : <App />}
    <PwaInstall />
    <UpdateManager />
  </React.StrictMode>
);
