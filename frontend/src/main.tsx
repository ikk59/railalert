import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { SSEProvider } from "@/hooks/useSSE";
import { AuthProvider } from "@/hooks/useAuth";
import "leaflet/dist/leaflet.css";
import "./index.css";
import App from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <SSEProvider>
          <App />
        </SSEProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
