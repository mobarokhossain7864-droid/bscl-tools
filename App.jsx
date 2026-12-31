import React, { useEffect, useMemo, useState } from "react";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  getAuth
} from "firebase/auth";
import {
  initializeApp,
  deleteApp
} from "firebase/app";
import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp
} from "firebase/firestore";
import { auth, db } from "./firebase";

const ADMIN_EMAIL = "mobarokhossain7864@gmail.com";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
import { Capacitor } from "@capacitor/core";
import {
  Filesystem,
  Directory,
  Encoding
} from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
const money = n =>
  Number(n || 0).toLocaleString("en-BD", {
    maximumFractionDigits: 2
  });

const dateText = date => {
  if (!date) return "";
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB");
};

const getWorkdays = (from, to) => {
  let count = 0;
  const d = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);

  while (d <= end) {
    if (d.getDay() !== 5) count++;
    d.setDate(d.getDate() + 1);
  }
  return count;
};

const monthEnd = date => {
  const d = new Date(`${date}T00:00:00`);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()).padStart(2, "0")}`;
};

const monthStart = date => `${date.slice(0, 7)}-01`;

const remainingWorkdays = date => {
  const end = monthEnd(date);
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + 1);
  if (d > new Date(`${end}T00:00:00`)) return 0;

  const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return getWorkdays(next, end);
};

function Button({
  children,
  onClick,
  type,
  color = "#175cd3",
  disabled = false
}) {
  return (
    <button
      type={type || (onClick ? "button" : "submit")}
      onClick={onClick}
      disabled={disabled}
      style={{
        background: disabled ? "#98a2b3" : color,
        color: "#fff",
        border: 0,
        borderRadius: 8,
        padding: "10px 14px",
        fontWeight: 600,
        cursor: disabled ? "not-allowed" : "pointer"
      }}
    >
      {children}
    </button>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder = "",
  required = false,
  min,
  step
}) {
  return (
    <label style={styles.field}>
      <span>{label}</span>
      <input
        type={type}
        value={value ?? ""}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        min={min}
        step={step}
        style={styles.input}
      />
    </label>
  );
}

function Card({ title, children }) {
  return (
    <section style={styles.card}>
      {title && <h3 style={{ marginTop: 0 }}>{title}</h3>}
      {children}
    </section>
  );
}

function Stat({ title, value, sub }) {
  return (
    <div style={styles.stat}>
      <div style={{ color: "#475467", fontSize: 13 }}>{title}</div>
      <strong style={{ fontSize: 22, display: "block", marginTop: 8 }}>
        {value}
      </strong>
      {sub && <small>{sub}</small>}
    </div>
  );
}

function downloadCSV(filename, rows) {
  const csv = rows.map(row =>
    row.map(value =>
      `"${String(value ?? "").replace(/"/g, '""')}"`
    ).join(",")
  ).join("\r\n");

  const blob = new Blob(["\uFEFF", csv], {
    type: "text/csv;charset=utf-8;"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function getRangeSales(sales, from, to) {
  return sales.filter(s => s.date >= from && s.date <= to);
}

function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [users, setUsers] = useState([]);
  const [sales, setSales] = useState([]);

  const [tab, setTab] = useState("dashboard");

  const [srName, setSrName] = useState("");
  const [srEmail, setSrEmail] = useState("");
  const [srPassword, setSrPassword] = useState("");
  const [srTarget, setSrTarget] = useState("");

  const [targetInputs, setTargetInputs] = useState({});
  const [saleDate, setSaleDate] = useState(today());
  const [saleAmount, setSaleAmount] = useState("");

  const [reportFrom, setReportFrom] = useState(monthStart(today()));
  const [reportTo, setReportTo] = useState(today());

  const [historyFrom, setHistoryFrom] = useState(monthStart(today()));
  const [historyTo, setHistoryTo] = useState(today());

  useEffect(() => {
    const stop = onAuthStateChanged(auth, async current => {
      setUser(current);
      setProfile(null);

      if (!current) {
        setLoading(false);
        return;
      }

      try {
        const snap = await getDoc(doc(db, "users", current.uid));

        if (snap.exists()) {
          setProfile({ uid: current.uid, ...snap.data() });
        } else if (
          current.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
        ) {
          const admin = {
            name: "Administrator",
            email: current.email,
            role: "admin",
            active: true,
            createdAt: serverTimestamp()
          };

          await setDoc(doc(db, "users", current.uid), admin);
          setProfile({ uid: current.uid, ...admin });
        } else {
          setError("Your user profile was not found. Contact Admin.");
        }
      } catch (e) {
        setError(e.message);
      }

      setLoading(false);
    });

    return () => stop();
  }, []);

  useEffect(() => {
    if (!profile?.active) return;

    let stopUsers;
    let stopSales;

    if (profile.role === "admin") {
      stopUsers = onSnapshot(
        collection(db, "users"),
        snap => {
          setUsers(
            snap.docs.map(d => ({ uid: d.id, ...d.data() }))
          );
        },
        e => setError(e.message)
      );

      stopSales = onSnapshot(
        collection(db, "sales"),
        snap => {
          setSales(
            snap.docs.map(d => ({ id: d.id, ...d.data() }))
          );
        },
        e => setError(e.message)
      );
    } else {
      stopSales = onSnapshot(
        query(
          collection(db, "sales"),
          where("userId", "==", profile.uid)
        ),
        snap => {
          setSales(
            snap.docs.map(d => ({ id: d.id, ...d.data() }))
          );
        },
        e => setError(e.message)
      );
    }

    return () => {
      stopUsers?.();
      stopSales?.();
    };
  }, [profile]);

  const mySales = useMemo(
    () => sales.filter(s => s.userId === profile?.uid),
    [sales, profile]
  );

  const myTotal = mySales.reduce(
    (sum, s) => sum + Number(s.amount || 0),
    0
  );

  const myTarget = Number(profile?.target || 0);
  const myGap = Math.max(0, myTarget - myTotal);
  const myLanding = myTarget ? myTotal / myTarget * 100 : 0;
  const remainingDays = remainingWorkdays(today());
  const myRDT = remainingDays ? myGap / remainingDays : myGap;

  const srUsers = users.filter(u => u.role === "sr");
  const zoneTotal = sales.reduce(
    (sum, s) => sum + Number(s.amount || 0),
    0
  );
  const zoneTarget = srUsers
    .filter(u => u.active)
    .reduce((sum, u) => sum + Number(u.target || 0), 0);

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    setMessage("");

    try {
      await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
    } catch (e) {
      setError(e.message);
    }
  }

  async function handleLogout() {
    setError("");
    try {
      await signOut(auth);
      setProfile(null);
      setUser(null);
      setUsers([]);
      setSales([]);
    } catch (e) {
      setError(e.message);
    }
  }

  async function handleAddSR(e) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!srName.trim() || !srEmail.trim() || !srPassword || !srTarget) {
      setError("Please complete all SR fields.");
      return;
    }

    if (Number(srTarget) < 0) {
      setError("Target cannot be negative.");
      return;
    }

    let secondaryApp;

    try {
      secondaryApp = initializeApp(
        auth.app.options,
        `bscl-secondary-${Date.now()}`
      );

      const secondaryAuth = getAuth(secondaryApp);

      const credential = await createUserWithEmailAndPassword(
        secondaryAuth,
        srEmail.trim(),
        srPassword
      );

      await setDoc(
        doc(db, "users", credential.user.uid),
        {
          name: srName.trim(),
          email: srEmail.trim(),
          role: "sr",
          target: Number(srTarget),
          active: true,
          createdAt: serverTimestamp()
        }
      );

      await signOut(secondaryAuth);

      setSrName("");
      setSrEmail("");
      setSrPassword("");
      setSrTarget("");
      setMessage("SR account created successfully.");
    } catch (e) {
      setError(e.message);
    } finally {
      if (secondaryApp) {
        try {
          await deleteApp(secondaryApp);
        } catch {
          // Secondary app may already be closed.
        }
      }
    }
  }

  async function handleSaveSale(e) {
    e.preventDefault();
    setError("");
    setMessage("");

    const amount = Number(saleAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a sales amount greater than zero.");
      return;
    }

    if (saleDate > today()) {
      setError("Future date sales cannot be entered.");
      return;
    }

    try {
      const id = `${profile.uid}_${saleDate}`;

      await setDoc(
        doc(db, "sales", id),
        {
          userId: profile.uid,
          srName: profile.name,
          date: saleDate,
          amount,
          updatedAt: serverTimestamp()
        }
      );

      setSaleAmount("");
      setMessage("Daily sales saved successfully.");
    } catch (e) {
      setError(e.message);
    }
  }

  async function handleTargetSave(sr) {
    setError("");
    setMessage("");

    const value = Number(targetInputs[sr.uid] ?? sr.target ?? 0);

    if (!Number.isFinite(value) || value < 0) {
      setError("Enter a valid target.");
      return;
    }

    try {
      await updateDoc(doc(db, "users", sr.uid), {
        target: value,
        updatedAt: serverTimestamp()
      });
      setMessage(`Target updated for ${sr.name}.`);
    } catch (e) {
      setError(e.message);
    }
  }

  async function handleToggleSR(sr) {
    setError("");
    setMessage("");

    try {
      await updateDoc(doc(db, "users", sr.uid), {
        active: !sr.active,
        updatedAt: serverTimestamp()
      });
      setMessage(
        `${sr.name} is now ${sr.active ? "inactive" : "active"}.`
      );
    } catch (e) {
      setError(e.message);
    }
  }

  async function handleDeleteSR(sr) {
    if (!window.confirm(
      `Delete ${sr.name}'s Firestore profile? Their Authentication account and sales history will remain.`
    )) return;

    setError("");

    try {
      await deleteDoc(doc(db, "users", sr.uid));
      setMessage("SR profile deleted. Authentication account must be removed separately by a Firebase administrator.");
    } catch (e) {
      setError(e.message);
    }
  }

  const performance = useMemo(() => {
    return srUsers.map(sr => {
      const total = sales
        .filter(s => s.userId === sr.uid)
        .reduce((sum, s) => sum + Number(s.amount || 0), 0);

      const target = Number(sr.target || 0);

      return {
        ...sr,
        total,
        landing: target ? total / target * 100 : 0,
        gap: Math.max(0, target - total),
        rdt: remainingDays ? Math.max(0, target - total) / remainingDays : Math.max(0, target - total)
      };
    });
  }, [srUsers, sales, remainingDays]);

  const reportSales = useMemo(
    () => getRangeSales(sales, reportFrom, reportTo),
    [sales, reportFrom, reportTo]
  );

  const historySales = useMemo(
    () => getRangeSales(mySales, historyFrom, historyTo),
    [mySales, historyFrom, historyTo]
  );

  const reportTotal = reportSales.reduce(
    (sum, s) => sum + Number(s.amount || 0),
    0
  );

  function exportSales() {
    const rows = [["Date", "SR Name", "Email", "Sales Amount"]];
    reportSales
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach(s => {
        const sr = users.find(u => u.uid === s.userId);
        rows.push([s.date, s.srName, sr?.email || "", s.amount]);
      });

    downloadCSV("BSCL_Sales_Report.csv", rows);
  }

  function exportRanking() {
    const rows = [[
      "SR Name", "Email", "Status", "Target",
      "Total Sales", "Landing %", "Gap", "RDT"
    ]];

    performance
      .slice()
      .sort((a, b) => b.landing - a.landing)
      .forEach(sr => {
        rows.push([
          sr.name,
          sr.email,
          sr.active ? "Active" : "Inactive",
          sr.target,
          sr.total,
          sr.landing.toFixed(2),
          sr.gap,
          sr.rdt.toFixed(2)
        ]);
      });

  async function downloadCSV(filename, rows) {
  try {
    const csv = "\uFEFF" + rows.map(row =>
      row.map(value =>
        `"${String(value ?? "").replace(/"/g, '""')}"`
      ).join(",")
    ).join("\r\n");

    if (Capacitor.isNativePlatform()) {
      const file = await Filesystem.writeFile({
        path: filename,
        data: csv,
        directory: Directory.Cache,
        encoding: Encoding.UTF8
      });

      await Share.share({
        title: filename,
        url: file.uri,
        dialogTitle: "Save Sales Report"
      });
      return;
    }

    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    alert("Report export failed: " + error.message);
  }
  }

  function exportMyHistory() {
    const rows = [["Date", "Sales Amount"]];
    historySales
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach(s => rows.push([s.date, s.amount]));

    downloadCSV("My_Sales_History.csv", rows);
  }

  if (loading) {
    return <div style={styles.center}>Loading BSCL Tools...</div>;
  }

  if (!user || !profile) {
    return (
      <main style={styles.loginPage}>
        <Card title="BSCL Tools">
          <p style={{ color: "#667085" }}>Sales Management System</p>

          <form onSubmit={handleLogin}>
            <Field
              label="Email Address"
              value={email}
              onChange={setEmail}
              type="email"
              required
            />
            <Field
              label="Password"
              value={password}
              onChange={setPassword}
              type="password"
              required
            />
            <Button type="submit">Login</Button>
          </form>

          {error && <p style={styles.error}>{error}</p>}
          {message && <p style={styles.success}>{message}</p>}
        </Card>
      </main>
    );
  }

  if (!profile.active) {
    return (
      <main style={styles.center}>
        <h2>Account Inactive</h2>
        <p>Please contact your administrator.</p>
        <Button onClick={handleLogout} color="#475467">Logout</Button>
      </main>
    );
  }

  return (
    <main style={styles.app}>
      <header style={styles.header}>
        <div>
          <h2 style={{ margin: 0 }}>BSCL Tools</h2>
          <small>
            {profile.name} · {profile.role.toUpperCase()}
          </small>
        </div>
        <Button onClick={handleLogout} color="#475467">
          Logout
        </Button>
      </header>

      {error && (
        <div style={styles.errorBox}>
          {error}
          <button style={styles.dismiss} onClick={() => setError("")}>×</button>
        </div>
      )}

      {message && (
        <div style={styles.successBox}>
          {message}
          <button style={styles.dismiss} onClick={() => setMessage("")}>×</button>
        </div>
      )}

      {profile.role === "admin" ? (
        <>
          <nav style={styles.nav}>
            <Button onClick={() => setTab("dashboard")}>Dashboard</Button>
            <Button onClick={() => setTab("sr")}>SR Management</Button>
            <Button onClick={() => setTab("reports")}>Reports</Button>
          </nav>

          {tab === "dashboard" && (
            <>
              <h2>Zone Dashboard</h2>

              <div style={styles.grid}>
                <Stat title="Total SR" value={srUsers.length} />
                <Stat title="Active SR" value={srUsers.filter(s => s.active).length} />
                <Stat title="Zone Target" value={money(zoneTarget)} />
                <Stat title="Zone Sales" value={money(zoneTotal)} />
                <Stat
                  title="Zone Landing"
                  value={`${zoneTarget ? (zoneTotal / zoneTarget * 100).toFixed(2) : "0.00"}%`}
                />
              </div>

              <Card title="SR Performance">
                <div style={styles.tableWrap}>
                  <table style={styles.table}>
                    <thead>
                      <tr>
                        <th>SR Name</th>
                        <th>Target</th>
                        <th>Total Sales</th>
                        <th>Landing</th>
                        <th>Gap</th>
                        <th>RDT</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {performance.map(sr => (
                        <tr key={sr.uid}>
                          <td>{sr.name}</td>
                          <td>{money(sr.target)}</td>
                          <td>{money(sr.total)}</td>
                          <td>{sr.landing.toFixed(2)}%</td>
                          <td>{money(sr.gap)}</td>
                          <td>{money(sr.rdt)}</td>
                          <td>{sr.active ? "Active" : "Inactive"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card title="Achievement Summary">
                {[70, 80, 90, 100].map(percent => {
                  const achieved = performance.filter(
                    s => s.target > 0 && s.landing >= percent
                  ).length;

                  return (
                    <p key={percent}>
                      {percent}% milestone achieved by {achieved} of {srUsers.length} SRs
                    </p>
                  );
                })}
              </Card>
            </>
          )}

          {tab === "sr" && (
            <>
              <Card title="Create New SR Account">
                <form onSubmit={handleAddSR}>
                  <Field
                    label="SR Name"
                    value={srName}
                    onChange={setSrName}
                    required
                  />
                  <Field
                    label="SR Email"
                    value={srEmail}
                    onChange={setSrEmail}
                    type="email"
                    required
                  />
                  <Field
                    label="Temporary Password"
                    value={srPassword}
                    onChange={setSrPassword}
                    type="password"
                    required
                  />
                  <Field
                    label="Monthly Target"
                    value={srTarget}
                    onChange={setSrTarget}
                    type="number"
                    min="0"
                    required
                  />
                  <Button type="submit">Create SR</Button>
                </form>
              </Card>

              <Card title="Manage SR Accounts">
                {srUsers.length === 0 && <p>No SR accounts found.</p>}

                {srUsers.map(sr => (
                  <div key={sr.uid} style={styles.srBox}>
                    <div style={styles.srHeader}>
                      <div>
                        <h3 style={{ margin: "0 0 5px" }}>{sr.name}</h3>
                        <small>{sr.email}</small>
                        <p style={{ marginBottom: 0 }}>
                          Status: <strong>{sr.active ? "Active" : "Inactive"}</strong>
                        </p>
                      </div>
                    </div>

                    <Field
                      label="Monthly Target"
                      type="number"
                      min="0"
                      value={targetInputs[sr.uid] ?? String(sr.target ?? 0)}
                      onChange={value =>
                        setTargetInputs(old => ({
                          ...old,
                          [sr.uid]: value
                        }))
                      }
                    />

                    <div style={styles.actions}>
                      <Button onClick={() => handleTargetSave(sr)}>
                        Save Target
                      </Button>
                      <Button
                        onClick={() => handleToggleSR(sr)}
                        color="#475467"
                      >
                        {sr.active ? "Deactivate" : "Activate"}
                      </Button>
                      <Button
                        onClick={() => handleDeleteSR(sr)}
                        color="#b42318"
                      >
                        Delete Profile
                      </Button>
                    </div>
                  </div>
                ))}
              </Card>
            </>
          )}

          {tab === "reports" && (
            <>
              <Card title="Report Date Range">
                <Field
                  label="From Date"
                  type="date"
                  value={reportFrom}
                  onChange={setReportFrom}
                />
                <Field
                  label="To Date"
                  type="date"
                  value={reportTo}
                  onChange={setReportTo}
                />

                <Stat title="Sales in Selected Period" value={money(reportTotal)} />
                <Stat title="Number of Entries" value={reportSales.length} />

                <div style={styles.actions}>
                  <Button
                    onClick={exportSales}
                    disabled={reportFrom > reportTo}
                  >
                    Export Date Range Sales
                  </Button>
                  <Button onClick={exportWeekly}>
                    Export Weekly Report
                  </Button>
                  <Button onClick={exportRanking}>
                    Export SR Ranking
                  </Button>
                  <Button onClick={() => window.print()} color="#475467">
                    Print / Save PDF
                  </Button>
                </div>
              </Card>

              <Card title="Zone Sales History">
                <div style={styles.tableWrap}>
                  <table style={styles.table}>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>SR Name</th>
                        <th>Sales</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportSales
                        .slice()
                        .sort((a, b) => b.date.localeCompare(a.date))
                        .map(s => (
                          <tr key={s.id}>
                            <td>{dateText(s.date)}</td>
                            <td>{s.srName}</td>
                            <td>{money(s.amount)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}
        </>
      ) : (
        <>
          <h2>My Performance</h2>

          <div style={styles.grid}>
            <Stat title="Monthly Target" value={money(myTarget)} />
            <Stat title="Total Sales" value={money(myTotal)} />
            <Stat title="Landing" value={`${myLanding.toFixed(2)}%`} />
            <Stat title="Target Gap" value={money(myGap)} />
            <Stat title="Remaining Working Days" value={remainingDays} />
            <Stat title="Required Daily Target (RDT)" value={money(myRDT)} />
          </div>

          <Card title="Achievement Milestones">
            {[70, 80, 90, 100].map(percent => {
              const milestone = myTarget * percent / 100;
              const remaining = Math.max(0, milestone - myTotal);
              const achieved = myTarget > 0 && myTotal >= milestone;

              return (
                <div key={percent} style={styles.milestone}>
                  <strong>{percent}% Target</strong>
                  <span>Goal: {money(milestone)}</span>
                  <span>
                    {achieved ? "Achieved" : `Remaining: ${money(remaining)}`}
                  </span>
                </div>
              );
            })}
          </Card>

          <Card title="Enter Daily Sales">
            <form onSubmit={handleSaveSale}>
              <Field
                label="Sales Date"
                type="date"
                value={saleDate}
                onChange={setSaleDate}
                required
              />
              <Field
                label="Daily Sales Amount"
                type="number"
                min="0.01"
                step="0.01"
                value={saleAmount}
                onChange={setSaleAmount}
                required
              />
              <Button type="submit">Save Daily Sales</Button>
            </form>
            <small>
              Saving sales for the same date updates that day's entry.
            </small>
          </Card>

          <Card title="My Sales History">
            <Field
              label="From Date"
              type="date"
              value={historyFrom}
              onChange={setHistoryFrom}
            />
            <Field
              label="To Date"
              type="date"
              value={historyTo}
              onChange={setHistoryTo}
            />

            <div style={styles.actions}>
              <Button
                onClick={exportMyHistory}
                disabled={historyFrom > historyTo}
              >
                Export My History
              </Button>
            </div>

            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Sales Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {historySales
                    .slice()
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map(s => (
                      <tr key={s.id}>
                        <td>{dateText(s.date)}</td>
                        <td>{money(s.amount)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </main>
  );
}

const styles = {
  app: {
    maxWidth: 1200,
    margin: "0 auto",
    padding: 16,
    color: "#101828",
    fontFamily: "Arial, sans-serif"
  },
  loginPage: {
    maxWidth: 430,
    margin: "45px auto",
    padding: 16,
    fontFamily: "Arial, sans-serif"
  },
  center: {
    textAlign: "center",
    padding: 35,
    fontFamily: "Arial, sans-serif"
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
    borderBottom: "1px solid #eaecf0",
    paddingBottom: 14
  },
  nav: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
    margin: "18px 0"
  },
  card: {
    background: "#fff",
    border: "1px solid #e4e7ec",
    borderRadius: 12,
    padding: 16,
    margin: "16px 0",
    boxShadow: "0 2px 8px #10182808"
  },
  field: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
    marginBottom: 14,
    fontSize: 14,
    fontWeight: 600
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    padding: 12,
    border: "1px solid #d0d5dd",
    borderRadius: 8,
    fontSize: 16,
    background: "#fff",
    color: "#101828"
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))",
    gap: 12
  },
  stat: {
    background: "#f9fafb",
    border: "1px solid #eaecf0",
    borderRadius: 10,
    padding: 15,
    minWidth: 0
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10
  },
  srBox: {
    border: "1px solid #eaecf0",
    borderRadius: 10,
    padding: 14,
    marginBottom: 12
  },
  srHeader: {
    display: "flex",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12
  },
  milestone: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 8,
    padding: "10px 0",
    borderBottom: "1px solid #eaecf0"
  },
  tableWrap: {
    width: "100%",
    overflowX: "auto"
  },
  table: {
    width: "100%",
    minWidth: 570,
    borderCollapse: "collapse",
    textAlign: "left"
  },
  error: {
    color: "#b42318",
    overflowWrap: "anywhere"
  },
  success: {
    color: "#067647",
    overflowWrap: "anywhere"
  },
  errorBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 8,
    background: "#fef3f2",
    color: "#b42318",
    overflowWrap: "anywhere"
  },
  successBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 8,
    background: "#ecfdf3",
    color: "#067647",
    overflowWrap: "anywhere"
  },
  dismiss: {
    float: "right",
    border: 0,
    background: "transparent",
    fontSize: 20,
    cursor: "pointer"
  }
};

export default App;
