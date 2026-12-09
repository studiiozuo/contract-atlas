import "./shim";
import { createRoot } from "react-dom/client";
import { AppShell } from "@/components/app-shell";

document.documentElement.classList.add("dark");
createRoot(document.getElementById("root")!).render(<AppShell />);
