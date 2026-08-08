import React from "react";
import "./App.css";
import HomePage from "./pages/HomePage";

function App() {
  return (
    <div className="app">
      <header className="site-header">
        <span className="logo" aria-hidden="true">
          🏠
        </span>
        <h1>StayFinder</h1>
      </header>
      <HomePage />
    </div>
  );
}

export default App;
