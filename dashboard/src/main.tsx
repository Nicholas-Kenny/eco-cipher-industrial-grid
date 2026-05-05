import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type EdgeStatus = "VERIFIED" | "WARNING" | "ANOMALY";
type ScenarioKey = "clear" | "organic" | "anomaly" | "emission" | "energy";
type ViewKey = "overview" | "edge-ai" | "hardware" | "matchmaker" | "zkgrid" | "exchange" | "proofs" | "reports";
type SimulationStepKey = "sense" | "validate" | "hash" | "upload" | "match" | "report";
type SimulationTone = "verified" | "warning" | "anomaly" | "neutral";

const HardwareSimulationView = lazy(() => import("./three/HardwareSimulationView"));

function isViewKey(value: string | null): value is ViewKey {
  return value === "overview" ||
    value === "edge-ai" ||
    value === "hardware" ||
    value === "matchmaker" ||
    value === "zkgrid" ||
    value === "exchange" ||
    value === "proofs" ||
    value === "reports";
}

function resolveInitialView(): ViewKey {
  if (typeof window === "undefined") return "overview";

  const searchValue = new URLSearchParams(window.location.search).get("view");
  if (isViewKey(searchValue)) return searchValue;

  const hashValue = window.location.hash.replace(/^#/, "");
  if (isViewKey(hashValue)) return hashValue;

  return "overview";
}

type Payload = {
  device_id: string;
  factory_alias: string;
  timestamp: string;
  sensor_type: "wastewater_edge_verifier";
  ph: number;
  turbidity_raw: number;
  flow_rate_lpm: number;
  temperature_c: number;
  gas_raw: number;
  gas_risk_score: number;
  energy_current_a: number;
  energy_power_w: number;
  estimated_volume_l: number;
  edge_status: EdgeStatus;
  anomaly_flag: boolean;
  data_quality_score: number;
  carbon_context_score: number;
  ai_waste_class: string;
  ai_match_confidence: number;
  anomaly_reasons: string[];
  payload_hash: string;
};

type Scenario = {
  key: ScenarioKey;
  name: string;
  sample: string;
  composition: string;
  expected: string;
  narrative: string;
  downstream: string;
  base: Pick<Payload, "ph" | "turbidity_raw" | "flow_rate_lpm" | "temperature_c" | "gas_raw" | "energy_current_a">;
};

type Candidate = {
  id: string;
  factory: string;
  sector: string;
  material: string;
  volume: string;
  score: number;
  distance: string;
  impact: number;
};

type SimulationStep = {
  key: SimulationStepKey;
  label: string;
  detail: string;
};

const DEVICE_ID = "EC-EDGE-001";

const scenarios: Scenario[] = [
  {
    key: "clear",
    name: "Clear Water",
    sample: "Sample A",
    composition: "Clear water",
    expected: "Verified stream",
    narrative: "Baseline discharge stays within pH, flow, and gas thresholds for a clean proof cycle.",
    downstream: "Proof commits cleanly and the receiver shortlist remains open.",
    base: { ph: 7.12, turbidity_raw: 420, flow_rate_lpm: 2.4, temperature_c: 28.7, gas_raw: 318, energy_current_a: 1.42 }
  },
  {
    key: "organic",
    name: "Organic Turbidity",
    sample: "Sample B",
    composition: "Water + tea/coffee",
    expected: "Organic/turbid waste",
    narrative: "Turbidity and organic load rise, but the stream remains readable for a cautionary proof path.",
    downstream: "Platform keeps the match live with lower confidence and flagged handling notes.",
    base: { ph: 6.18, turbidity_raw: 720, flow_rate_lpm: 1.55, temperature_c: 34.2, gas_raw: 532, energy_current_a: 2.2 }
  },
  {
    key: "anomaly",
    name: "Chemical Anomaly",
    sample: "Sample C",
    composition: "Water + vinegar/soap",
    expected: "Warning/anomaly",
    narrative: "The stream breaches multiple safety bands and the device must stop pretending the signal is normal.",
    downstream: "Hash is preserved, but downstream proof acceptance routes to manual review.",
    base: { ph: 4.86, turbidity_raw: 930, flow_rate_lpm: 0, temperature_c: 52.5, gas_raw: 812, energy_current_a: 0.02 }
  },
  {
    key: "emission",
    name: "Emission Risk",
    sample: "Sample D",
    composition: "Turbid stream + gas spike",
    expected: "Emission-sensitive stream",
    narrative: "Gas risk is elevated while flow remains active, producing a warning-class verification story.",
    downstream: "Proof advances with caution and the AI match prioritizes emission-sensitive receivers.",
    base: { ph: 7.48, turbidity_raw: 590, flow_rate_lpm: 2.1, temperature_c: 32.6, gas_raw: 835, energy_current_a: 1.86 }
  },
  {
    key: "energy",
    name: "Energy Context",
    sample: "Sample E",
    composition: "High-energy process stream",
    expected: "Energy-linked process",
    narrative: "The waste stream looks stable, but energy draw becomes a meaningful trust signal for the platform.",
    downstream: "Carbon context improves and energy-aware receivers are ranked higher.",
    base: { ph: 7.02, turbidity_raw: 510, flow_rate_lpm: 3.4, temperature_c: 37.1, gas_raw: 428, energy_current_a: 4.2 }
  }
];

const navSections: Array<{
  label: string;
  items: Array<{ key: ViewKey; label: string; badge?: string; icon: string }>;
}> = [
  {
    label: "Platform",
    items: [
      { key: "overview", label: "Overview", icon: "⌂" },
      { key: "edge-ai", label: "Edge-AI Verify", badge: "Live", icon: "◈" },
      { key: "hardware", label: "Hardware Simulation", badge: "3D", icon: "⬡" },
      { key: "matchmaker", label: "AI Matchmaker", badge: "6", icon: "◇" }
    ]
  },
  {
    label: "Cipher-Grid",
    items: [
      { key: "zkgrid", label: "ZK Proof Ledger", icon: "✦" },
      { key: "exchange", label: "Smart Contract", icon: "⇄" }
    ]
  },
  {
    label: "Compliance",
    items: [
      { key: "reports", label: "CBAM Reports", icon: "▥" }
    ]
  }
];

const simulationSteps: SimulationStep[] = [
  { key: "sense", label: "Sense", detail: "Sample chamber reads pH, turbidity, flow, gas, and energy." },
  { key: "validate", label: "Validate", detail: "Edge thresholds classify the stream and lock local indicators." },
  { key: "hash", label: "Hash", detail: "Payload fingerprint is generated on the device for tamper evidence." },
  { key: "upload", label: "Upload", detail: "Verified payload moves to the Eco-Cipher proof endpoint." },
  { key: "match", label: "Match", detail: "AI ranks compatible receivers against the verified signal." },
  { key: "report", label: "Report", detail: "Settlement and reporting consequences are updated." }
];

const stepDurations = [1600, 1400, 1300, 1100, 1300, 1100];

const wiringRows = [
  ["pH AO", "GPIO34", "ADC + divider"],
  ["Turbidity AO", "GPIO35", "ADC + divider"],
  ["Flow pulse", "GPIO27", "Interrupt"],
  ["DS18B20", "GPIO4", "OneWire + 4.7k"],
  ["MQ-135", "GPIO32", "ADC + divider"],
  ["ACS712/PZEM", "GPIO33", "ADC + divider"],
  ["OLED SDA/SCL", "GPIO21/22", "I2C 3V3"],
  ["LED/Buzzer/Button", "GPIO16-19/25", "Digital"]
];

const activities = [
  { state: "verified", title: "Match M-0041 confirmed", detail: "Factory A stream mapped to Factory B receiver", time: "4m ago" },
  { state: "pending", title: "Proof pending for Factory E-03", detail: "Deadline within 42 minutes", time: "12m ago" },
  { state: "neutral", title: "CBAM report generated", detail: "Q2 package exported with proof references", time: "28m ago" },
  { state: "verified", title: "Payload hash accepted", detail: "EC-EDGE-001 transmitted a clean reading", time: "36m ago" }
];

const proofs = [
  { hash: "0x4f3a91c821", factory: "Factory A-14", status: "valid", time: "2m", signal: "range_pass" },
  { hash: "0x8b12d3d094", factory: "Factory B-07", status: "valid", time: "7m", signal: "receiver_ready" },
  { hash: "0xe7c4411f3b", factory: "Factory E-03", status: "pending", time: "12m", signal: "range_check" },
  { hash: "0x2d91bd7a50", factory: "Factory C-22", status: "valid", time: "18m", signal: "category_pass" },
  { hash: "0x6e55abb337", factory: "Factory D-11", status: "valid", time: "24m", signal: "settlement_ok" }
];

const candidates: Candidate[] = [
  { id: "B-07", factory: "Factory B", sector: "Packaging", material: "PP Granules", volume: "15-20 t/wk", score: 92, distance: "3.2 km", impact: -24.8 },
  { id: "C-22", factory: "Factory C", sector: "Injection Molding", material: "Recycled PP Resin", volume: "12-16 t/wk", score: 78, distance: "6.7 km", impact: -18.8 },
  { id: "D-11", factory: "Material Supplier X", sector: "Compounder", material: "Mixed Polymer Input", volume: "8-10 t/wk", score: 64, distance: "8.1 km", impact: -11.5 },
  { id: "E-03", factory: "Factory E", sector: "Thermoforming", material: "PP Sheet Input", volume: "5-8 t/wk", score: 58, distance: "11.4 km", impact: -8.2 }
];

const reports = [
  { period: "Q2 2027", credits: "18.4 tCO2e", transactions: 14, hash: "0xbf2c31a", chain: "Polygon", status: "Ready" },
  { period: "Q1 2027", credits: "16.1 tCO2e", transactions: 11, hash: "0x9a3dc4f", chain: "Polygon", status: "Filed" },
  { period: "Q4 2026", credits: "14.8 tCO2e", transactions: 9, hash: "0x5d7780b", chain: "Polygon", status: "Filed" },
  { period: "Q3 2026", credits: "13.0 tCO2e", transactions: 8, hash: "0xe1ff22d", chain: "Polygon", status: "Filed" }
];

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function jitter(value: number, amount: number, precision = 2) {
  const factor = Math.pow(10, precision);
  const next = value + (Math.random() - 0.5) * amount;
  return Math.round(next * factor) / factor;
}

function classify(values: Pick<Payload, "ph" | "turbidity_raw" | "flow_rate_lpm" | "temperature_c" | "gas_raw">): EdgeStatus {
  if (
    values.ph < 5.5 ||
    values.ph > 9.5 ||
    values.turbidity_raw >= 900 ||
    values.flow_rate_lpm <= 0.05 ||
    values.temperature_c > 50 ||
    values.gas_raw >= 780
  ) {
    return "ANOMALY";
  }

  if (
    values.ph < 6.5 ||
    values.ph > 8.5 ||
    values.turbidity_raw >= 650 ||
    values.flow_rate_lpm < 0.2 ||
    values.temperature_c > 40 ||
    values.gas_raw >= 550
  ) {
    return "WARNING";
  }

  return "VERIFIED";
}

function scoreQuality(values: Pick<Payload, "ph" | "turbidity_raw" | "flow_rate_lpm" | "temperature_c" | "gas_raw">, status: EdgeStatus) {
  const sensorCompleteness = values.flow_rate_lpm <= 0.05 ? 0.75 : 1;
  const normalRangeScore = status === "VERIFIED" ? 1 : status === "WARNING" ? 0.62 : 0.28;
  const signalStability = values.turbidity_raw > 900 || values.gas_raw > 780 ? 0.45 : values.turbidity_raw > 650 ? 0.72 : 0.92;
  const uptime = 0.96;
  const transmission = status === "ANOMALY" ? 0.78 : 0.98;
  const score =
    0.3 * sensorCompleteness +
    0.25 * normalRangeScore +
    0.2 * signalStability +
    0.15 * uptime +
    0.1 * transmission;

  return Math.round(clamp(score, 0, 1) * 100) / 100;
}

function anomalyReasons(values: Pick<Payload, "ph" | "turbidity_raw" | "flow_rate_lpm" | "temperature_c" | "gas_raw" | "energy_power_w">) {
  const reasons: string[] = [];
  if (values.ph < 5.5 || values.ph > 9.5) reasons.push("pH outside safe demo band");
  if (values.turbidity_raw >= 900) reasons.push("extreme turbidity");
  if (values.flow_rate_lpm <= 0.05) reasons.push("zero flow while active");
  if (values.temperature_c > 50) reasons.push("temperature anomaly");
  if (values.gas_raw >= 780) reasons.push("emission/gas risk high");
  if (values.energy_power_w <= 1) reasons.push("energy context missing");
  return reasons;
}

function aiWasteClass(values: Pick<Payload, "edge_status" | "gas_risk_score" | "turbidity_raw" | "energy_power_w">) {
  if (values.edge_status === "ANOMALY") return "manual_review_required";
  if (values.gas_risk_score > 0.55) return "emission_sensitive_stream";
  if (values.turbidity_raw >= 650) return "organic_turbid_wastewater";
  if (values.energy_power_w > 600) return "energy_linked_process_stream";
  return "neutral_wastewater_stream";
}

async function hashPayload(payload: Omit<Payload, "payload_hash">) {
  const text = JSON.stringify(payload);
  if (window.crypto?.subtle) {
    const buffer = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buffer))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  }

  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash << 5) - hash + text.charCodeAt(index);
    hash |= 0;
  }
  return `local-${Math.abs(hash).toString(16).padStart(8, "0")}`;
}

function createPayload(scenario: Scenario, volume: number): Omit<Payload, "payload_hash"> {
  const noisyValues = {
    ph: clamp(jitter(scenario.base.ph, 0.12), 0, 14),
    turbidity_raw: Math.round(clamp(jitter(scenario.base.turbidity_raw, 34, 0), 0, 1023)),
    flow_rate_lpm: clamp(jitter(scenario.base.flow_rate_lpm, scenario.base.flow_rate_lpm <= 0.05 ? 0.03 : 0.18), 0, 8),
    temperature_c: clamp(jitter(scenario.base.temperature_c, 0.7), -10, 90),
    gas_raw: Math.round(clamp(jitter(scenario.base.gas_raw, 26, 0), 0, 1023)),
    energy_current_a: clamp(jitter(scenario.base.energy_current_a, 0.12), 0, 12)
  };
  const status = classify(noisyValues);
  const gasRisk = Math.round(clamp(noisyValues.gas_raw / 1023, 0, 1) * 100) / 100;
  const power = Math.round(noisyValues.energy_current_a * 220 * 10) / 10;
  const quality = scoreQuality(noisyValues, status);
  const carbonContext = Math.round(
    clamp(0.35 * (noisyValues.flow_rate_lpm / 5) + 0.3 * (power / 1000) + 0.2 * (1 - gasRisk) + 0.15 * quality, 0, 1) * 100
  ) / 100;
  const klass = aiWasteClass({ edge_status: status, gas_risk_score: gasRisk, turbidity_raw: noisyValues.turbidity_raw, energy_power_w: power });
  const matchConfidence = Math.round(
    clamp(0.55 * quality + 0.25 * carbonContext + 0.2 * (status === "VERIFIED" ? 0.96 : status === "WARNING" ? 0.72 : 0.38), 0, 1) * 100
  ) / 100;

  return {
    device_id: DEVICE_ID,
    factory_alias: "Factory_A",
    timestamp: new Date().toISOString(),
    sensor_type: "wastewater_edge_verifier",
    ...noisyValues,
    gas_risk_score: gasRisk,
    energy_power_w: power,
    estimated_volume_l: Math.round(volume * 100) / 100,
    edge_status: status,
    anomaly_flag: status === "ANOMALY",
    data_quality_score: quality,
    carbon_context_score: carbonContext,
    ai_waste_class: klass,
    ai_match_confidence: matchConfidence,
    anomaly_reasons: anomalyReasons({ ...noisyValues, energy_power_w: power })
  };
}

function initialVolume(key: ScenarioKey) {
  if (key === "clear") return 16.8;
  if (key === "organic") return 9.2;
  if (key === "emission") return 11.6;
  if (key === "energy") return 21.4;
  return 3.4;
}

function statusTone(status: EdgeStatus): SimulationTone {
  if (status === "VERIFIED") return "verified";
  if (status === "WARNING") return "warning";
  return "anomaly";
}

function stepIndexFromKey(key: SimulationStepKey) {
  return simulationSteps.findIndex((step) => step.key === key);
}

function stepNarrative(step: SimulationStepKey, payload: Payload) {
  const quality = Math.round(payload.data_quality_score * 100);
  const confidence = Math.round(payload.ai_match_confidence * 100);

  if (step === "sense") return `Flow ${payload.flow_rate_lpm.toFixed(2)} L/min, gas ${payload.gas_raw}, power ${payload.energy_power_w.toFixed(0)} W.`;
  if (step === "validate") return payload.edge_status === "ANOMALY" ? "Threshold breach detected locally." : `Edge quality score locked at ${quality}%.`;
  if (step === "hash") return `Payload fingerprint ${payload.payload_hash.slice(0, 18)}... committed on device.`;
  if (step === "upload") return payload.edge_status === "ANOMALY" ? "Upload moved with review flag." : "Secure payload transfer acknowledged.";
  if (step === "match") return payload.edge_status === "ANOMALY" ? "AI ranking paused for manual review." : `Top receiver confidence ${confidence}%.`;
  return payload.edge_status === "ANOMALY" ? "Reporting marked as quarantined evidence." : "Reporting and settlement context updated.";
}

function stageCopy(step: SimulationStepKey, payload: Payload) {
  if (step === "sense") return "Sampling chamber active";
  if (step === "validate") return payload.edge_status === "ANOMALY" ? "Threshold breach" : payload.edge_status === "WARNING" ? "Caution band detected" : "Thresholds clean";
  if (step === "hash") return "Hashing payload";
  if (step === "upload") return payload.edge_status === "ANOMALY" ? "Flagged upload" : "Secure upload";
  if (step === "match") return payload.edge_status === "ANOMALY" ? "Manual routing" : "Receiver ranking";
  return payload.edge_status === "ANOMALY" ? "Evidence held" : "Report synchronized";
}

function stepVisualState(index: number, activeIndex: number, payload: Payload) {
  if (payload.edge_status === "ANOMALY" && index >= stepIndexFromKey("match")) {
    if (index < activeIndex) return "blocked";
    if (index === activeIndex) return "active blocked";
    return "blocked waiting";
  }
  if (index < activeIndex) return "complete";
  if (index === activeIndex) return "active";
  return "waiting";
}

function currentProofState(activeIndex: number, payload: Payload) {
  if (activeIndex < stepIndexFromKey("hash")) return "collecting";
  if (payload.edge_status === "ANOMALY") return activeIndex >= stepIndexFromKey("match") ? "manual_review" : "flagged";
  if (payload.edge_status === "WARNING") return activeIndex >= stepIndexFromKey("match") ? "caution" : "processing";
  return activeIndex >= stepIndexFromKey("report") ? "accepted" : "processing";
}

function OverviewView() {
  return (
    <section className="view-grid">
      <div style={{ gridColumn: "span 3", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "24px" }}>
        <div className="metric">
          <span>Waste Diverted · Month</span>
          <strong style={{ color: "var(--green-deep)" }}>2,840 t</strong>
          <small style={{ color: "var(--green-deep)", fontFamily: "var(--mono)", fontSize: "0.75rem" }}>+12% vs last month</small>
        </div>
        <div className="metric">
          <span>Carbon Credits Traded</span>
          <strong>1,203 tCO₂e</strong>
          <small style={{ color: "var(--green-deep)", fontFamily: "var(--mono)", fontSize: "0.75rem" }}>+8%</small>
        </div>
        <div className="metric">
          <span>Active Symbiosis Pairs</span>
          <strong>38</strong>
          <small style={{ color: "var(--green-deep)", fontFamily: "var(--mono)", fontSize: "0.75rem" }}>6 new matches pending</small>
        </div>
        <div className="metric">
          <span>Compliance Rate</span>
          <strong style={{ color: "var(--green-deep)" }}>94.2%</strong>
          <small style={{ color: "var(--amber)", fontFamily: "var(--mono)", fontSize: "0.75rem" }}>3 factories pending proof</small>
        </div>
      </div>

      <Panel title="System Architecture Flow" className="payload-panel">
        <div className="flow-nodes" style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          <FlowNode title="Factory Edge" desc="IoT sensors + AI classify waste. Raw data stays local." active />
          <div style={{ color: "var(--ink-soft)", fontFamily: "var(--mono)", fontSize: "1.2rem" }}>→</div>
          <FlowNode title="ZK Prover" desc="Generates cryptographic proof from sensor data" />
          <div style={{ color: "var(--ink-soft)", fontFamily: "var(--mono)", fontSize: "1.2rem" }}>→</div>
          <FlowNode title="AI Matchmaker" desc="Matches waste supply ↔ demand using proofs only" />
          <div style={{ color: "var(--ink-soft)", fontFamily: "var(--mono)", fontSize: "1.2rem" }}>→</div>
          <FlowNode title="Smart Contract" desc="Atomic barter + carbon credit swap on-chain" />
          <div style={{ color: "var(--ink-soft)", fontFamily: "var(--mono)", fontSize: "1.2rem" }}>→</div>
          <FlowNode title="CBAM Report" desc="Auto-generated compliance proof for regulators" />
        </div>
      </Panel>
      
      <Panel title="Recent Activity" action="Live estate events" className="wide-panel">
        <ActivityList />
      </Panel>
      
      <Panel title="Carbon by Category">
        <div className="v-stack">
          {[
            { label: "Organic solvent", pct: 78, val: "412t" },
            { label: "Process heat", pct: 65, val: "344t" },
            { label: "Metal slag", pct: 52, val: "276t" },
            { label: "Organic residue", pct: 38, val: "201t" },
            { label: "Polymer offcuts", pct: 22, val: "116t" }
          ].map(c => (
            <div className="meter-row" key={c.label} style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span style={{ fontSize: "0.75rem", color: "var(--ink-soft)", minWidth: "110px", fontWeight: 700 }}>{c.label}</span>
              <div style={{ flex: 1, height: "4px", background: "var(--line)", borderRadius: "0px" }}>
                <div style={{ width: `${c.pct}%`, height: "100%", background: "var(--ink)", borderRadius: "0px" }} />
              </div>
              <span style={{ fontFamily: "var(--mono)", fontSize: "0.75rem", color: "var(--ink)", minWidth: "36px", textAlign: "right" }}>{c.val}</span>
            </div>
          ))}
        </div>
      </Panel>
    </section>
  );
}

function FlowNode({ title, desc, active = false }: { title: string; desc: string; active?: boolean }) {
  return (
    <div style={{
      flex: 1,
      padding: "16px",
      border: `1px solid ${active ? "var(--ink)" : "var(--line-strong)"}`,
      background: active ? "var(--paper)" : "transparent",
      boxShadow: active ? "inset 0 0 0 1px var(--ink)" : "none",
    }}>
      <h3 style={{ fontSize: "0.85rem", fontWeight: 800, color: "var(--ink)", marginBottom: "4px" }}>{title}</h3>
      <p style={{ fontSize: "0.7rem", color: "var(--ink-soft)", lineHeight: 1.4 }}>{desc}</p>
    </div>
  );
}

function ZkGridView() {
  return (
    <section className="view-grid">
      <div style={{ gridColumn: "span 3", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "12px", marginBottom: "8px" }}>
        <ZkStep num={1} title="Private Input" desc="Actual volume, salt, category ID — stays on factory edge node. Never transmitted." tone="warning" />
        <ZkStep num={2} title="Proof Generation" desc="Groth16 circuit computes π_A, π_B, π_C from private inputs in ~2.1s on edge node." />
        <ZkStep num={3} title="Cipher-Grid Verify" desc="Only 128-byte proof + public signals transmitted. Verifier returns valid/invalid." />
        <ZkStep num={4} title="Compliance Signal" desc="TRUE/FALSE signal available to regulators. No raw data ever on-chain." tone="verified" />
      </div>

      <div style={{ gridColumn: "span 2", display: "grid", gap: "24px" }}>
        <Panel title="Manual Proof Generator" action="Simulate ZK proof">
          <div style={{ display: "flex", gap: "10px", marginBottom: "16px" }}>
            <input type="text" className="input-field" placeholder="Actual volume" defaultValue="5000 kg" />
            <input type="text" className="input-field" placeholder="Range lo" defaultValue="4000" />
            <input type="text" className="input-field" placeholder="Range hi" defaultValue="6000" />
          </div>
          <button className="utility-button" style={{ marginBottom: "16px", background: "var(--ink)", color: "var(--surface)", border: "none" }}>
            ✦ Generate ZK-Proof
          </button>
          <div style={{ background: "var(--paper)", padding: "16px", border: "1px solid var(--line-strong)" }}>
            <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--ink-soft)", marginBottom: "8px" }}>Proof output (public signals only)</div>
            <div style={{ fontFamily: "var(--mono)", fontSize: "0.8rem", color: "var(--ink)", wordBreak: "break-all", lineHeight: 1.6 }}>
              Click Generate to compute proof...
            </div>
          </div>
        </Panel>

        <Panel title="Live Proof Ledger" action="Validating">
          <ProofRows />
        </Panel>
      </div>

      <div style={{ display: "grid", gap: "24px" }}>
        <Panel title="Estate Compliance Status">
          <div style={{ textAlign: "center", padding: "8px 0 24px" }}>
            <div style={{ fontSize: "2.5rem", fontWeight: 900, fontFamily: "var(--mono)", color: "var(--green-deep)", letterSpacing: "-0.04em" }}>94.2%</div>
            <div style={{ fontSize: "0.75rem", color: "var(--ink-soft)", marginTop: "4px" }}>47 factories · this epoch</div>
          </div>
          <div className="v-stack">
            <MeterRow label="Compliant" pct={94} val="44" color="var(--green-deep)" />
            <MeterRow label="Pending" pct={6} val="3" color="var(--amber)" />
            <MeterRow label="Non-compliant" pct={0} val="0" color="var(--red)" />
          </div>
        </Panel>

        <Panel title="CBAM Integration">
          <p style={{ fontSize: "0.85rem", color: "var(--ink-soft)", lineHeight: 1.6, marginBottom: "16px" }}>
            ZK proofs are <strong style={{ color: "var(--ink)" }}>MRV-ready</strong> — each verified proof satisfies Measurement, Reporting, and Verification requirements for Carbon Border Adjustment Mechanism (CBAM) automatically.
          </p>
          <div className="v-stack">
            <div className="flex-between" style={{ padding: "12px", background: "var(--paper)", border: "1px solid var(--line-strong)" }}>
              <span style={{ fontSize: "0.75rem", color: "var(--ink-soft)" }}>MRV standard</span>
              <span style={{ fontSize: "0.75rem", fontFamily: "var(--mono)", fontWeight: 700 }}>ISO 14064</span>
            </div>
            <div className="flex-between" style={{ padding: "12px", background: "var(--paper)", border: "1px solid var(--line-strong)" }}>
              <span style={{ fontSize: "0.75rem", color: "var(--ink-soft)" }}>Proof on-chain</span>
              <span style={{ fontSize: "0.75rem", fontFamily: "var(--mono)", fontWeight: 700 }}>Polygon PoS</span>
            </div>
            <div className="flex-between" style={{ padding: "12px", background: "var(--paper)", border: "1px solid var(--line-strong)" }}>
              <span style={{ fontSize: "0.75rem", color: "var(--ink-soft)" }}>Circuit type</span>
              <span style={{ fontSize: "0.75rem", fontFamily: "var(--mono)", fontWeight: 700 }}>Groth16 SNARK</span>
            </div>
          </div>
        </Panel>
      </div>
    </section>
  );
}

function ZkStep({ num, title, desc, tone = "neutral" }: { num: number; title: string; desc: string; tone?: "warning" | "verified" | "neutral" }) {
  const isWarning = tone === "warning";
  const isVerified = tone === "verified";
  return (
    <div style={{
      background: "var(--panel)",
      border: "1px solid var(--line-strong)",
      padding: "16px",
      position: "relative",
      borderTop: `4px solid ${isWarning ? "var(--amber)" : isVerified ? "var(--green-deep)" : "var(--line-strong)"}`
    }}>
      <div style={{
        width: "24px", height: "24px", borderRadius: "0px", background: "var(--ink)", color: "var(--surface)", 
        display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.75rem", fontFamily: "var(--mono)", fontWeight: 900, marginBottom: "12px"
      }}>{num}</div>
      <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--ink)", marginBottom: "4px" }}>{title}</div>
      <div style={{ fontSize: "0.75rem", color: "var(--ink-soft)", lineHeight: 1.5 }}>{desc}</div>
    </div>
  );
}

function MeterRow({ label, pct, val, color }: { label: string; pct: number; val: string; color: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
      <span style={{ fontSize: "0.75rem", color: "var(--ink-soft)", minWidth: "90px", fontWeight: 700 }}>{label}</span>
      <div style={{ flex: 1, height: "4px", background: "var(--line)", borderRadius: "0px" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: color, borderRadius: "0px" }} />
      </div>
      <span style={{ fontFamily: "var(--mono)", fontSize: "0.75rem", color: color, minWidth: "32px", textAlign: "right", fontWeight: 700 }}>{val}</span>
    </div>
  );
}

const exchangeMatches = [
  { prodId: "A-14", prodWaste: "Organic solvent · 80–120t", recId: "B-07", recNeeds: "Solvent feedstock · 60–130t", score: 97.3, credits: 142, status: "active" },
  { prodId: "C-22", prodWaste: "Metal slag · 40–60t", recId: "D-11", recNeeds: "Aggregate fill · 30–70t", score: 88.1, credits: 87, status: "active" },
  { prodId: "E-03", prodWaste: "Process heat · continuous", recId: "F-18", recNeeds: "Thermal energy · 200–400kW", score: 91.7, credits: 210, status: "pending" },
];

const timelineStepsMock = [
  { icon: "✓", title: "Payload Hash", desc: "Data hashed and committed", time: "10:21 UTC", state: "done" },
  { icon: "✓", title: "ZK Proof Generated", desc: "Compliance proof ready", time: "10:22 UTC", state: "done" },
  { icon: "•", title: "Contract Ready", desc: "Smart contract prepared — awaiting both confirmations", time: "10:24 UTC", state: "active" },
  { icon: " ", title: "Verified Exchange", desc: "Exchange recorded on-chain", time: "Pending", state: "pending" },
];

function ExchangeView() {
  const [committed, setCommitted] = useState(false);

  return (
    <section className="view-grid">
      <div className="wide-panel" style={{ display: "grid", gap: "24px" }}>
        <Panel title="Active Matches — Awaiting Confirmation">
          <div className="v-stack">
            {exchangeMatches.map((m) => (
              <div key={m.prodId} style={{
                display: "grid", gridTemplateColumns: "1fr 40px 1fr auto", gap: "12px", alignItems: "center",
                padding: "16px", border: "1px solid var(--line-strong)", background: "var(--paper)"
              }}>
                <div>
                  <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--ink)", marginBottom: "2px" }}>Factory #{m.prodId}</div>
                  <div style={{ fontSize: "0.75rem", color: "var(--ink-soft)" }}>{m.prodWaste}</div>
                </div>
                <div style={{ fontSize: "1.2rem", color: "var(--green-deep)", textAlign: "center", fontFamily: "var(--mono)" }}>→</div>
                <div>
                  <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--ink)", marginBottom: "2px" }}>Factory #{m.recId}</div>
                  <div style={{ fontSize: "0.75rem", color: "var(--ink-soft)" }}>{m.recNeeds}</div>
                </div>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <span style={{
                    fontSize: "0.65rem", textTransform: "uppercase", padding: "4px 8px", background: m.status === "active" ? "var(--green-soft)" : "var(--amber-soft)",
                    color: m.status === "active" ? "var(--green-deep)" : "var(--amber)", fontWeight: 800, fontFamily: "var(--mono)"
                  }}>{m.status}</span>
                  <button className="utility-button" style={{ fontSize: "0.75rem", padding: "6px 10px" }}>Confirm</button>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Carbon Credit Swap" action="Atomic transfer">
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: "24px", alignItems: "center", marginBottom: "16px" }}>
            <div style={{ textAlign: "center", padding: "24px", border: "1px solid var(--line-strong)", background: "var(--paper)" }}>
              <div style={{ fontSize: "0.7rem", color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 700, marginBottom: "8px" }}>Available Credits</div>
              <div style={{ fontSize: "2.2rem", fontFamily: "var(--mono)", color: "var(--ink)", fontWeight: 300 }}>124.6</div>
              <div style={{ fontSize: "0.75rem", color: "var(--ink-soft)", marginTop: "4px" }}>tCO₂e in wallet</div>
            </div>
            <div style={{
              width: "48px", height: "48px", borderRadius: "0px", background: "var(--ink)", color: "var(--surface)",
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.4rem", fontFamily: "var(--mono)"
            }}>⇄</div>
            <div style={{ textAlign: "center", padding: "24px", border: "1px solid var(--line-strong)", background: "var(--paper)" }}>
              <div style={{ fontSize: "0.7rem", color: "var(--ink-soft)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 700, marginBottom: "8px" }}>Credits to Commit</div>
              <div style={{ fontSize: "2.2rem", fontFamily: "var(--mono)", color: "var(--accent)", fontWeight: 300 }}>24.8</div>
              <div style={{ fontSize: "0.75rem", color: "var(--ink-soft)", marginTop: "4px" }}>tCO₂e this swap</div>
            </div>
          </div>
          <div className="flex-between">
            <span style={{ fontSize: "0.75rem", color: "var(--ink-soft)", fontFamily: "var(--mono)" }}>
              {committed ? "✓ Settlement completed: 10:35 UTC, May 4, 2026" : "Est. settlement: 10:35 UTC, May 4, 2026"}
            </span>
            <button
              className="utility-button"
              style={{ background: committed ? "var(--green-deep)" : "var(--ink)", color: "var(--surface)", border: "none" }}
              onClick={() => setCommitted(true)}
              disabled={committed}
            >
              {committed ? "Committed" : "Commit"}
            </button>
          </div>
        </Panel>
      </div>

      <Panel title="Contract Execution Timeline">
        <div style={{ position: "relative", display: "grid", gap: "0px" }}>
          <div style={{ position: "absolute", left: "19px", top: "24px", bottom: "24px", width: "2px", background: "var(--line-strong)", zIndex: 0 }} />
          {timelineStepsMock.map((step, i) => {
            const isDone = committed || step.state === "done";
            const isActive = !committed && step.state === "active";
            const isPending = !committed && step.state === "pending";

            let stepIcon = step.icon;
            if (committed) stepIcon = "✓";
            else if (isActive) stepIcon = "•";

            return (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "40px 1fr", gap: "16px", alignItems: "center", padding: "16px 0", position: "relative", zIndex: 1 }}>
                <div style={{
                  width: "40px", height: "40px", borderRadius: "0px", background: isDone ? "var(--green-soft)" : isActive ? "var(--ink)" : "var(--paper)",
                  border: `2px solid ${isDone ? "var(--green-deep)" : isActive ? "var(--ink)" : "var(--line-strong)"}`,
                  color: isDone ? "var(--green-deep)" : isActive ? "var(--surface)" : "var(--ink-soft)",
                  display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1rem", fontFamily: "var(--mono)", fontWeight: 900
                }}>{stepIcon}</div>
                <div>
                  <div className="flex-between">
                    <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--ink)", marginBottom: "4px" }}>{step.title}</div>
                    <div style={{ fontSize: "0.7rem", color: "var(--ink-soft)", fontFamily: "var(--mono)" }}>{committed && i === 3 ? "10:35 UTC" : step.time}</div>
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "var(--ink-soft)" }}>{step.desc}</div>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>
    </section>
  );
}

function App() {
  const [activeView, setActiveView] = useState<ViewKey>(() => resolveInitialView());
  const [scenarioKey, setScenarioKey] = useState<ScenarioKey>("clear");
  const [guidedMode, setGuidedMode] = useState(true);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [cycleToken, setCycleToken] = useState(0);
  const [sortByImpact, setSortByImpact] = useState(false);
  const [selectedCandidateId, setSelectedCandidateId] = useState("B-07");
  const [volume, setVolume] = useState(16.8);
  const [clock, setClock] = useState(() => new Date());
  const [payload, setPayload] = useState<Payload>({
    ...createPayload(scenarios[0], 16.8),
    payload_hash: "calculating"
  });

  const scenario = useMemo(() => scenarios.find((item) => item.key === scenarioKey) ?? scenarios[0], [scenarioKey]);
  const statusClass = payload.edge_status.toLowerCase();
  const currentStep = simulationSteps[activeStepIndex];
  const qualityPct = Math.round(payload.data_quality_score * 100);
  const matchConfidence = Math.round(payload.ai_match_confidence * 100);
  const carbonPct = Math.round(payload.carbon_context_score * 100);
  const sortedCandidates = useMemo(() => {
    return [...candidates].sort((a, b) => (sortByImpact ? a.impact - b.impact : b.score - a.score));
  }, [sortByImpact]);
  const selectedCandidate = sortedCandidates.find((candidate) => candidate.id === selectedCandidateId) ?? sortedCandidates[0];
  const validProofs = proofs.filter((proof) => proof.status === "valid").length;
  const proofState = currentProofState(activeStepIndex, payload);
  const proofStateLabel =
    proofState === "accepted"
      ? "Accepted"
      : proofState === "processing"
        ? "Processing"
        : proofState === "caution"
          ? "Accepted with caution"
          : proofState === "flagged"
            ? "Flagged"
            : proofState === "manual_review"
              ? "Manual review"
              : "Collecting";
  const outcomeTitle =
    payload.edge_status === "ANOMALY"
      ? "Manual review required"
      : payload.edge_status === "WARNING"
        ? `Conditional match: ${selectedCandidate.factory}`
        : `AI match ready: ${selectedCandidate.factory}`;
  const reportTitle =
    payload.edge_status === "ANOMALY"
      ? "Report held as quarantined evidence"
      : payload.edge_status === "WARNING"
        ? "Report updated with caution state"
        : "Report synchronized with verified proof";

  useEffect(() => {
    const interval = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set("view", activeView);
    window.history.replaceState({}, "", nextUrl);
  }, [activeView]);

  useEffect(() => {
    let cancelled = false;
    let currentVolume = initialVolume(scenario.key);

    async function refresh() {
      const flowIncrement = scenario.base.flow_rate_lpm > 0 ? scenario.base.flow_rate_lpm / 12 : 0;
      currentVolume = Math.round((currentVolume + flowIncrement) * 100) / 100;
      setVolume(currentVolume);
      const nextBase = createPayload(scenario, currentVolume);
      const payloadHash = await hashPayload(nextBase);
      if (!cancelled) {
        setPayload({ ...nextBase, payload_hash: payloadHash });
      }
    }

    refresh();
    const interval = window.setInterval(refresh, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [scenario, cycleToken]);

  useEffect(() => {
    if (!guidedMode) return undefined;
    if (activeStepIndex >= simulationSteps.length - 1) return undefined;

    const timeout = window.setTimeout(() => {
      setActiveStepIndex((current) => Math.min(current + 1, simulationSteps.length - 1));
    }, stepDurations[activeStepIndex]);

    return () => window.clearTimeout(timeout);
  }, [activeStepIndex, guidedMode, cycleToken]);

  function restartCycle(nextScenarioKey?: ScenarioKey) {
    const resolvedScenario = nextScenarioKey ?? scenarioKey;
    setScenarioKey(resolvedScenario);
    setActiveView("overview");
    setActiveStepIndex(0);
    setVolume(initialVolume(resolvedScenario));
    setCycleToken((value) => value + 1);
  }

  function chooseScenario(key: ScenarioKey) {
    restartCycle(key);
  }

  function changeGuidedMode(nextValue: boolean) {
    setGuidedMode(nextValue);
    setActiveStepIndex(0);
    setCycleToken((value) => value + 1);
  }

  function selectStep(stepKey: SimulationStepKey) {
    if (guidedMode) return;
    setActiveStepIndex(stepIndexFromKey(stepKey));
  }

  return (
    <main className="app-shell">
      <aside className="command-rail" aria-label="Eco-Cipher demo navigation">
        <div className="brand-block">
          <div className="brand-mark">EC</div>
          <div>
            <strong>Eco-Cipher</strong>
            <span>industrial proof simulator</span>
          </div>
        </div>

        <div className="rail-story">
          <span>Demo mode</span>
          <strong>{guidedMode ? "Guided cinematic flow" : "Manual diagnostic review"}</strong>
          <small>{scenario.sample} · {scenario.name}</small>
        </div>

        <nav className="rail-nav">
          {navSections.map((section) => (
            <div key={section.label} style={{ marginBottom: "16px" }}>
              <div className="nav-section-label">{section.label}</div>
              {section.items.map((item) => (
                <button
                  className={activeView === item.key ? "nav-item active" : "nav-item"}
                  key={item.key}
                  onClick={() => setActiveView(item.key)}
                >
                  <div className="nav-icon">{item.icon}</div>
                  <span>{item.label}</span>
                  {item.badge && <span className="nav-badge">{item.badge}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="rail-node">
          <span>Factory Node</span>
          <strong>#021 Karawang</strong>
          <small>{proofStateLabel}</small>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div style={{ maxWidth: '64rem' }}>
            <p className="eyeline">Eco-Cipher Node: {DEVICE_ID}</p>
            <h1>Physical proof <span className="inline-image" /> of industrial exchange.</h1>
          </div>
          <div className="topbar-stack">
            <div className={`status-chip ${statusClass}`}>{payload.edge_status}</div>
            <div className="clock-readout">
              {clock.toLocaleTimeString("en-GB", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                timeZone: "UTC"
              })}{" "}
              UTC
            </div>
          </div>
        </header>

        <section className="hero-grid">
          <DevicePanel payload={payload} scenario={scenario} currentStep={currentStep} activeStepIndex={activeStepIndex} guidedMode={guidedMode} />

          <div className="hero-stack">
            <MissionControl
              guidedMode={guidedMode}
              activeStepIndex={activeStepIndex}
              onModeChange={changeGuidedMode}
              onReplay={() => restartCycle()}
              onStepSelect={selectStep}
            />
            <ScenarioList scenarioKey={scenarioKey} onChoose={chooseScenario} />
            <NarrativePanel scenario={scenario} currentStep={currentStep} payload={payload} proofStateLabel={proofStateLabel} />
          </div>
        </section>

        {activeView === "overview" && <OverviewView />}
        {activeView === "zkgrid" && <ZkGridView />}
        {activeView === "exchange" && <ExchangeView />}
        {activeView === "hardware" && (
          <Suspense
            fallback={
              <section className="hardware-view">
                <div className="hardware-scene-fallback hardware-scene-fallback--inline">
                  <strong>Loading hardware simulation…</strong>
                  <p>Preparing the real CAD mesh and scene overlays.</p>
                </div>
              </section>
            }
          >
            <HardwareSimulationView
              scenarioKey={scenarioKey}
              payload={payload}
              activeStepIndex={activeStepIndex}
            />
          </Suspense>
        )}

        {activeView === "edge-ai" && (
          <section className="view-grid">
            <Panel title="Guided Proof Sequence" action={stageCopy(currentStep.key, payload)} className="wide-panel">
              <FlowPanel payload={payload} activeStepIndex={activeStepIndex} onStepSelect={selectStep} guidedMode={guidedMode} />
            </Panel>
            <Panel title="Live Sensor Stream" action="5s refresh">
              <MetricGrid payload={payload} />
            </Panel>
            <Panel title="Outcome Surface" action={proofStateLabel}>
              <OutcomeCard payload={payload} candidate={selectedCandidate} activeStepIndex={activeStepIndex} />
            </Panel>
            <Panel title="Proof Commitment" action={proofStateLabel}>
              <CommitPanel payload={payload} activeStepIndex={activeStepIndex} />
            </Panel>
            <Panel title="ESP32 Wiring Map">
              <WiringMap />
            </Panel>
            <Panel title="Mock Upload Payload" action="POST /mock/edge-payload" className="payload-panel">
              <pre>{JSON.stringify(payload, null, 2)}</pre>
            </Panel>
          </section>
        )}

        {activeView === "proofs" && (
          <section className="view-grid">
            <Panel title="Current Proof Ledger Entry" action={proofStateLabel} className="wide-panel">
              <CurrentProofCard payload={payload} activeStepIndex={activeStepIndex} proofStateLabel={proofStateLabel} />
            </Panel>
            <Panel title="Public Signal Feed" action={`${validProofs}/${proofs.length} valid`} className="wide-panel">
              <ProofRows />
            </Panel>
            <Panel title="Recent Estate Events">
              <ActivityList />
            </Panel>
            <Panel title="Evidence Summary">
              <SummaryStack
                rows={[
                  ["Device", DEVICE_ID],
                  ["Scenario", `${scenario.sample} · ${scenario.name}`],
                  ["Hash", activeStepIndex >= stepIndexFromKey("hash") ? payload.payload_hash.slice(0, 18) : "pending"],
                  ["Proof state", proofStateLabel]
                ]}
              />
            </Panel>
          </section>
        )}

        {activeView === "matchmaker" && (
          <section className="view-grid">
            <Panel title="Receiver Recommendation" action={payload.edge_status === "ANOMALY" ? "quarantined" : "live ranking"} className="wide-panel">
              <MatchHero payload={payload} candidate={selectedCandidate} volume={volume} activeStepIndex={activeStepIndex} />
            </Panel>
            <Panel title="All Match Candidates" action={sortByImpact ? "sorted by impact" : "sorted by score"} className="wide-panel">
              <div className="table-actions">
                <button className="utility-button" onClick={() => setSortByImpact((value) => !value)}>
                  {sortByImpact ? "Sort by score" : "Sort by impact"}
                </button>
              </div>
              <CandidateTable
                candidates={sortedCandidates}
                selectedCandidateId={selectedCandidateId}
                onSelect={setSelectedCandidateId}
                disabled={payload.edge_status === "ANOMALY" && activeStepIndex >= stepIndexFromKey("match")}
              />
            </Panel>
            <Panel title="Decision Summary" action={outcomeTitle}>
              <SummaryStack
                rows={[
                  ["AI confidence", `${matchConfidence}%`],
                  ["Carbon context", `${carbonPct}%`],
                  ["Distance", selectedCandidate.distance],
                  ["Annual impact", `${selectedCandidate.impact.toFixed(1)} tCO2e/yr`]
                ]}
              />
            </Panel>
          </section>
        )}

        {activeView === "reports" && (
          <section className="view-grid">
            <div style={{ gridColumn: "span 3", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "24px", marginBottom: "8px" }}>
              <div className="metric">
                <span style={{ fontSize: "0.65rem", padding: "4px 8px", background: "var(--green-soft)", color: "var(--green-deep)", textTransform: "uppercase", fontWeight: 800, fontFamily: "var(--mono)" }}>YTD 2026–2027</span>
                <strong style={{ fontSize: "2.5rem", color: "var(--ink)", marginTop: "16px" }}>62.3</strong>
                <div style={{ fontSize: "0.75rem", color: "var(--ink-soft)", marginTop: "8px" }}>Total credits verified (tCO₂e)</div>
              </div>
              <div className="metric">
                <span style={{ fontSize: "0.65rem", padding: "4px 8px", background: "var(--ink)", color: "var(--surface)", textTransform: "uppercase", fontWeight: 800, fontFamily: "var(--mono)" }}>Compliance</span>
                <strong style={{ fontSize: "2.5rem", color: "var(--ink)", marginTop: "16px" }}>100%</strong>
                <div style={{ fontSize: "0.75rem", color: "var(--ink-soft)", marginTop: "8px" }}>Quarterly reports fully compliant</div>
              </div>
              <div className="metric">
                <span style={{ fontSize: "0.65rem", padding: "4px 8px", background: "var(--paper)", border: "1px solid var(--line-strong)", color: "var(--ink)", textTransform: "uppercase", fontWeight: 800, fontFamily: "var(--mono)" }}>On-chain</span>
                <strong style={{ fontSize: "2.5rem", color: "var(--ink)", marginTop: "16px" }}>47</strong>
                <div style={{ fontSize: "0.75rem", color: "var(--ink-soft)", marginTop: "8px" }}>ZK proofs backing this report</div>
              </div>
            </div>

            <Panel title="Reporting Consequence" action={reportTitle} className="wide-panel">
              <ReportingCard payload={payload} activeStepIndex={activeStepIndex} candidate={selectedCandidate} />
            </Panel>
            <Panel title="CBAM Compliance Reports" action="export ready" className="wide-panel">
              <ReportTable />
            </Panel>
            <Panel title="Operational Snapshot">
              <SummaryStack
                rows={[
                  ["Current step", currentStep.label],
                  ["Scenario effect", scenario.downstream],
                  ["Quality score", `${qualityPct}%`],
                  ["Report state", reportTitle]
                ]}
              />
            </Panel>
          </section>
        )}
      </section>
    </main>
  );
}

function Panel({ title, action, className = "", children }: { title: string; action?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-head">
        <h2>{title}</h2>
        {action ? <span>{action}</span> : null}
      </div>
      {children}
    </section>
  );
}

function DevicePanel({
  payload,
  scenario,
  currentStep,
  activeStepIndex,
  guidedMode
}: {
  payload: Payload;
  scenario: Scenario;
  currentStep: SimulationStep;
  activeStepIndex: number;
  guidedMode: boolean;
}) {
  const statusClass = payload.edge_status.toLowerCase();
  const chamberFill = clamp(Math.round((payload.turbidity_raw / 1023) * 100), 16, 92);
  const gasHeight = clamp(Math.round(payload.gas_risk_score * 100), 10, 98);
  const energyHeight = clamp(Math.round((payload.energy_power_w / 1000) * 100), 12, 98);
  const flowActive = activeStepIndex >= stepIndexFromKey("sense");

  return (
    <section className={`device-stage ${statusClass}`} aria-label="Eco-Cipher Edge Verifier simulation">
      <div className={`scan-wash ${statusClass}`} />
      <div className="device-backdrop" />

      <div className="sample-chamber">
        <div className={`chamber-liquid ${statusClass}`} style={{ height: `${chamberFill}%` }} />
        <div className="chamber-ruler" />
        <div className={`flow-stream ${flowActive ? "active" : ""}`} />
      </div>

      <div className="device-render">
        <div className="lid-screw screw-a" />
        <div className="lid-screw screw-b" />
        <div className="lid-screw screw-c" />
        <div className="lid-screw screw-d" />
        <div className="device-title">ECO-CIPHER EDGE VERIFIER</div>

        <div className="oled">
          <span>{guidedMode ? "Guided mode" : "Manual mode"} · {currentStep.label}</span>
          <strong>{stageCopy(currentStep.key, payload)}</strong>
          <small>{stepNarrative(currentStep.key, payload)}</small>
        </div>

        <div className="sensor-bars" aria-label="Live sensor activity">
          <SensorBar label="pH" value={Math.round((payload.ph / 14) * 100)} tone={statusTone(payload.edge_status)} />
          <SensorBar label="Turb" value={Math.round((payload.turbidity_raw / 1023) * 100)} tone={statusTone(payload.edge_status)} />
          <SensorBar label="Gas" value={gasHeight} tone={payload.gas_risk_score > 0.55 ? "warning" : "neutral"} />
          <SensorBar label="Pwr" value={energyHeight} tone={payload.energy_power_w > 600 ? "verified" : "neutral"} />
        </div>

        <div className="led-row">
          <span className={payload.edge_status === "VERIFIED" ? "active green led" : "green led"} />
          <span className={payload.edge_status === "WARNING" ? "active yellow led" : "yellow led"} />
          <span className={payload.edge_status === "ANOMALY" ? "active red led" : "red led"} />
        </div>

        <div className="port-stack">
          {["PWR", "PH", "TURB", "FLOW", "TEMP", "GAS", "ENERGY"].map((port) => <span key={port}>{port}</span>)}
        </div>

        <div className="id-plate">ID: {DEVICE_ID}</div>
      </div>

      <div className="device-sidecard">
        <span>{scenario.sample} · {scenario.name}</span>
        <strong>{scenario.composition}</strong>
        <small>{scenario.narrative}</small>
      </div>
    </section>
  );
}

function SensorBar({ label, value, tone }: { label: string; value: number; tone: SimulationTone }) {
  return (
    <div className={`sensor-bar ${tone}`}>
      <small>{label}</small>
      <div className="sensor-bar-track">
        <div className="sensor-bar-fill" style={{ height: `${clamp(value, 4, 100)}%` }} />
      </div>
    </div>
  );
}

function MissionControl({
  guidedMode,
  activeStepIndex,
  onModeChange,
  onReplay,
  onStepSelect
}: {
  guidedMode: boolean;
  activeStepIndex: number;
  onModeChange: (value: boolean) => void;
  onReplay: () => void;
  onStepSelect: (step: SimulationStepKey) => void;
}) {
  return (
    <section className="mission-control">
      <div className="mission-head">
        <div>
          <span>Mission control</span>
          <strong>{guidedMode ? "Auto-sequencing proof story" : "Step-through diagnostic mode"}</strong>
        </div>
        <button className="utility-button" onClick={onReplay}>Replay</button>
      </div>

      <div className="mode-switch" role="tablist" aria-label="simulation mode">
        <button className={guidedMode ? "mode-pill active" : "mode-pill"} onClick={() => onModeChange(true)}>Guided</button>
        <button className={!guidedMode ? "mode-pill active" : "mode-pill"} onClick={() => onModeChange(false)}>Manual</button>
      </div>

      <div className="step-chip-row">
        {simulationSteps.map((step, index) => (
          <button
            key={step.key}
            className={index === activeStepIndex ? "step-chip active" : "step-chip"}
            onClick={() => onStepSelect(step.key)}
            disabled={guidedMode}
          >
            <span>{String(index + 1).padStart(2, "0")}</span>
            <strong>{step.label}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}

function ScenarioList({ scenarioKey, onChoose }: { scenarioKey: ScenarioKey; onChoose: (key: ScenarioKey) => void }) {
  return (
    <section className="scenario-panel">
      <div className="panel-head compact">
        <h2>Injection Scenarios</h2>
        <span>select sample</span>
      </div>
      <div className="scenario-list">
        {scenarios.map((item) => (
          <button
            className={item.key === scenarioKey ? "scenario selected" : "scenario"}
            key={item.key}
            onClick={() => onChoose(item.key)}
          >
            <span>{item.sample}</span>
            <strong>{item.name}</strong>
            <small>{item.composition}</small>
            <em>{item.downstream}</em>
          </button>
        ))}
      </div>
    </section>
  );
}

function NarrativePanel({
  scenario,
  currentStep,
  payload,
  proofStateLabel
}: {
  scenario: Scenario;
  currentStep: SimulationStep;
  payload: Payload;
  proofStateLabel: string;
}) {
  return (
    <section className="narrative-card">
      <span>Current stage</span>
      <strong>{currentStep.label}</strong>
      <p>{currentStep.detail}</p>
      <p>{scenario.downstream}</p>
      <div className="narrative-footer">
        <div>
          <small>Proof</small>
          <b>{proofStateLabel}</b>
        </div>
        <div>
          <small>AI class</small>
          <b>{payload.ai_waste_class}</b>
        </div>
      </div>
    </section>
  );
}

function MetricGrid({ payload }: { payload: Payload }) {
  return (
    <div className="metric-grid">
      <Metric label="pH" value={payload.ph.toFixed(2)} />
      <Metric label="Turbidity" value={payload.turbidity_raw.toString()} />
      <Metric label="Flow" value={`${payload.flow_rate_lpm.toFixed(2)} L/min`} />
      <Metric label="Temp" value={`${payload.temperature_c.toFixed(1)} C`} />
      <Metric label="Gas" value={payload.gas_raw.toString()} />
      <Metric label="Power" value={`${payload.energy_power_w.toFixed(1)} W`} />
      <Metric label="Volume" value={`${payload.estimated_volume_l.toFixed(1)} L`} />
      <Metric label="Quality" value={`${Math.round(payload.data_quality_score * 100)}%`} />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function FlowPanel({
  payload,
  activeStepIndex,
  onStepSelect,
  guidedMode
}: {
  payload: Payload;
  activeStepIndex: number;
  onStepSelect: (step: SimulationStepKey) => void;
  guidedMode: boolean;
}) {
  return (
    <div className="flow-panel">
      <div className="flow-track">
        {simulationSteps.map((step, index) => (
          <button
            key={step.key}
            className={`flow-step ${stepVisualState(index, activeStepIndex, payload)}`}
            onClick={() => onStepSelect(step.key)}
            disabled={guidedMode}
          >
            <span>{index + 1}</span>
            <strong>{step.label}</strong>
            <small>{stepNarrative(step.key, payload)}</small>
          </button>
        ))}
      </div>

      <div className="status-table">
        <Row label="OLED" value={payload.edge_status === "ANOMALY" ? "Manual review banner" : stageCopy(simulationSteps[activeStepIndex].key, payload)} />
        <Row label="LED state" value={payload.edge_status === "VERIFIED" ? "Green steady" : payload.edge_status === "WARNING" ? "Yellow pulse" : "Red alarm"} />
        <Row label="Buzzer" value={payload.edge_status === "ANOMALY" ? "Repeated alert" : payload.edge_status === "WARNING" ? "Short caution tone" : "Off"} />
        <Row label="Proof route" value={payload.edge_status === "ANOMALY" ? "Quarantine queue" : payload.edge_status === "WARNING" ? "Caution accepted" : "Automatic accept"} />
        <Row label="Carbon context" value={`${Math.round(payload.carbon_context_score * 100)}%`} />
      </div>
    </div>
  );
}

function OutcomeCard({
  payload,
  candidate,
  activeStepIndex
}: {
  payload: Payload;
  candidate: Candidate;
  activeStepIndex: number;
}) {
  const readyForMatch = activeStepIndex >= stepIndexFromKey("match");

  return (
    <div className={`outcome-card ${payload.edge_status.toLowerCase()}`}>
      <span>Platform consequence</span>
      <strong>
        {!readyForMatch
          ? "Receiver ranking waiting for proof"
          : payload.edge_status === "ANOMALY"
            ? "Receiver ranking halted"
            : `${candidate.factory} remains the strongest receiver`}
      </strong>
      <p>
        {payload.edge_status === "ANOMALY"
          ? "The platform preserves the edge evidence, but settlement cannot proceed without review."
          : payload.edge_status === "WARNING"
            ? "The receiver remains viable, but the exchange carries a caution note tied to proof quality."
            : "Proof is strong enough to support an automated receiver recommendation and reporting update."}
      </p>
      <div className="confidence">
        <span>Match confidence</span>
        <strong>{readyForMatch && payload.edge_status !== "ANOMALY" ? `${Math.round(payload.ai_match_confidence * 100)}%` : "held"}</strong>
      </div>
    </div>
  );
}

function CommitPanel({ payload, activeStepIndex }: { payload: Payload; activeStepIndex: number }) {
  const hashReady = activeStepIndex >= stepIndexFromKey("hash");
  const uploadReady = activeStepIndex >= stepIndexFromKey("upload");

  return (
    <div className="commit-panel">
      <div className="hash-card">
        <span>payload hash</span>
        <strong>{hashReady ? payload.payload_hash : "pending-local-fingerprint"}</strong>
      </div>
      <SummaryStack
        rows={[
          ["Data quality", `${Math.round(payload.data_quality_score * 100)}%`],
          ["Upload state", !uploadReady ? "queued" : payload.edge_status === "ANOMALY" ? "flagged" : "accepted"],
          ["Carbon context", `${Math.round(payload.carbon_context_score * 100)}%`],
          ["Anomaly flag", payload.anomaly_flag ? "true" : "false"]
        ]}
      />
    </div>
  );
}

function WiringMap() {
  return (
    <div className="wiring-table">
      {wiringRows.map(([module, pin, type]) => (
        <div className="wiring-row" key={module}>
          <span>{module}</span>
          <strong>{pin}</strong>
          <small>{type}</small>
        </div>
      ))}
    </div>
  );
}

function CurrentProofCard({
  payload,
  activeStepIndex,
  proofStateLabel
}: {
  payload: Payload;
  activeStepIndex: number;
  proofStateLabel: string;
}) {
  return (
    <div className="current-proof-card">
      <div>
        <span>Current device commitment</span>
        <strong>{activeStepIndex >= stepIndexFromKey("hash") ? payload.payload_hash : "pending"}</strong>
      </div>
      <div className="proof-pill-row">
        <Pill label="State" value={proofStateLabel} tone={statusTone(payload.edge_status)} />
        <Pill label="Signal" value={payload.ai_waste_class} tone="neutral" />
        <Pill label="Flow" value={`${payload.flow_rate_lpm.toFixed(2)} L/min`} tone="neutral" />
      </div>
    </div>
  );
}

function Pill({ label, value, tone }: { label: string; value: string; tone: SimulationTone }) {
  return (
    <div className={`pill ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ProofRows() {
  return (
    <div className="proof-rows">
      {proofs.map((proof) => (
        <div className="proof-row" key={proof.hash}>
          <span className={`state-dot ${proof.status === "valid" ? "verified" : "pending"}`} />
          <code>{proof.hash}</code>
          <strong>{proof.factory}</strong>
          <small>{proof.signal}</small>
          <b>{proof.status}</b>
          <time>{proof.time} ago</time>
        </div>
      ))}
    </div>
  );
}

function ActivityList() {
  return (
    <div className="activity-list">
      {activities.map((activity) => (
        <div className="activity-row" key={activity.title}>
          <span className={`state-dot ${activity.state}`} />
          <div>
            <strong>{activity.title}</strong>
            <small>{activity.detail}</small>
          </div>
          <time>{activity.time}</time>
        </div>
      ))}
    </div>
  );
}

function MatchHero({
  payload,
  candidate,
  volume,
  activeStepIndex
}: {
  payload: Payload;
  candidate: Candidate;
  volume: number;
  activeStepIndex: number;
}) {
  const matchLocked = activeStepIndex >= stepIndexFromKey("match");

  return (
    <div className="match-hero">
      <FactoryBlock label="Waste producer" id="Factory A #021" material={payload.ai_waste_class} volume={`${volume.toFixed(1)} L verified`} />
      <div className="exchange-glyph">{matchLocked && payload.edge_status !== "ANOMALY" ? "to" : "hold"}</div>
      <FactoryBlock
        label="Receiver"
        id={`${candidate.factory} #${candidate.id}`}
        material={payload.edge_status === "ANOMALY" ? "manual review required" : candidate.material}
        volume={payload.edge_status === "ANOMALY" ? "routing paused" : candidate.volume}
      />
    </div>
  );
}

function FactoryBlock({ label, id, material, volume }: { label: string; id: string; material: string; volume: string }) {
  return (
    <div className="factory-block">
      <span>{label}</span>
      <strong>{id}</strong>
      <small>{material}</small>
      <b>{volume}</b>
    </div>
  );
}

function CandidateTable({
  candidates,
  selectedCandidateId,
  onSelect,
  disabled
}: {
  candidates: Candidate[];
  selectedCandidateId: string;
  onSelect: (id: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="candidate-table">
      {candidates.map((candidate, index) => (
        <button
          className={candidate.id === selectedCandidateId ? "candidate-row selected" : "candidate-row"}
          key={candidate.id}
          onClick={() => onSelect(candidate.id)}
          disabled={disabled}
        >
          <span>{String(index + 1).padStart(2, "0")}</span>
          <strong>{candidate.factory}</strong>
          <small>{candidate.material}</small>
          <b>{candidate.score}%</b>
          <em>{candidate.distance}</em>
          <i>{candidate.impact.toFixed(1)} tCO2e/yr</i>
        </button>
      ))}
    </div>
  );
}

function ReportingCard({
  payload,
  activeStepIndex,
  candidate
}: {
  payload: Payload;
  activeStepIndex: number;
  candidate: Candidate;
}) {
  const ready = activeStepIndex >= stepIndexFromKey("report");

  return (
    <div className="reporting-card">
      <span>Reporting consequence</span>
      <strong>
        {!ready
          ? "Report waiting for final stage"
          : payload.edge_status === "ANOMALY"
            ? "Evidence routed to exception reporting"
            : `Report linked to ${candidate.factory} settlement context`}
      </strong>
      <p>
        {payload.edge_status === "ANOMALY"
          ? "The current payload remains auditable, but it is isolated from automatic settlement and filed for manual review."
          : "The reporting layer receives hash, quality, carbon context, and receiver intent as one evidence trail."}
      </p>
    </div>
  );
}

function ReportTable() {
  return (
    <div className="report-table">
      {reports.map((report) => (
        <div className="report-row" key={report.period}>
          <strong>{report.period}</strong>
          <span>{report.credits}</span>
          <small>{report.transactions} transactions</small>
          <code>{report.hash}</code>
          <em>{report.chain}</em>
          <b>{report.status}</b>
        </div>
      ))}
    </div>
  );
}

function SummaryStack({ rows }: { rows: Array<[string, string]> }) {
  return (
    <div className="status-table">
      {rows.map(([label, value]) => (
        <Row key={label} label={label} value={value} />
      ))}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
