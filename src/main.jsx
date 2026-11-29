import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Ensure transparent overlay windows never flash opaque dark body background before React mounts
try {
  const modeParam = new URLSearchParams(window.location.search).get('mode');
  if (['music', 'toast', 'live', 'loading', 'skills', 'ingame', 'voice'].includes(modeParam)) {
    document.documentElement.classList.add('overlay-mode');
    document.documentElement.style.backgroundColor = 'transparent';
  }
} catch (e) {}

import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error("ErrorBoundary caught error:", error, info);
    this.setState({ info });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 20, color: 'white', background: '#990000', height: '100vh', overflow: 'auto' }}>
          <h1>Something went wrong.</h1>
          <pre style={{ fontSize: '10px', whiteSpace: 'pre-wrap' }}>{this.state.error && this.state.error.stack}</pre>
          <hr style={{ borderColor: '#fff', margin: '20px 0' }} />
          <h3>Component Stack:</h3>
          <pre style={{ fontSize: '10px', whiteSpace: 'pre-wrap' }}>{this.state.info && this.state.info.componentStack}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
