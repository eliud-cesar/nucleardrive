"use client";
import { useState, useEffect, useRef } from "react";

// ── Tipos ──────────────────────────────────────────────────────────────────
interface SimResult {
  tauSeconds: number;
  K: number;
  U0: number;
  T0: number;
  t63: number;
  t95: number;
  t99: number;
  Tss: number;
  safe: boolean;
  Tfunction: (t: number) => number;
}

// ── Constantes de diseño ────────────────────────────────────────────────────
const MAX_SAFE_TAU = 120; // segundos — si τ > 120s la recuperación es "peligrosa"
const MAX_SAFE_T_SS = 150; // °C — si estado estable supera esto → emergencia

// ── Utilidades ─────────────────────────────────────────────────────────────
function calcularLaplace(tau: number, K: number, U0: number, T0: number): SimResult {
  // Solución: T(t) = K·U0·(1 - e^(-t/τ))  [desviación respecto al estado estable]
  // Temperatura real: T_real(t) = T0 + K·U0·(1 - e^(-t/τ))
  const Tss = T0 + K * U0;
  const t63 = tau;                    // 63.2 % de la respuesta
  const t95 = 3 * tau;               // ~95 %
  const t99 = 5 * tau;               // ~99 % (estado estable práctico)
  const safe = tau <= MAX_SAFE_TAU && Tss <= MAX_SAFE_T_SS;
  const Tfunction = (t: number) => T0 + K * U0 * (1 - Math.exp(-t / tau));
  return { tauSeconds: tau, K, U0, T0, t63, t95, t99, Tss, safe, Tfunction };
}

function formatTime(s: number): string {
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const sec = (s % 60).toFixed(0);
  return `${m}m ${sec}s`;
}

// ── Componente de gráfica ASCII/SVG ────────────────────────────────────────
function TempChart({ result }: { result: SimResult }) {
  const W = 460, H = 160;
  const PAD = { top: 12, right: 16, bottom: 32, left: 48 };
  const tMax = result.t99 * 1.1;
  const TMin = result.T0 - 5;
  const TMax = result.Tss + 8;

  const toX = (t: number) => PAD.left + ((t / tMax) * (W - PAD.left - PAD.right));
  const toY = (T: number) => H - PAD.bottom - ((T - TMin) / (TMax - TMin)) * (H - PAD.top - PAD.bottom);

  const points: string[] = [];
  const steps = 120;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * tMax;
    points.push(`${toX(t)},${toY(result.Tfunction(t))}`);
  }

  const color = result.safe ? "#00ff88" : "#ff3333";
  const gridColor = result.safe ? "#003322" : "#330000";

  // Líneas de referencia horizontales
  const yLines = [result.T0, result.T0 + (result.Tss - result.T0) * 0.5, result.Tss];

  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ fontFamily: "'Share Tech Mono', monospace" }}>
      {/* Grid */}
      {yLines.map((T, i) => (
        <line key={i} x1={PAD.left} x2={W - PAD.right} y1={toY(T)} y2={toY(T)}
          stroke={gridColor} strokeWidth="1" strokeDasharray="3,4" />
      ))}
      {/* Eje X */}
      <line x1={PAD.left} x2={W - PAD.right} y1={H - PAD.bottom} y2={H - PAD.bottom} stroke={color} strokeWidth="1" opacity="0.4" />
      {/* Eje Y */}
      <line x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={H - PAD.bottom} stroke={color} strokeWidth="1" opacity="0.4" />
      {/* Curva */}
      <polyline points={points.join(" ")} fill="none" stroke={color} strokeWidth="2.5"
        style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
      {/* Punto τ */}
      <circle cx={toX(result.tauSeconds)} cy={toY(result.Tfunction(result.tauSeconds))}
        r="4" fill={color} style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
      <line x1={toX(result.tauSeconds)} x2={toX(result.tauSeconds)} y1={PAD.top} y2={H - PAD.bottom}
        stroke={color} strokeWidth="1" strokeDasharray="2,3" opacity="0.5" />
      {/* Labels eje Y */}
      {yLines.map((T, i) => (
        <text key={i} x={PAD.left - 4} y={toY(T) + 4} textAnchor="end"
          fontSize="9" fill={color} opacity="0.8">{T.toFixed(0)}°</text>
      ))}
      {/* Labels eje X */}
      {[0, result.tauSeconds, result.t95].map((t, i) => (
        <text key={i} x={toX(t)} y={H - 4} textAnchor="middle"
          fontSize="9" fill={color} opacity="0.7">{formatTime(t)}</text>
      ))}
      {/* Label τ */}
      <text x={toX(result.tauSeconds) + 6} y={toY(result.Tfunction(result.tauSeconds)) - 8}
        fontSize="10" fill={color} fontWeight="bold">τ</text>
    </svg>
  );
}

// ── Panel de medidores animados ────────────────────────────────────────────
function Gauge({ label, value, unit, max, color }: {
  label: string; value: number; unit: string; max: number; color: string
}) {
  const pct = Math.min(value / max, 1);
  const r = 28, cx = 36, cy = 36;
  const circ = 2 * Math.PI * r;
  const dash = pct * circ * 0.75;
  const offset = circ * 0.125;

  return (
    <div className="flex flex-col items-center gap-1">
      <svg width="100" height="100" viewBox="0 0 72 72">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#0a0a0a" strokeWidth="6"
          strokeDasharray={`${circ * 0.75} ${circ * 0.25}`}
          strokeDashoffset={-offset} strokeLinecap="round" />
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth="6"
          strokeDasharray={`${dash} ${circ - dash}`}
          strokeDashoffset={-offset} strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 5px ${color})`, transition: "stroke-dasharray 0.8s ease" }} />
        <text x={cx} y={cy + 5} textAnchor="middle" fontSize="13"
          fill={color} fontFamily="'Share Tech Mono'" fontWeight="bold">
          {value.toFixed(1)}
        </text>
      </svg>
      <span style={{ fontFamily: "'Share Tech Mono'", fontSize: ".9rem", color: "white", opacity: 0.8, letterSpacing: "0.1em" }}>
        {label}<br /><span style={{ opacity: 0.7 }}>{unit}</span>
      </span>
    </div>
  );
}

// ── Línea de log de terminal ───────────────────────────────────────────────
function TerminalLog({ lines }: { lines: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [lines]);
  return (
    <div ref={ref} style={{
      fontFamily: "'Share Tech Mono'", fontSize: "1rem", color: "#00cc66",
      background: "#010f07", border: "1px solid #003311", borderRadius: "4px",
      padding: "8px 10px", height: "120px", overflowY: "auto",
      lineHeight: "1.6"
    }}>
      {lines.map((l, i) => (
        <div key={i} style={{ color: l.startsWith("!!") ? "#ff4444" : l.startsWith(">>") ? "#ffcc00" : "#00cc66" }}>
          {l}
        </div>
      ))}
      <div style={{ animation: "blink 1s step-end infinite" }}>█</div>
    </div>
  );
}

// ── Informacion de como funciona el panel de control ───────────────────────
function InfoPanel() {
    return(
        <p><a target="_blank" href="https://docs.google.com/document/d/1kO6_N1wgRQ7jd4Am0iZCpHrwy8ppBY2z34t8MmnKmJk/edit?usp=sharing"><button className="sim-btn">¿Como funciona el panel de control?</button></a></p>
    )
}

// ── Boton de camaras de seguridad de la planta ─────────────────────────────
function CamerasPlant() {
    return(
        <p><button className="sim-btn">Ver Camaras de seguridad</button></p>
    )
}

// ── Componente principal ───────────────────────────────────────────────────
export default function ReactorSimulator() {
  const [showModal, setShowModal] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [tau, setTau] = useState("10");
  const [K, setK] = useState("50");
  const [U0, setU0] = useState("1");
  const [T0, setT0] = useState("100");
  const [result, setResult] = useState<SimResult | null>(null);
  const [logs, setLogs] = useState<string[]>([
    "SISTEMA INICIADO — PLANTA_NUCLEAR v2.4.1",
    "Esperando parámetros de entrada...",
    "Estado: STANDBY",
  ]);
  const [simulating, setSimulating] = useState(false);
  const [tick, setTick] = useState(0);

  // Reloj
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // Modal de las camaras de seguridad
  useEffect(() => {
    if (showModal) {
      dialogRef.current?.showModal();
    } else {
      dialogRef.current?.close();
    }
  }, [showModal]);
  

  const addLog = (line: string) => setLogs(prev => [...prev.slice(-30), line]);

  const simulate = () => {
    const tauN = parseFloat(tau);
    const KN = parseFloat(K);
    const U0N = parseFloat(U0);
    const T0N = parseFloat(T0);

    if ([tauN, KN, U0N, T0N].some(isNaN) || tauN <= 0 || KN <= 0 || U0N <= 0) {
      addLog("!! ERROR: Parámetros inválidos. Verifique entradas.");
      return;
    }

    setSimulating(true);
    addLog(">> Iniciando cálculo Transformada de Laplace...");

    setTimeout(() => {
      addLog(`   τ = ${tauN}s  |  K = ${KN}  |  U₀ = ${U0N}  |  T₀ = ${T0N}°C`);
    }, 300);
    setTimeout(() => {
      addLog("   Aplicando L{dT/dt} = s·T(s) - T(0)...");
    }, 700);
    setTimeout(() => {
      addLog("   Resolviendo T(s) = K·U₀ / [s·(τs+1)]...");
    }, 1100);
    setTimeout(() => {
      addLog("   Fracciones parciales calculadas...");
    }, 1500);
    setTimeout(() => {
      addLog("   Transformada inversa: T(t) = K·U₀·(1 - e^(-t/τ))");
    }, 1900);
    setTimeout(() => {
      const res = calcularLaplace(tauN, KN, U0N, T0N);
      setResult(res);
      setSimulating(false);
      if (res.safe) {
        addLog(`>> RESULTADO: T_estable = ${res.Tss.toFixed(1)}°C`);
        addLog(`>> Recuperación al 99% en ${formatTime(res.t99)}`);
        addLog(">> ESTADO: SISTEMA NOMINAL ✓");
      } else {
        addLog(`!! ALERTA: T_estable = ${res.Tss.toFixed(1)}°C — EXCEDE LÍMITES`);
        addLog(`!! τ = ${tauN}s — RECUPERACIÓN LENTA`);
        addLog("!! ESTADO: EMERGENCIA NACIONAL QUÍMICA ⚠");
      }
    }, 2400);
  };

  const safe = result?.safe;
  const emergency = result !== null && !safe;

  // Hora del sistema
  const now = new Date();
  const timeStr = now.toTimeString().slice(0, 8);

  useEffect(() => {
  if (!audioRef.current) {
    audioRef.current = new Audio('/sirena.mp3');
    audioRef.current.loop = true;
  }

  if (emergency) {
      audioRef.current.play();
    } else {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [emergency]);

  return (
    <div className="reactor-root" data-emergency={emergency ? "true" : "false"}>
      {/* Fondo */}
      <div className="bg-layer bg-normal" style={{ opacity: emergency ? 0 : 1 }} />
      <div className="bg-layer bg-explosion" style={{ opacity: emergency ? 1 : 0 }} />
      {/* Overlay de ruido */}
      <div className="noise-overlay" />

      {/* Header */}
      <header className="reactor-header">
        <div className="header-left">
          <span className="reactor-logo">☢</span>
          <span className="reactor-title">PLANTA NUCLEAR — CONTROL DE TEMPERATURA</span>
        </div>
        <div className="header-right">
          <span className="sys-time">{timeStr}</span>
          <span className={`status-badge ${emergency ? "emergency" : result ? "ok" : "standby"}`}>
            {emergency ? "⚠ EMERGENCIA" : result ? "● NOMINAL" : "◌ STANDBY"}
          </span>
        </div>
      </header>

      {/* Alerta de emergencia */}
      {emergency && (
        <div className="emergency-banner">
          <span>⚠ EMERGENCIA NACIONAL QUÍMICA ⚠</span>
          <span>⚠ EMERGENCIA NACIONAL QUÍMICA ⚠</span>
          <span>⚠ EMERGENCIA NACIONAL QUÍMICA ⚠</span>
        </div>
      )}
      {result && safe && (
        <div className="ok-banner">
          <span>✓ SISTEMA OK — TEMPERATURA CONTROLADA ✓</span>
        </div>
      )}

      {/* Cuerpo principal */}
      <main className="reactor-main">

        {/* ── Panel izquierdo: Inputs ───────────────────────────────────── */}
        <section className="panel panel-inputs">
          <div className="panel-header">
            <span className="panel-icon">⚙</span>
            PARÁMETROS DEL REACTOR
          </div>

          {/* Ecuación */}
          <div className="equation-box">
            <div className="eq-label">MODELO MATEMÁTICO</div>
            <div className="equation-display">
              τ · dT/dt + T(t) = K · u(t)
            </div>
            <div className="eq-sub">
              Solución: T(t) = K·U₀·(1 − e<sup>−t/τ</sup>)
            </div>
          </div>

          {/* Inputs */}
          <div className="inputs-grid">
            {[
              { id: "tau", label: "τ — Constante de tiempo", unit: "segundos", val: tau, set: setTau, hint: "Velocidad de respuesta del reactor" },
              { id: "K", label: "K — Ganancia del sistema", unit: "adimensional", val: K, set: setK, hint: "Amplificación de la señal de entrada" },
              { id: "U0", label: "U₀ — Magnitud escalón", unit: "adimensional", val: U0, set: setU0, hint: "Intensidad de la perturbación" },
              { id: "T0", label: "T₀ — Temperatura inicial", unit: "°C", val: T0, set: setT0, hint: "Estado estable objetivo" },
            ].map(({ id, label, unit, val, set, hint }) => (
              <div key={id} className="input-group">
                <label className="input-label">{label}</label>
                <div className="input-row">
                  <input
                    type="number"
                    value={val}
                    onChange={e => set(e.target.value)}
                    className="reactor-input"
                    min="0"
                    step="any"
                  />
                  <span className="input-unit">{unit}</span>
                </div>
                <span className="input-hint">{hint}</span>
              </div>
            ))}
          </div>

          <button
            onClick={simulate}
            disabled={simulating}
            className={`sim-btn ${simulating ? "loading" : ""}`}
          >
            {simulating ? "CALCULANDO..." : "▶ EJECUTAR SIMULACIÓN"}
          </button>

          {/* Terminal log */}
          <div className="log-label">LOG DEL SISTEMA</div>
          <TerminalLog lines={logs} />

          <InfoPanel/>
          
          {/* {result && ( */}
            <button onClick={() => setShowModal(true)} className="modal-btn">
              ◈ VER CAMARAS DE SEGURIDAD DE LA PLANTA
            </button>
          {/* )} */}

        </section>

        {/* ── Panel derecho: Control visual ────────────────────────────── */}
        <section className="panel panel-control">
          <div className="panel-header">
            <span className="panel-icon">◈</span>
            CENTRO DE CONTROL
          </div>

          {/* Medidores */}
          <div className="gauges-row">
            <Gauge label="TEMP" unit="°C" value={result ? result.Tss : parseFloat(T0) || 100}
              max={300} color={emergency ? "#ff3333" : "#00ff88"} />
            <Gauge label="τ" unit="s" value={result ? result.tauSeconds : parseFloat(tau) || 60}
              max={300} color={emergency ? "#ff6600" : "#00ccff"} />
            <Gauge label="K·U₀" unit="ganancia" value={result ? result.K * result.U0 : 0}
              max={300} color={emergency ? "#ff0066" : "#ffcc00"} />
            <Gauge label="ESTAB" unit="%" value={result ? 99 : 0} max={100}
              color={emergency ? "#ff3333" : "#00ff88"} />
          </div>

          {/* Gráfica */}
          <div className="chart-container">
            <div className="chart-label">CURVA DE RECUPERACIÓN T(t) = K·U₀·(1 − e<sup>−t/τ</sup>)</div>
            {result
              ? <TempChart result={result} />
              : <div className="chart-placeholder">
                  <span>SIN DATOS — EJECUTE SIMULACIÓN</span>
                </div>
            }
          </div>

          {/* Resultados numéricos */}
          {result && (
            <div className="results-grid">
              {[
                { label: "T. ESTABLE", value: `${result.Tss.toFixed(2)} °C` },
                { label: "RECUP. 63%", value: formatTime(result.t63) },
                { label: "RECUP. 95%", value: formatTime(result.t95) },
                { label: "RECUP. 99%", value: formatTime(result.t99) },
              ].map(({ label, value }) => (
                <div key={label} className={`result-card ${emergency ? "danger" : "nominal"}`}>
                  <span className="result-label">{label}</span>
                  <span className="result-value">{value}</span>
                </div>
              ))}
            </div>
          )}

          {/* Reactor visual animado */}
          <div className="reactor-visual">
            <ReactorDiagram emergency={emergency} active={!!result} />
          </div>
        </section>
      </main>

      <dialog
        ref={dialogRef}
        onClick={(e) => {
          if (e.target === dialogRef.current) setShowModal(false);
        }}
        style={{
          background: "transparent",
          border: "none",
          padding: 0,
          maxWidth: "50vw",
          width: "50vw",
        }}
      >
        <img
          src={emergency ? "/planta-explosion.png" : "/planta-normal.png"}
          alt={emergency ? "Estado de emergencia" : "Estado normal"}
          style={{ width: "100%", borderRadius: "8px", display: "block" }}
        />
      </dialog>

      <style>{`
        body {
          margin: 0;
        }
        /* ─── Reset / Base ──────────────────────────────── */
        .reactor-root {
          min-height: 100vh;
          position: relative;
          overflow: hidden;
          color: #00ff88;
          font-family: 'Share Tech Mono', monospace;
        }

        /* ─── Fondos ────────────────────────────────────── */
        .bg-layer {
          position: fixed; inset: 0;
          background-size: cover;
          background-position: center;
          transition: opacity 1.2s ease;
          z-index: 0;
        }
        .bg-normal {
          background-image:
            linear-gradient(rgba(0,8,4,0) 0%, rgba(0,15,8,0) 50%),
            url('/planta-normal.png');
        }
        .bg-explosion {
          background-image:
            linear-gradient(rgba(60,0,0,0.55) 0%, rgba(20,0,0,0.7) 100%),
            url('/planta-explosion.png');
          animation: ${emergency ? 'explosionPulse 0.8s ease-in-out infinite' : 'none'};
        }
        @keyframes explosionPulse {
          0%,100% { filter: brightness(1) saturate(1.5); }
          50% { filter: brightness(1.4) saturate(2.5) hue-rotate(-10deg); }
        }

        .noise-overlay {
          position: fixed; inset: 0; z-index: 1; pointer-events: none;
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.04'/%3E%3C/svg%3E");
          opacity: 0.35;
        }

        /* ─── Header ────────────────────────────────────── */
        .reactor-header {
          position: relative; z-index: 10;
          display: flex; justify-content: space-between; align-items: center;
          padding: 10px 24px;
          border-bottom: 1px solid #003322;
          background: rgba(0,5,3,0.85);
          backdrop-filter: blur(8px);
        }
        .header-left { display: flex; align-items: center; gap: 12px; }
        .reactor-logo {
          font-size: 30px; color: #00ff88;
          animation: spin 8s linear infinite;
          display: inline-block;
          filter: drop-shadow(0 0 8px #00ff88);
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        .reactor-title {
          font-family: 'Orbitron', sans-serif;
          font-size: 13px; letter-spacing: 0.15em;
          color: #00ff88;
          text-shadow: 0 0 12px #00ff8866;
        }
        .header-right { display: flex; align-items: center; gap: 16px; }
        .sys-time { font-size: 1rem; color: #00aa55; opacity: 0.9; }
        .status-badge {
          font-family: 'Orbitron', monospace;
          font-size: 10px; padding: 4px 10px;
          border-radius: 2px; letter-spacing: 0.1em;
          border: 1px solid currentColor;
        }
        .status-badge.standby { color: #446655; border-color: #223322; }
        .status-badge.ok { color: #00ff88; border-color: #00ff88; text-shadow: 0 0 8px #00ff88; }
        .status-badge.emergency { color: #ff3333; border-color: #ff3333; animation: badgePulse 0.5s ease-in-out infinite; }
        @keyframes badgePulse { 50% { opacity: 0.4; } }

        /* ─── Banners ───────────────────────────────────── */
        .emergency-banner {
          position: relative; z-index: 10;
          display: flex; gap: 48px; overflow: hidden;
          background: #1a0000; border-bottom: 2px solid #ff3333;
          padding: 8px 0; font-family: 'Orbitron', monospace;
          font-size: 13px; color: #ff3333;
          letter-spacing: 0.2em; white-space: nowrap;
          animation: marquee 4s linear infinite;
          text-shadow: 0 0 12px #ff3333;
        }
        @keyframes marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-33.33%); }
        }
        .ok-banner {
          position: relative; z-index: 10;
          text-align: center; padding: 6px;
          background: rgba(0,30,15,0.9);
          border-bottom: 1px solid #00ff88;
          font-family: 'Orbitron', monospace;
          font-size: 12px; color: #00ff88;
          letter-spacing: 0.2em;
          text-shadow: 0 0 10px #00ff88;
        }

        /* ─── Layout principal ──────────────────────────── */
        .reactor-main {
          position: relative; z-index: 5;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 0;
          min-height: calc(100vh - 52px);
        }
        @media (max-width: 900px) {
          .reactor-main { grid-template-columns: 1fr; }
        }

        /* ─── Paneles ───────────────────────────────────── */
        .panel {
          padding: 20px;
          border-right: 1px solid #002211;
          background: rgba(0,6,4,0.6);
          backdrop-filter: blur(12px);
          overflow-y: auto;
          // max-height: calc(100vh - 52px);
        }
        .panel-control { border-right: none; }
        .panel-header {
          font-family: 'Orbitron', monospace;
          font-size: 11px; letter-spacing: 0.2em;
          color: #00ff88; margin-bottom: 16px;
          padding-bottom: 8px;
          border-bottom: 1px solid #003322;
          display: flex; align-items: center; gap: 8px;
        }
        .panel-icon { font-size: 14px; opacity: 0.8; }

        /* ─── Ecuación ──────────────────────────────────── */
        .equation-box {
          background: rgba(0,20,12,0.6);
          border: 1px solid #003322;
          border-radius: 4px;
          padding: 12px 16px;
          margin-bottom: 16px;
        }
        .eq-label {
          font-size: 0.75rem; letter-spacing: 0.15em;
          color: white; margin-bottom: 6px;
        }
        .equation-display {
          font-family: 'VT323', monospace;
          font-size: 20px; color: #00ff88;
          text-shadow: 0 0 10px #00ff8855;
          margin-bottom: 4px;
        }
        .eq-sub { font-size: 0.75rem; color: white; opacity: 0.6; }

        /* ─── Inputs ────────────────────────────────────── */
        .inputs-grid { display: flex; flex-direction: column; gap: 12px; margin-bottom: 16px; }
        .input-group { display: flex; flex-direction: column; gap: 3px; margin-bottom: 1rem;}
        .input-label {
          font-size: 1rem; letter-spacing: 0.1em;
          color: white;
        }
        .input-row { display: flex; align-items: center; gap: 8px; }
        .reactor-input {
          flex: 1;
          background: rgba(0,20,12,0.8);
          border: 1px solid #003322;
          border-radius: 3px;
          color: #00ff88;
          font-family: 'Share Tech Mono', monospace;
          font-size: 1.2rem;
          padding: 8px 16px;
          outline: none;
          transition: border-color 0.2s, box-shadow 0.2s;
        }
        .reactor-input:focus {
          border-color: #00ff88;
          box-shadow: 0 0 8px #00ff8833;
        }
        .reactor-input::-webkit-inner-spin-button { opacity: 0.3; }
        .input-unit { font-size: 10px; color: #9df5c9; white-space: nowrap; }
        .input-hint { font-size: 0.6rem; color: white; opacity: 0.5; letter-spacing: 0.05em; }

        /* ─── Botón ─────────────────────────────────────── */
        .sim-btn {
          width: 100%; padding: 12px;
          background: transparent;
          border: 1px solid #00ff88;
          color: #00ff88;
          font-family: 'Orbitron', monospace;
          font-size: 12px; letter-spacing: 0.15em;
          cursor: pointer; border-radius: 3px;
          transition: all 0.2s;
          text-shadow: 0 0 8px #00ff8888;
          margin-bottom: 12px;
        }
        .sim-btn:hover:not(:disabled) {
          background: rgba(0,255,136,0.08);
          box-shadow: 0 0 16px #00ff8844;
        }
        .sim-btn:disabled {
          opacity: 0.5; cursor: not-allowed;
          animation: loadingPulse 1s ease-in-out infinite;
        }
        @keyframes loadingPulse { 50% { opacity: 0.2; } }

        /* ─── Log ───────────────────────────────────────── */
        .log-label {
          font-size: 9px; color: #004422;
          letter-spacing: 0.15em; margin-bottom: 4px;
        }
        @keyframes blink { 50% { opacity: 0; } }

        /* ─── Medidores ─────────────────────────────────── */
        .gauges-row {
          display: flex; justify-content: space-around;
          margin-bottom: 16px;
          padding: 12px;
          background: rgba(0,15,10,0.5);
          border: 1px solid #002211;
          border-radius: 4px;
        }

        /* ─── Gráfica ───────────────────────────────────── */
        .chart-container {
          background: rgba(0,10,6,0.7);
          border: 1px solid #002211;
          border-radius: 4px;
          padding: 10px;
          margin-bottom: 12px;
        }
        .chart-label {
          font-size: 9px; color: #005533;
          letter-spacing: 0.1em; margin-bottom: 6px;
        }
        .chart-placeholder {
          height: 120px; display: flex;
          align-items: center; justify-content: center;
          color: #003322; font-size: 11px; letter-spacing: 0.1em;
        }

        /* ─── Resultados ────────────────────────────────── */
        .results-grid {
          display: grid; grid-template-columns: 1fr 1fr;
          gap: 8px; margin-bottom: 12px;
        }
        .result-card {
          padding: 10px 12px;
          border-radius: 3px;
          border: 1px solid;
        }
        .result-card.nominal {
          border-color: #003322;
          background: rgba(0,20,12,0.5);
        }
        .result-card.danger {
          border-color: #440000;
          background: rgba(20,0,0,0.5);
          animation: dangerPulse 1s ease-in-out infinite;
        }
        @keyframes dangerPulse { 50% { border-color: #ff3333; } }
        .result-label { display: block; font-size: 0.8rem; color: #4bc98a; opacity: 0.8;letter-spacing: 0.1em; margin-bottom: 8px; }
        .result-value { display: block; font-size: 1rem; color: #00ff88; }
        .result-card.danger .result-value { color: #ff4444; text-shadow: 0 0 8px #ff4444; }

        /* ─── Reactor diagram ───────────────────────────── */
        .reactor-visual {
          display: flex; justify-content: center;
          padding: 8px 0;
        }

        
        /* ─── MODAL ───────────────────────────── */
        dialog::backdrop {
          background: rgba(0, 0, 0, 0.75);
          backdrop-filter: blur(4px);
        }

        .modal-btn {
          width: 100%; padding: 10px;
          background: transparent;
          border: 1px solid #00ff88;
          color: #00ff88;
          font-family: 'Orbitron', monospace;
          font-size: 11px; letter-spacing: 0.15em;
          cursor: pointer; border-radius: 3px;
          margin-bottom: 10px;
          transition: all 0.2s;
        }
      `}</style>
    </div>
  );
}

// ── Diagrama SVG animado del reactor ──────────────────────────────────────
function ReactorDiagram({ emergency, active }: { emergency: boolean; active: boolean }) {
  const c = emergency ? "#ff3333" : "#00ff88";
  const dim = emergency ? "#660000" : "#003322";
  const glow = emergency ? "drop-shadow(0 0 6px #ff3333)" : "drop-shadow(0 0 6px #00ff88)";

  return (
    <svg width="220" height="180" viewBox="0 0 220 180" style={{ fontFamily: "'Share Tech Mono'" }}>
      {/* Base */}
      <rect x="60" y="140" width="100" height="12" rx="2" fill={dim} stroke={c} strokeWidth="1" />
      {/* Cuerpo del reactor */}
      <rect x="75" y="60" width="70" height="85" rx="6" fill="rgba(0,0,0,0.6)" stroke={c} strokeWidth="1.5"
        style={{ filter: glow }} />
      {/* Tapa */}
      <ellipse cx="110" cy="60" rx="35" ry="8" fill={dim} stroke={c} strokeWidth="1.5" />
      {/* Núcleo */}
      <rect x="90" y="80" width="40" height="50" rx="3" fill={dim} stroke={c} strokeWidth="1"
        opacity="0.8" />
      {/* Barras de control */}
      {[98, 106, 114, 122].map((x, i) => (
        <rect key={i} x={x} y={active ? 78 : 70} width="4" height={active ? 44 : 30}
          fill={c} rx="1" opacity="0.7"
          style={{ filter: glow, transition: "all 0.5s ease" }} />
      ))}
      {/* Tuberías */}
      <line x1="75" y1="90" x2="50" y2="90" stroke={c} strokeWidth="3" strokeLinecap="round" />
      <line x1="50" y1="90" x2="50" y2="120" stroke={c} strokeWidth="3" strokeLinecap="round" />
      <line x1="145" y1="100" x2="170" y2="100" stroke={c} strokeWidth="3" strokeLinecap="round" />
      <line x1="170" y1="100" x2="170" y2="130" stroke={c} strokeWidth="3" strokeLinecap="round" />
      {/* Vapor animado */}
      {active && (
        <>
          <circle cx="110" cy="48" r="3" fill={c} opacity="0.6"
            style={{ animation: "steam1 1.5s ease-in-out infinite" }} />
          <circle cx="104" cy="42" r="2" fill={c} opacity="0.4"
            style={{ animation: "steam1 1.5s ease-in-out infinite 0.3s" }} />
          <circle cx="116" cy="44" r="2.5" fill={c} opacity="0.5"
            style={{ animation: "steam1 1.5s ease-in-out infinite 0.7s" }} />
        </>
      )}
      {/* Indicadores */}
      {[1, 2, 3].map(i => (
        <circle key={i} cx={155 + i * 10} cy="75" r="3"
          fill={active ? c : dim}
          style={{ filter: active ? glow : "none", animation: active ? `blink ${0.5 + i * 0.3}s step-end infinite` : "none" }} />
      ))}
      {/* Label */}
      <text x="110" y="170" textAnchor="middle" fontSize="9" fill={c} opacity="0.6"
        letterSpacing="0.1em">
        {emergency ? "REACTOR — CRÍTICO" : active ? "REACTOR — ACTIVO" : "REACTOR — STANDBY"}
      </text>
      <style>{`
        @keyframes steam1 {
          0% { transform: translateY(0); opacity: 0.6; }
          100% { transform: translateY(-18px); opacity: 0; }
        }
        @keyframes blink { 50% { opacity: 0.1; } }
      `}</style>
    </svg>
  );
}