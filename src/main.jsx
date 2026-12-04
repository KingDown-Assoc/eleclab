import React from "react";
import { createRoot } from "react-dom/client";
import ElecLab from "./ElecLab.jsx";
import "./index.css";

// Without a boundary, a render error unmounts the whole app and leaves a blank dark page (issue #3).
// Inline styles: the app's CSS is rendered by <ElecLab /> and goes away with it.
class ErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    const restart = (clear) => {
      if (clear) try { localStorage.removeItem("eleclab:work"); } catch (e) {}
      window.location.replace(window.location.pathname + window.location.search);
    };
    const btn = { font: "inherit", padding: "10px 16px", margin: "0 8px 8px 0", borderRadius: 10, cursor: "pointer" };
    return (
      <div role="alert" style={{ maxWidth: 560, margin: "0 auto", padding: "15vh 24px 24px", color: "#e6edf7", font: "16px/1.5 system-ui, sans-serif" }}>
        <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>Oups, ÉlecLab a planté.</h1>
        <p style={{ margin: "0 0 20px" }}>Recharge la page. Si le problème revient, repars d'un circuit vide : le circuit en cours sera effacé (tes missions et tes circuits sauvegardés sont conservés).</p>
        <button style={btn} onClick={() => restart(false)}>Recharger</button>
        <button style={btn} onClick={() => restart(true)}>Repartir d'un circuit vide</button>
      </div>
    );
  }
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <ElecLab />
    </ErrorBoundary>
  </React.StrictMode>
);
