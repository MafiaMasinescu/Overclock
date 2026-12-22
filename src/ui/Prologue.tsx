import { t, getLang } from "../i18n";
import { fmtCash, fmtDuration } from "../sim/format";
import { useClient } from "./hooks";
import { audio } from "../audio/audio";

function Person({ working, role }: { working: boolean; role: "c" | "v" | "i" }) {
  const ink = role === "c" ? "#1f6f96" : role === "v" ? "#a8321e" : "#7a6544";
  return (
    <svg viewBox="0 0 64 64">
      <circle cx="32" cy="16" r="7" fill={ink} opacity="0.85" />
      <path d="M20 40c0-9 5-15 12-15s12 6 12 15z" fill={ink} opacity="0.7" />
      <rect x="8" y="40" width="48" height="5" rx="1" fill="#5a4628" />
      <rect x="12" y="45" width="3" height="14" fill="#5a4628" /><rect x="49" y="45" width="3" height="14" fill="#5a4628" />
      <rect x="22" y="35" width="16" height="6" rx="1" fill="#f6efdc" stroke="#7a6544" strokeWidth="0.6" />
      {role === "v" && <path d="M25 37.5l2 2 4-4" stroke="#a8321e" strokeWidth="1.4" fill="none" />}
      <g className="pencil" style={{ animationPlayState: working ? "running" : "paused" }}>
        <path d="M34 39 L44 30" stroke="#2a2014" strokeWidth="2" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function Prologue({ onDone }: { onDone: () => void }) {
  const c = useClient();
  const s = c.state;
  const p = s.prologue;
  const lang = getLang();
  const idle = 8 - p.computers - p.verifiers;
  const roles: ("c" | "v" | "i")[] = [...Array(p.computers).fill("c"), ...Array(p.verifiers).fill("v"), ...Array(idle).fill("i")];
  const set = (cp: number, vf: number) => { if (c.cmd(c.game.setPrologueAlloc(cp, vf))) audio.play("typewriter"); };
  const cycle = (i: number) => {
    const r = roles[i];
    if (p.phase === "done") return;
    if (r === "i") set(p.computers + 1, p.verifiers);
    else if (r === "c") set(p.computers - 1, p.verifiers + 1);
    else set(p.computers, p.verifiers - 1);
  };
  const left = Math.max(0, (p.deadline - p.elapsed) / 10);
  const rateC = p.computers * 0.13 * (p.calculators ? 1.5 : 1) * 60;
  const rateV = p.verifiers * 0.32 * 60;
  const pending = Math.floor(p.computed);
  const done = p.phase === "done";
  return (
    <div className="prologue">
      <div className="paper">
        <div>
          <div className="kick">{t("pro.kicker")}</div>
          <h1>{t("pro.title")}</h1>
          {!done ? (
            <>
              <div className="memo-text">{t("pro.memo")}</div>
              <div className="stamp2">WAR DEPT. · PRIORITY</div>
              <div className="desks" data-tut="prologue-desks">
                {roles.map((r, i) => (
                  <div key={i} className={"desk " + r + (p.phase === "running" && r !== "i" ? " working" : "")} onClick={() => cycle(i)}>
                    <Person working={p.phase === "running" && r !== "i"} role={r} />
                    <span className="lbl">{r === "c" ? t("pro.computers").toUpperCase() : r === "v" ? t("pro.verifiers").toUpperCase() : "—"}</span>
                  </div>
                ))}
              </div>
              <div className="alloc">
                <div className="box"><div className="n" style={{ color: "#1f6f96" }}>{p.computers}</div><div className="k">{t("pro.computers")}</div>
                  <div className="pm"><button onClick={() => set(p.computers - 1, p.verifiers)}>−</button><button onClick={() => set(p.computers + 1, p.verifiers)}>+</button></div></div>
                <div className="box"><div className="n" style={{ color: "#a8321e" }}>{p.verifiers}</div><div className="k">{t("pro.verifiers")}</div>
                  <div className="pm"><button onClick={() => set(p.computers, p.verifiers - 1)}>−</button><button onClick={() => set(p.computers, p.verifiers + 1)}>+</button></div></div>
                <div className="box"><div className="n">{idle}</div><div className="k">{t("pro.idle")}</div></div>
              </div>
              <div className={"calc" + (p.calculators ? " on" : "")}>
                <div style={{ flex: 1 }}><b>{t("pro.calculators")}</b><div style={{ fontSize: 11, opacity: 0.75 }}>{t("pro.calculators_desc")}</div></div>
                <button className="pbtn alt" disabled={p.calculators} onClick={() => c.cmd(c.game.buyCalculators(), "cash")}>{p.calculators ? "✓" : "$300"}</button>
              </div>
              <div style={{ fontSize: 11.5, fontStyle: "italic", marginBottom: 12 }}>{t("pro.balance_hint")}</div>
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                {p.phase === "intro" ? (
                  <button className="pbtn" data-tut="prologue-start" onClick={() => c.cmd(c.game.startPrologue(), "taskAccept")}>{t("pro.start")}</button>
                ) : (
                  <div style={{ display: "flex", gap: 6 }}>
                    {[1, 2, 4].map((sp) => <button key={sp} className={"pbtn" + (c.speed === sp ? "" : " alt")} style={{ height: 32, padding: "0 12px" }} onClick={() => c.setSpeed(sp)}>{sp}×</button>)}
                  </div>
                )}
                <span style={{ flex: 1 }} />
                <button className="pbtn alt" style={{ height: 32 }} onClick={() => { c.game.skipTutorial(); c.handleEvents(); onDone(); c.enterBuild(); }}>{t("pro.skip")}</button>
              </div>
            </>
          ) : (
            <>
              <div className="memo-text">{t("pro.done_text")}</div>
              {p.elapsed > p.deadline && <div className="memo-text" style={{ color: "#a8321e", marginTop: 8 }}>{t("pro.late")}</div>}
              <div className="stamp2" style={{ borderColor: "#2a6a3a", color: "#2a6a3a" }}>{getLang() === "ro" ? "LIVRAT" : "DELIVERED"} · {fmtCash(p.elapsed <= p.deadline ? 1800 : 900, lang)}</div>
              <div style={{ marginTop: 20 }}><button className="pbtn" onClick={() => { onDone(); c.enterBuild(); }}>{t("pro.done_cta")} →</button></div>
            </>
          )}
        </div>
        <div className="ptable" data-tut="prologue-board">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <div style={{ fontFamily: "var(--display)", letterSpacing: "0.2em", fontSize: 12 }}>FIRING TABLE No. 7</div>
            <div className={"pclock" + (left < 20 && !done ? " late" : "")}>{fmtDuration(left)}</div>
          </div>
          <div style={{ fontSize: 10, letterSpacing: "0.15em", opacity: 0.7 }}>{t("pro.deadline").toUpperCase()}</div>
          <div className="grid60">
            {Array.from({ length: 60 }, (_, i) => <i key={i} className={i < Math.floor(p.verified) ? "v" : i < Math.floor(p.verified) + pending ? "p" : ""} />)}
          </div>
          <div className="pk">
            <span>{t("pro.points")}</span><b>{Math.floor(p.verified)} / {p.target}</b>
            <span>{t("pro.pending")}</span><b>{pending}</b>
            <span>{t("pro.errors")}</span><b style={{ color: "#a8321e" }}>{p.errors.toFixed(1)}</b>
            <span>{t("pro.rate", { r: Math.min(rateC, rateV).toFixed(1) })}</span><b>{rateC.toFixed(1)} → {rateV.toFixed(1)}</b>
          </div>
          <svg viewBox="0 0 300 120" style={{ width: "100%", marginTop: 12 }}>
            <path d="M10 110 H290 M10 110 V10" stroke="#5a4628" strokeWidth="1" />
            {[0.3, 0.45, 0.6].map((k, j) => {
              const pts = Array.from({ length: 40 }, (_, i) => { const x = i / 39; const y = Math.sin(x * Math.PI) * k * (1 - x * 0.3); return `${10 + x * 280},${110 - y * 160}`; });
              const shown = Math.floor((p.verified / p.target) * 40);
              return <polyline key={j} points={pts.slice(0, Math.max(0, shown - j * 6)).join(" ")} fill="none" stroke={j === 0 ? "#1f6f96" : j === 1 ? "#2a6a3a" : "#a8321e"} strokeWidth="1.6" />;
            })}
            <text x="290" y="104" textAnchor="end" fontSize="9" fill="#5a4628">RANGE (yd)</text>
            <text x="14" y="18" fontSize="9" fill="#5a4628">ALT</text>
          </svg>
        </div>
      </div>
    </div>
  );
}
