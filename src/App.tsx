import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import "./App.css";

interface CpuStats {
  global_usage: number;
  per_core: number[];
}
interface MemStats {
  total: number;
  used: number;
  free: number;
  swap_total: number;
  swap_used: number;
}
interface NetInterface {
  name: string;
  received: number;
  transmitted: number;
}
interface TempReading {
  label: string;
  temperature: number;
}
interface SystemStats {
  cpu: CpuStats;
  memory: MemStats;
  network: NetInterface[];
  temperatures: TempReading[];
}

interface DataPoint {
  t: number;
  v: number;
}

const MAX_HISTORY = 40;

function formatBytes(bytes: number): string {
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} GB`;
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function usageColor(pct: number): string {
  if (pct >= 90) return "#ef4444";
  if (pct >= 70) return "#f97316";
  return "#00d2ff";
}

export default function App() {
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [cpuHistory, setCpuHistory] = useState<DataPoint[]>([]);
  const [ramHistory, setRamHistory] = useState<DataPoint[]>([]);
  const [error, setError] = useState<string | null>(null);
  const tickRef = useRef(0);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const data = await invoke<SystemStats>("get_system_stats");
        setStats(data);
        setError(null);
        tickRef.current++;
        const t = tickRef.current;
        setCpuHistory((h) => [
          ...h.slice(-(MAX_HISTORY - 1)),
          { t, v: data.cpu.global_usage },
        ]);
        const ramPct = (data.memory.used / data.memory.total) * 100;
        setRamHistory((h) => [
          ...h.slice(-(MAX_HISTORY - 1)),
          { t, v: ramPct },
        ]);
      } catch (e) {
        setError(String(e));
      }
    };
    fetchStats();
    const id = setInterval(fetchStats, 1000);
    return () => clearInterval(id);
  }, []);

  if (error)
    return (
      <div className="loading error">
        Error: {error}
      </div>
    );
  if (!stats)
    return <div className="loading">Iniciando monitor del sistema...</div>;

  const ramPct = (stats.memory.used / stats.memory.total) * 100;
  const swapPct =
    stats.memory.swap_total > 0
      ? (stats.memory.swap_used / stats.memory.swap_total) * 100
      : 0;
  const cpuColor = usageColor(stats.cpu.global_usage);

  return (
    <div className="app">
      <header className="header">
        <div className="header-left">
          <span className="header-icon">⬡</span>
          <h1>Monitor de Rendimiento</h1>
        </div>
        <div className="header-right">
          <span className="live-dot" />
          <span className="live-label">EN VIVO</span>
        </div>
      </header>

      <div className="grid">
        {/* ── CPU ── */}
        <div className="card">
          <div className="card-header">
            <span className="card-label">CPU</span>
            <span className="card-big-value" style={{ color: cpuColor }}>
              {stats.cpu.global_usage.toFixed(1)}%
            </span>
          </div>
          <ResponsiveContainer width="100%" height={110}>
            <AreaChart data={cpuHistory} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="cpuGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={cpuColor} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={cpuColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="t" hide />
              <YAxis domain={[0, 100]} hide />
              <Tooltip
                formatter={(v) => [`${Number(v).toFixed(1)}%`, "CPU"]}
                contentStyle={{
                  background: "#12141e",
                  border: `1px solid ${cpuColor}44`,
                  borderRadius: 6,
                  fontSize: 12,
                }}
                labelStyle={{ display: "none" }}
              />
              <Area
                type="monotone"
                dataKey="v"
                stroke={cpuColor}
                strokeWidth={2}
                fill="url(#cpuGrad)"
                isAnimationActive={false}
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
          <div className="cores-grid">
            {stats.cpu.per_core.slice(0, 16).map((v, i) => (
              <div key={i} className="core-row">
                <span className="core-id">C{i}</span>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${v}%`,
                      background: `linear-gradient(90deg, #0ea5e9, ${usageColor(v)})`,
                    }}
                  />
                </div>
                <span className="core-pct">{v.toFixed(0)}%</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── RAM ── */}
        <div className="card">
          <div className="card-header">
            <span className="card-label">Memoria RAM</span>
            <span className="card-big-value ram-color">{ramPct.toFixed(1)}%</span>
          </div>
          <ResponsiveContainer width="100%" height={110}>
            <AreaChart data={ramHistory} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="ramGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#a855f7" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#a855f7" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="t" hide />
              <YAxis domain={[0, 100]} hide />
              <Tooltip
                formatter={(v) => [`${Number(v).toFixed(1)}%`, "RAM"]}
                contentStyle={{
                  background: "#12141e",
                  border: "1px solid #a855f744",
                  borderRadius: 6,
                  fontSize: 12,
                }}
                labelStyle={{ display: "none" }}
              />
              <Area
                type="monotone"
                dataKey="v"
                stroke="#a855f7"
                strokeWidth={2}
                fill="url(#ramGrad)"
                isAnimationActive={false}
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
          <div className="mem-stats">
            <MemBar
              label="RAM"
              used={stats.memory.used}
              total={stats.memory.total}
              pct={ramPct}
              color="#a855f7"
            />
            {stats.memory.swap_total > 0 && (
              <MemBar
                label="Swap"
                used={stats.memory.swap_used}
                total={stats.memory.swap_total}
                pct={swapPct}
                color="#6366f1"
              />
            )}
            <div className="mem-grid">
              <StatCell label="Usada" value={formatBytes(stats.memory.used)} accent="#a855f7" />
              <StatCell label="Libre" value={formatBytes(stats.memory.free)} accent="#64748b" />
              <StatCell label="Total" value={formatBytes(stats.memory.total)} accent="#64748b" />
              {stats.memory.swap_total > 0 && (
                <StatCell
                  label="Swap"
                  value={`${formatBytes(stats.memory.swap_used)} / ${formatBytes(stats.memory.swap_total)}`}
                  accent="#6366f1"
                />
              )}
            </div>
          </div>
        </div>

        {/* ── Red ── */}
        <div className="card">
          <div className="card-header">
            <span className="card-label">Red</span>
            <span className="card-sublabel">{stats.network.length} interfaces</span>
          </div>
          <div className="net-list">
            {stats.network.length === 0 ? (
              <p className="no-data">Sin interfaces de red detectadas</p>
            ) : (
              stats.network.slice(0, 8).map((iface) => (
                <div key={iface.name} className="net-item">
                  <span className="net-name">{iface.name}</span>
                  <div className="net-io">
                    <span className="rx">↓ {formatBytes(iface.received)}</span>
                    <span className="tx">↑ {formatBytes(iface.transmitted)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* ── Temperaturas ── */}
        <div className="card">
          <div className="card-header">
            <span className="card-label">Temperaturas</span>
            <span className="card-sublabel">{stats.temperatures.length} sensores</span>
          </div>
          <div className="temp-list">
            {stats.temperatures.length === 0 ? (
              <p className="no-data">No disponible en este sistema</p>
            ) : (
              stats.temperatures.map((t, i) => (
                <div key={i} className="temp-item">
                  <span className="temp-label">{t.label}</span>
                  <div className="temp-right">
                    <div className="temp-bar-track">
                      <div
                        className="temp-bar-fill"
                        style={{
                          width: `${Math.min(t.temperature, 100)}%`,
                          background:
                            t.temperature >= 80
                              ? "#ef4444"
                              : t.temperature >= 60
                              ? "#f97316"
                              : "#22c55e",
                        }}
                      />
                    </div>
                    <span
                      className="temp-value"
                      style={{
                        color:
                          t.temperature >= 80
                            ? "#ef4444"
                            : t.temperature >= 60
                            ? "#f97316"
                            : "#22c55e",
                      }}
                    >
                      {t.temperature.toFixed(0)}°C
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MemBar({
  label,
  used,
  total,
  pct,
  color,
}: {
  label: string;
  used: number;
  total: number;
  pct: number;
  color: string;
}) {
  return (
    <div className="mem-bar-row">
      <span className="mem-bar-label">{label}</span>
      <div className="bar-track wide">
        <div className="bar-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="mem-bar-info" style={{ color }}>
        {formatBytes(used)} / {formatBytes(total)}
      </span>
    </div>
  );
}

function StatCell({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className="stat-cell">
      <span className="stat-label">{label}</span>
      <span className="stat-value" style={{ color: accent }}>
        {value}
      </span>
    </div>
  );
}

