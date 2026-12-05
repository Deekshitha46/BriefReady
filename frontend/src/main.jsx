import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";

const el = document.getElementById("root");
if (!el) throw new Error("No root element");
const root = createRoot(el);
root.render(<App />);