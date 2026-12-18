import { createRoot } from "react-dom/client";
import App from './App';
import "./index.css";

try {
  document.documentElement.style.fontSize = '';
} catch {}

createRoot(document.getElementById("root")!).render(<App />);
