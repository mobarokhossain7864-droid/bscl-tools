import React, { useEffect, useMemo, useState } from "react";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  getAuth
} from "firebase/auth";

import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot
} from "firebase/firestore";

import { initializeApp, deleteApp } from "firebase/app";

import app, { auth, db } from "./firebase.js";

const today = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const srEmail = id =>
  "sr_" +
  id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_") +
  "@bscltools.com";

const money = value =>
  Number(value || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2
  });

function workdays(from, to) {
  if (!from || !to || from > to) return 0;

  let count = 0;
  const d = new Date(from + "T12:00:00");
  const end = new Date(to + "T12:00:00");

  while (d <= end) {
    if (d.getDay() !== 5) count++;
    d.setDate(d.getDate() + 1);
  }

  return count;
}

function getMonthEnd() {
  const d = new Date();
  return new Date(
    d.getFullYear(),
    d.getMonth() + 1,
    0
  ).toISOString().slice(0, 10);
}

export default function App() {
  const [login, setLogin] = useState(null);
  const [profile, setProfile] = useState(null);
  const [users, setUsers] = useState([]);
  const [sales, setSales] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [tab, setTab] = useState("Dashboard");

  const [uid, setUid] = useState("");
  const [password, setPassword] = useState("");

  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [newUid, setNewUid] = useState("");
  const [newPass, setNewPass] = useState("");

  const [salesDate, setSalesDate] = useState(today());
  const [amount, setAmount] = useState("");

  const [selected, setSelected] = useState("All");
  const [reportFrom, setReportFrom] = useState(
    today().slice(0, 8) + "01"
  );
  const [reportTo, setReportTo] = useState(today());

  const isAdmin = profile?.role === "admin";

  // Authentication
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async user => {
      setLogin(user);
      setProfile(null);

      if (!user) {
        setLoading(false);
        return;
      }

      try {
        const snap = await getDoc(doc(db, "users", user.uid));

        if (!snap.exists()) {
          await signOut(auth);
          setError("User profile not found. Contact administrator.");
          setLoading(false);
          return;
        }

        const data = snap.data();

        if (data.active === false) {
          await signOut(auth);
          setError("Your account is inactive. Contact administrator.");
          setLoading(false);
          return;
        }

        setProfile({ id: user.uid, ...data });
        setError("");
      } catch (e) {
        setError(e.message);
      }

      setLoading(false);
    });

    return unsubscribe;
  }, []);

  // Realtime Firestore data
  useEffect(() => {
    if (!profile) return;

    const unsubscribeUsers = onSnapshot(
      collection(db, "users"),
      snapshot => {
        setUsers(
          snapshot.docs.map(d => ({
            id: d.id,
            ...d.data()
          }))
        );
      },
      e => setError(e.message)
    );

    const unsubscribeSales = onSnapshot(
      collection(db, "sales"),
      snapshot => {
        setSales(
          snapshot.docs.map(d => ({
            id: d.id,
            ...d.data()
          }))
        );
      },
      e => setError(e.message)
    );

    return () => {
      unsubscribeUsers();
      unsubscribeSales();
    };
  }, [profile]);

  const activeUsers = useMemo(
    () => users.filter(u => u.active === true),
    [users]
  );

  const visibleUsers = isAdmin
    ? activeUsers
    : activeUsers.filter(u => u.id === login?.uid);

  const getTotal = id =>
    sales
      .filter(s => s.userId === id)
      .reduce((sum, s) => sum + Number(s.amount || 0), 0);

  const getStats = user => {
    const total = getTotal(user.id);
    const userTarget = Number(user.target || 0);
    const achievement = userTarget
      ? (total / userTarget) * 100
      : 0;

    const remaining = Math.max(0, userTarget - total);
    const endDate = user.endDate || getMonthEnd();
    const days = workdays(today(), endDate);
    const rdt = days > 0 ? remaining / days : remaining;

    return {
      total,
      achievement,
      remaining,
      days,
      rdt
    };
  };

  const totalZone = activeUsers.reduce(
    (sum, u) => sum + getTotal(u.id),
    0
  );

  const targetZone = activeUsers.reduce(
    (sum, u) => sum + Number(u.target || 0),
    0
  );

  const zoneAchievement = targetZone
    ? (totalZone / targetZone) * 100
    : 0;

  // Login
  const loginUser = async () => {
    try {
      setError("");
      setSuccess("");

      if (!uid.trim() || !password) {
        setError("Enter User ID and Password.");
        return;
      }

      const email = uid.includes("@")
        ? uid.trim().toLowerCase()
        : srEmail(uid);

      await signInWithEmailAndPassword(
        auth,
        email,
        password
      );
    } catch (e) {
  console.error("LOGIN ERROR:", e.code, e.message);
  setError(e.code + ": " + e.message);
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      setProfile(null);
      setTab("Dashboard");
      setPassword("");
      setSuccess("");
    } catch (e) {
      setError(e.message);
    }
  };

  // Create SR
  const saveSR = async () => {
    if (!isAdmin) return;

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      if (
        !name.trim() ||
        !newUid.trim() ||
        newPass.length < 6 ||
        Number(target) <= 0
      ) {
        setError("Enter valid details. Password must be at least 6 characters and target must be positive.");
        return;
      }

      const duplicate = users.some(
        u => u.userId?.toLowerCase() === newUid.trim().toLowerCase()
      );

      if (duplicate) {
        setError("This User ID already exists.");
        return;
      }

      const secondaryApp = initializeApp(
        app.options,
        "secondary-" + Date.now()
      );

      const secondaryAuth = getAuth(secondaryApp);

      try {
        const credential = await createUserWithEmailAndPassword(
          secondaryAuth,
          srEmail(newUid),
          newPass
        );

        await setDoc(
          doc(db, "users", credential.user.uid),
          {
            name: name.trim(),
            userId: newUid.trim(),
            role: "sr",
            target: Number(target),
            active: true,
            endDate: getMonthEnd(),
            createdAt: new Date().toISOString()
          }
        );

        await signOut(secondaryAuth);

        setSuccess("SR created successfully.");

        setName("");
        setNewUid("");
        setNewPass("");
        setTarget("");
      } finally {
        await deleteApp(secondaryApp);
      }
    } catch (e) {
      setError("SR creation failed: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  // Save daily sales
  const saveSales = async () => {
    if (!login || isAdmin) return;

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const value = Number(amount);

      if (
        !Number.isFinite(value) ||
        value < 0 ||
        !salesDate
      ) {
        setError("Enter a valid sales amount and date.");
        return;
      }

      const existing = sales.find(
        s =>
          s.userId === login.uid &&
          s.date === salesDate
      );

      const id = existing
        ? existing.id
        : login.uid + "_" + salesDate;

      await setDoc(
        doc(db, "sales", id),
        {
          userId: login.uid,
          date: salesDate,
          amount: value,
          updatedAt: new Date().toISOString()
        }
      );

      setAmount("");
      setSuccess("Sales saved successfully.");
    } catch (e) {
      setError("Unable to save sales: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  // Update target
  const updateTarget = async (id, value) => {
    if (!isAdmin) return;

    try {
      const n = Number(value);

      if (!Number.isFinite(n) || n <= 0) {
        setError("Target must be greater than zero.");
        return;
      }

      await updateDoc(doc(db, "users", id), {
        target: n
      });

      setSuccess("Target updated successfully.");
    } catch (e) {
      setError(e.message);
    }
  };

  // Activate / deactivate SR
  const toggleSR = async user => {
    if (!isAdmin) return;

    try {
      await updateDoc(doc(db, "users", user.id), {
        active: !user.active
      });

      setSuccess(
        user.active
          ? "SR deactivated successfully."
          : "SR activated successfully."
      );
    } catch (e) {
      setError(e.message);
    }
  };

  // Weekly sales
  const weeklyTotal = id => {
    const start = new Date();
    start.setDate(start.getDate() - 6);

    const from = [
      start.getFullYear(),
      String(start.getMonth() + 1).padStart(2, "0"),
      String(start.getDate()).padStart(2, "0")
    ].join("-");

    return sales
      .filter(
        s =>
          s.userId === id &&
          s.date >= from &&
          s.date <= today()
      )
      .reduce((sum, s) => sum + Number(s.amount || 0), 0);
  };

  // Date range report
  const periodTotal = id =>
    sales
      .filter(
        s =>
          s.userId === id &&
          s.date >= reportFrom &&
          s.date <= reportTo
      )
      .reduce((sum, s) => sum + Number(s.amount || 0), 0);

  const reportUsers = visibleUsers.filter(
    u => selected === "All" || u.id === selected
  );

  const Card = ({ title, value }) => (
    <div style={styles.card}>
      <div style={styles.cardTitle}>{title}</div>
      <div style={styles.cardValue}>{value}</div>
    </div>
  );

  const Section = ({ title, children }) => (
    <section style={styles.panel}>
      <h3 style={styles.sectionTitle}>{title}</h3>
      {children}
    </section>
  );

  const Button = ({ children, onClick, disabled, secondary }) => (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        ...styles.button,
        ...(secondary ? styles.secondaryButton : {}),
        opacity: disabled ? 0.6 : 1
      }}
    >
      {children}
    </button>
  );

  if (loading) {
    return (
      <div style={styles.loading}>
        <h2>BSCL TOOLS</h2>
        <p>Loading...</p>
      </div>
    );
  }

  // Login screen
  if (!login || !profile) {
    return (
      <div style={styles.loginPage}>
        <div style={styles.loginBox}>
          <h1 style={styles.brand}>BSCL TOOLS</h1>
          <p style={styles.subtitle}>Sales Management System</p>

          <form
            onSubmit={e => {
              e.preventDefault();
              loginUser();
            }}
          >
            <Field
              placeholder="User ID or Admin Email"
              value={uid}
              onChange={e => setUid(e.target.value)}
              autoComplete="username"
            />

            <Field
              placeholder="Password"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="current-password"
            />

            <Button disabled={saving}>LOGIN</Button>
          </form>

          {error && <p style={styles.error}>{error}</p>}

          <small style={styles.muted}>
            Authorized users only
          </small>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.app}>
      <header style={styles.header}>
        <div>
          <h2 style={{ margin: 0 }}>BSCL TOOLS</h2>
          <small>
            {profile.name} | {profile.role?.toUpperCase()}
          </small>
        </div>

        <Button secondary onClick={logout}>
          Logout
        </Button>
      </header>

      <nav style={styles.nav}>
        {[
          "Dashboard",
          ...(isAdmin
            ? ["Manage SR", "Reports"]
            : ["Daily Sales", "My Report"])
        ].map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              ...styles.navButton,
              ...(tab === t ? styles.activeTab : {})
            }}
          >
            {t}
          </button>
        ))}
      </nav>

      <main style={styles.main}>
        {error && (
          <div style={styles.errorBox}>
            {error}
            <button
              style={styles.close}
              onClick={() => setError("")}
            >
              ×
            </button>
          </div>
        )}

        {success && (
          <div style={styles.successBox}>
            {success}
            <button
              style={styles.close}
              onClick={() => setSuccess("")}
            >
              ×
            </button>
          </div>
        )}

        {/* DASHBOARD */}
        {tab === "Dashboard" && (
          <>
            <h2>Dashboard</h2>

            {isAdmin ? (
              <div style={styles.grid}>
                <Card
                  title="Active SR"
                  value={activeUsers.length}
                />
                <Card
                  title="Total Zone Sales"
                  value={money(totalZone)}
                />
                <Card
                  title="Zone Target"
                  value={money(targetZone)}
                />
                <Card
                  title="Zone Achievement"
                  value={zoneAchievement.toFixed(2) + "%"}
                />
              </div>
            ) : (
              <div style={styles.grid}>
                <Card
                  title="My Target"
                  value={money(profile.target)}
                />
                <Card
                  title="My Total Sales"
                  value={money(getTotal(login.uid))}
                />
                <Card
                  title="Achievement"
                  value={getStats(profile).achievement.toFixed(2) + "%"}
                />
                <Card
                  title="Remaining Landing"
                  value={money(getStats(profile).remaining)}
                />
              </div>
            )}

            <h3>Sales Performance</h3>

            {visibleUsers.map(u => {
              const s = getStats(u);

              return (
                <Section key={u.id} title={u.name}>
                  <div style={styles.statsGrid}>
                    <p>Target: <b>{money(u.target)}</b></p>
                    <p>Total Sales: <b>{money(s.total)}</b></p>
                    <p>Achievement: <b>{s.achievement.toFixed(2)}%</b></p>
                    <p>Landing: <b>{money(s.remaining)}</b></p>
                    <p>RDT: <b>{money(s.rdt)}</b></p>
                    <p>Remaining Working Days: <b>{s.days}</b></p>
                  </div>

                  <div style={styles.progress}>
                    <div
                      style={{
                        ...styles.progressFill,
                        width: Math.min(100, s.achievement) + "%"
                      }}
                    />
                  </div>
                </Section>
              );
            })}
          </>
        )}

        {/* MANAGE SR */}
        {tab === "Manage SR" && isAdmin && (
          <>
            <h2>Manage SR</h2>

            <Section title="Create New SR">
              <Field
                placeholder="SR Name"
                value={name}
                onChange={e => setName(e.target.value)}
              />

              <Field
                placeholder="Target"
                type="number"
                value={target}
                onChange={e => setTarget(e.target.value)}
              />

              <Field
                placeholder="User ID"
                value={newUid}
                onChange={e => setNewUid(e.target.value)}
              />

              <Field
                placeholder="Password (minimum 6 characters)"
                type="password"
                value={newPass}
                onChange={e => setNewPass(e.target.value)}
              />

              <Button onClick={saveSR} disabled={saving}>
                {saving ? "Creating..." : "Create SR"}
              </Button>
            </Section>

            <h3>SR List ({users.filter(u => u.role === "sr").length})</h3>

            {users
              .filter(u => u.role === "sr")
              .map(u => (
                <SRCard
                  key={u.id}
                  user={u}
                  onTarget={updateTarget}
                  onToggle={toggleSR}
                />
              ))}
          </>
        )}

        {/* DAILY SALES */}
        {tab === "Daily Sales" && !isAdmin && (
          <>
            <h2>Daily Sales Entry</h2>

            <Section title="Enter Daily Sales">
              <label style={styles.label}>Sales Date</label>

              <Field
                type="date"
                value={salesDate}
                onChange={e => setSalesDate(e.target.value)}
                max={today()}
              />

              <label style={styles.label}>Sales Amount</label>

              <Field
                type="number"
                min="0"
                placeholder="Enter sales amount"
                value={amount}
                onChange={e => setAmount(e.target.value)}
              />

              <p>
                Existing Sales:{" "}
                <b>
                  {money(
                    sales.find(
                      s =>
                        s.userId === login.uid &&
                        s.date === salesDate
                    )?.amount || 0
                  )}
                </b>
              </p>

              <Button onClick={saveSales} disabled={saving}>
                {saving ? "Saving..." : "Save Sales"}
              </Button>
            </Section>

            <Section title="Recent Sales">
              {sales
                .filter(s => s.userId === login.uid)
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 10)
                .map(s => (
                  <div style={styles.historyRow} key={s.id}>
                    <span>{s.date}</span>
                    <b>{money(s.amount)}</b>
                  </div>
                ))}
            </Section>
          </>
        )}

        {/* REPORTS */}
        {(tab === "Reports" || tab === "My Report") && (
          <>
            <h2>Sales Reports</h2>

            {isAdmin && (
              <Section title="Report Filters">
                <label style={styles.label}>Select SR</label>

                <select
                  style={styles.input}
                  value={selected}
                  onChange={e => setSelected(e.target.value)}
                >
                  <option value="All">All SRs</option>
                  {activeUsers.map(u => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </Section>
            )}

            <Section title="Date Range Report">
              <label style={styles.label}>From Date</label>
              <Field
                type="date"
                value={reportFrom}
                onChange={e => setReportFrom(e.target.value)}
              />

              <label style={styles.label}>To Date</label>
              <Field
                type="date"
                value={reportTo}
                onChange={e => setReportTo(e.target.value)}
              />

              {reportFrom > reportTo && (
                <p style={styles.error}>
                  From date cannot be after To date.
                </p>
              )}
            </Section>

            {isAdmin && selected === "All" && (
              <div style={styles.grid}>
                <Card
                  title="Zone Period Sales"
                  value={money(
                    reportUsers.reduce(
                      (sum, u) => sum + periodTotal(u.id),
                      0
                    )
                  )}
                />
                <Card
                  title="Zone Total Sales"
                  value={money(totalZone)}
                />
              </div>
            )}

            {reportUsers.map(u => {
              const s = getStats(u);
              const period = reportFrom <= reportTo
                ? periodTotal(u.id)
                : 0;

              return (
                <Section key={u.id} title={u.name}>
                  <p>Target: <b>{money(u.target)}</b></p>
                  <p>Total Sales: <b>{money(s.total)}</b></p>
                  <p>Weekly Sales: <b>{money(weeklyTotal(u.id))}</b></p>
                  <p>Period Sales: <b>{money(period)}</b></p>
                  <p>Landing: <b>{money(s.remaining)}</b></p>
                  <p>Achievement: <b>{s.achievement.toFixed(2)}%</b></p>
                  <p>RDT: <b>{money(s.rdt)}</b></p>

                  <h4>Achievement Milestones</h4>

                  {[70, 80, 90, 100].map(percent => {
                    const needed = Math.max(
                      0,
                      Number(u.target || 0) * percent / 100 - s.total
                    );

                    return (
                      <div
                        key={percent}
                        style={styles.historyRow}
                      >
                        <span>{percent}%</span>
                        <span>
                          Remaining: {money(needed)}
                        </span>
                        <b>
                          Daily: {money(
                            s.days ? needed / s.days : 0
                          )}
                        </b>
                      </div>
                    );
                  })}

                  <h4>Daily Sales History</h4>

                  {sales
                    .filter(
                      x =>
                        x.userId === u.id &&
                        x.date >= reportFrom &&
                        x.date <= reportTo
                    )
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map(x => (
                      <div
                        key={x.id}
                        style={styles.historyRow}
                      >
                        <span>{x.date}</span>
                        <b>{money(x.amount)}</b>
                      </div>
                    ))}
                </Section>
              );
            })}
          </>
        )}
      </main>

      <footer style={styles.footer}>
        BSCL TOOLS © 2026
      </footer>
    </div>
  );
}

// SR Card component
function SRCard({ user, onTarget, onToggle }) {
  const [target, setTarget] = useState(String(user.target || ""));

  useEffect(() => {
    setTarget(String(user.target || ""));
  }, [user.target]);

  return (
    <section style={styles.panel}>
      <h3>{user.name}</h3>

      <p>User ID: {user.userId}</p>

      <p>
        Status:{" "}
        <b style={{ color: user.active ? "#15803d" : "#dc2626" }}>
          {user.active ? "Active" : "Inactive"}
        </b>
      </p>

      <label style={styles.label}>Target</label>

      <input
        type="number"
        min="1"
        value={target}
        onChange={e => setTarget(e.target.value)}
        style={styles.input}
      />

      <button
        style={styles.button}
        onClick={() => onTarget(user.id, target)}
      >
        Update Target
      </button>

      <button
        style={{
          ...styles.button,
          background: user.active ? "#dc2626" : "#15803d"
        }}
        onClick={() => onToggle(user)}
      >
        {user.active ? "Deactivate SR" : "Activate SR"}
      </button>
    </section>
  );
}

const styles = {
  app: {
    minHeight: "100vh",
    background: "#f1f5f9",
    color: "#102a43",
    fontFamily: "Arial, sans-serif",
    paddingBottom: 30
  },

  header: {
    background: "#102a43",
    color: "white",
    padding: 18,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10
  },

  brand: {
    color: "#102a43",
    fontSize: 28,
    marginBottom: 5
  },

  subtitle: {
    color: "#627d98",
    marginBottom: 25
  },

  nav: {
    display: "flex",
    gap: 6,
    overflowX: "auto",
    background: "white",
    padding: 10
  },

  navButton: {
    border: "none",
    background: "#e2e8f0",
    color: "#102a43",
    padding: "11px 15px",
    borderRadius: 7,
    whiteSpace: "nowrap",
    cursor: "pointer"
  },

  activeTab: {
    background: "#1683d8",
    color: "white"
  },

  main: {
    maxWidth: 1100,
    margin: "auto",
    padding: 12
  },

  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
    gap: 10,
    marginBottom: 20
  },

  card: {
    background: "white",
    padding: 16,
    borderRadius: 10,
    boxShadow: "0 2px 7px #0001",
    minWidth: 0
  },

  cardTitle: {
    color: "#627d98",
    fontSize: 13
  },

  cardValue: {
    fontSize: 21,
    fontWeight: "bold",
    marginTop: 9,
    overflowWrap: "anywhere"
  },

  panel: {
    background: "white",
    margin: "12px 0",
    padding: 16,
    borderRadius: 10,
    boxShadow: "0 2px 7px #0001"
  },

  sectionTitle: {
    marginTop: 0,
    color: "#102a43"
  },

  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
    gap: 8
  },

  input: {
    display: "block",
    boxSizing: "border-box",
    width: "100%",
    padding: 12,
    margin: "8px 0 14px",
    border: "1px solid #cbd5e1",
    borderRadius: 7,
    fontSize: 15,
    background: "white",
    color: "#102a43"
  },

  label: {
    display: "block",
    fontSize: 14,
    fontWeight: "bold",
    marginTop: 10
  },

  button: {
    border: "none",
    background: "#1683d8",
    color: "white",
    padding: "12px 16px",
    borderRadius: 7,
    cursor: "pointer",
    fontWeight: "bold",
    margin: "5px 5px 5px 0"
  },

  secondaryButton: {
    background: "#486581"
  },

  progress: {
    height: 9,
    background: "#dbe4ee",
    borderRadius: 10,
    overflow: "hidden",
    marginTop: 12
  },

  progressFill: {
    height: "100%",
    background: "#1683d8",
    borderRadius: 10
  },

  loginPage: {
    minHeight: "100vh",
    background: "#102a43",
    display: "grid",
    placeItems: "center",
    padding: 20,
    fontFamily: "Arial, sans-serif",
    boxSizing: "border-box"
  },

  loginBox: {
    background: "white",
    width: "100%",
    maxWidth: 380,
    padding: 25,
    borderRadius: 15,
    boxSizing: "border-box",
    textAlign: "center"
  },

  loading: {
    minHeight: "100vh",
    display: "grid",
    placeContent: "center",
    textAlign: "center",
    fontFamily: "Arial"
  },

  error: {
    color: "#dc2626",
    fontSize: 14
  },

  errorBox: {
    padding: 12,
    background: "#fee2e2",
    color: "#991b1b",
    borderRadius: 8,
    marginBottom: 12
  },

  successBox: {
    padding: 12,
    background: "#dcfce7",
    color: "#166534",
    borderRadius: 8,
    marginBottom: 12
  },

  close: {
    float: "right",
    border: "none",
    background: "transparent",
    fontSize: 20,
    cursor: "pointer"
  },

  muted: {
    display: "block",
    marginTop: 20,
    color: "#627d98"
  },

  historyRow: {
    display: "flex",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    padding: "10px 0",
    borderBottom: "1px solid #e2e8f0",
    fontSize: 14
  },

  footer: {
    textAlign: "center",
    padding: 20,
    color: "#627d98",
    fontSize: 13
  }
};
function Field(props) {
  return (
    <input
      {...props}
      style={{ ...styles.input, ...props.style }}
    />
  );
}
