import React, { useEffect, useMemo, useState } from "react";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  getAuth
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp
} from "firebase/firestore";
import { initializeApp, deleteApp } from "firebase/app";
import { auth, db } from "./firebase";

const ADMIN_EMAIL = "mobarokhossain7864@gmail.com";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const money = n =>
  Number(n || 0).toLocaleString("en-BD", {
    maximumFractionDigits: 2
  });

function workdaysLeft() {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  let count = 0;

  for (
    let d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    d <= end;
    d.setDate(d.getDate() + 1)
  ) {
    if (d.getDay() !== 5) count++;
  }
  return count;
}

function Button({ children, onClick, color = "#155eef", disabled = false }) {
  return (
    <button
      type={onClick ? "button" : "submit"}
      style={{
        background: disabled ? "#999" : color,
        color: "white",
        border: 0,
        borderRadius: 8,
        padding: "11px 15px",
        fontWeight: 600,
        cursor: disabled ? "not-allowed" : "pointer"
      }}
    >
      {children}
    </button>
  );
}

function Field({ label, value, onChange, type = "text", placeholder = "" }) {
  return (
    <label style={{ display: "block", marginBottom: 13, width: "100%" }}>
      <div style={{ fontSize: 13, marginBottom: 5, color: "#344054" }}>
        {label}
      </div>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        style={{
          width: "100%",
          boxSizing: "border-box",
          padding: 12,
          border: "1px solid #cbd5e1",
          borderRadius: 8,
          fontSize: 16,
          outlineColor: "#155eef",
          background: "#fff"
        }}
      />
    </label>
  );
}

function Card({ title, children }) {
  return (
    <section style={{
      background: "#fff",
      padding: 16,
      borderRadius: 12,
      marginBottom: 14,
      boxShadow: "0 1px 5px #00000012"
    }}>
      {title && <h3 style={{ margin: "0 0 13px", color: "#172b4d" }}>{title}</h3>}
      {children}
    </section>
  );
}

function Stat({ label, value }) {
  return (
    <div style={{
      background: "#eef4ff",
      borderRadius: 9,
      padding: 12,
      minWidth: 0
    }}>
      <div style={{ fontSize: 12, color: "#475467" }}>{label}</div>
      <strong style={{ fontSize: 19, color: "#123b75" }}>{value}</strong>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [users, setUsers] = useState([]);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [srName, setSrName] = useState("");
  const [srEmail, setSrEmail] = useState("");
  const [srPassword, setSrPassword] = useState("");
  const [srTarget, setSrTarget] = useState("");

  const [saleAmount, setSaleAmount] = useState("");
  const [saleDate, setSaleDate] = useState(today());
  const [targetEdits, setTargetEdits] = useState({});

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async currentUser => {
      setUser(currentUser);
      setProfile(null);
      setLoading(true);
      setError("");

      if (!currentUser) {
        setLoading(false);
        return;
      }

      try {
        const ref = doc(db, "users", currentUser.uid);
        let snap = await getDoc(ref);

        if (!snap.exists() && currentUser.email?.toLowerCase() === ADMIN_EMAIL) {
          const adminProfile = {
            name: "Administrator",
            email: ADMIN_EMAIL,
            role: "admin",
            active: true,
            target: 0,
            createdAt: serverTimestamp()
          };
          await setDoc(ref, adminProfile);
          snap = await getDoc(ref);
        }

        if (!snap.exists()) {
          await signOut(auth);
          setError("User profile not found. Contact administrator.");
          setLoading(false);
          return;
        }

        const data = snap.data();
        if (data.active === false) {
          await signOut(auth);
          setError("Your account is inactive.");
          setLoading(false);
          return;
        }

        setProfile({ id: snap.id, ...data });
        setLoading(false);
      } catch (e) {
        setError(e.message || "Unable to load profile.");
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user || !profile) return;

    let stopUsers = () => {};
    let stopSales = () => {};

    if (profile.role === "admin") {
      stopUsers = onSnapshot(
        collection(db, "users"),
        snap => setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
        e => setError(e.message)
      );

      stopSales = onSnapshot(
        collection(db, "sales"),
        snap => setSales(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
        e => setError(e.message)
      );
    } else {
      const q = query(
        collection(db, "sales"),
        where("userId", "==", user.uid)
      );
      stopSales = onSnapshot(
        q,
        snap => setSales(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
        e => setError(e.message)
      );
    }

    return () => {
      stopUsers();
      stopSales();
    };
  }, [user, profile]);

  const mySales = useMemo(
    () => sales.filter(s => s.userId === user?.uid),
    [sales, user]
  );

  const totalSales = mySales.reduce(
    (sum, s) => sum + Number(s.amount || 0),
    0
  );

  const target = Number(profile?.target || 0);
  const gap = Math.max(0, target - totalSales);
  const landing = target > 0 ? (totalSales / target) * 100 : 0;
  const rdt = workdaysLeft() > 0 ? gap / workdaysLeft() : gap;

  async function login(e) {
    e.preventDefault();
    setError("");
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (e) {
      setError(e.message);
    }
  }

  async function logout() {
    await signOut(auth);
    setProfile(null);
    setUser(null);
  }

  async function addSR(e) {
    e.preventDefault();
    setError("");

    let secondaryApp;

    try {
      if (!srName.trim() || !srEmail.trim() || !srPassword || !srTarget) {
        setError("Please complete all SR fields.");
        return;
      }

      secondaryApp = initializeApp(
        auth.app.options,
        "secondary-" + Date.now()
      );

      const secondaryAuth = getAuth(secondaryApp);
      const credential = await createUserWithEmailAndPassword(
        secondaryAuth,
        srEmail.trim(),
        srPassword
      );

      await setDoc(doc(db, "users", credential.user.uid), {
        name: srName.trim(),
        email: srEmail.trim(),
        role: "sr",
        active: true,
        target: Number(srTarget),
        createdAt: serverTimestamp()
      });

      await signOut(secondaryAuth);
      setSrName("");
      setSrEmail("");
      setSrPassword("");
      setSrTarget("");
      alert("SR added successfully.");
    } catch (e) {
      setError(e.message);
    } finally {
      if (secondaryApp) {
        try {
          await deleteApp(secondaryApp);
        } catch {}
      }
    }
  }

  async function saveSale(e) {
    e.preventDefault();
    setError("");

    const amount = Number(saleAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid sales amount.");
      return;
    }

    try {
      const id = `${saleDate}_${user.uid}`;
      await setDoc(
        doc(db, "sales", id),
        {
          userId: user.uid,
          srName: profile.name || profile.email,
          date: saleDate,
          amount,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );

      setSaleAmount("");
      alert("Daily sales saved.");
    } catch (e) {
      setError(e.message);
    }
  }

  async function updateTarget(sr) {
    const value = Number(targetEdits[sr.id]);
    if (!Number.isFinite(value) || value < 0) {
      setError("Enter a valid target.");
      return;
    }

    try {
      await updateDoc(doc(db, "users", sr.id), { target: value });
      setTargetEdits(old => ({ ...old, [sr.id]: "" }));
    } catch (e) {
      setError(e.message);
    }
  }

  async function toggleSR(sr) {
    try {
      await updateDoc(doc(db, "users", sr.id), { active: !sr.active });
    } catch (e) {
      setError(e.message);
    }
  }

  if (loading) {
    return <main style={styles.page}>Loading BSCL Tools...</main>;
  }

  if (!user || !profile) {
    return (
      <main style={styles.page}>
        <div style={styles.wrap}>
          <h1 style={{ color: "#123b75" }}>BSCL Tools</h1>
          <Card title="Login">
            <form onSubmit={login}>
              <Field label="Email" value={email} onChange={setEmail} type="email" />
              <Field label="Password" value={password} onChange={setPassword} type="password" />
              <Button>Login</Button>
            </form>
          </Card>
          {error && <p style={styles.error}>{error}</p>}
        </div>
      </main>
    );
  }

  if (profile.role === "admin") {
    const activeSRs = users.filter(u => u.role === "sr" && u.active !== false);
    const zoneSales = sales.reduce((sum, s) => sum + Number(s.amount || 0), 0);
    const zoneTarget = activeSRs.reduce((sum, u) => sum + Number(u.target || 0), 0);

    return (
      <main style={styles.page}>
        <div style={styles.wrap}>
          <header style={styles.header}>
            <div>
              <h2 style={{ margin: 0 }}>BSCL Tools</h2>
              <small>Admin Dashboard</small>
            </div>
            <Button color="#475467" onClick={logout}>Logout</Button>
          </header>

          <div style={styles.stats}>
            <Stat label="Total SR" value={activeSRs.length} />
            <Stat label="Zone Target" value={money(zoneTarget)} />
            <Stat label="Zone Sales" value={money(zoneSales)} />
            <Stat label="Landing %" value={zoneTarget ? `${(zoneSales / zoneTarget * 100).toFixed(1)}%` : "0%"} />
          </div>

          <Card title="Add New SR">
            <form onSubmit={addSR}>
              <Field label="SR Name" value={srName} onChange={setSrName} />
              <Field label="SR Email" value={srEmail} onChange={setSrEmail} type="email" />
              <Field label="Temporary Password" value={srPassword} onChange={setSrPassword} type="password" />
              <Field label="Monthly Target" value={srTarget} onChange={setSrTarget} type="number" />
              <Button>Add SR</Button>
            </form>
          </Card>

          <Card title="SR Management">
            {users.filter(u => u.role === "sr").map(sr => {
              const srTotal = sales
                .filter(s => s.userId === sr.id)
                .reduce((sum, s) => sum + Number(s.amount || 0), 0);
              const srTargetValue = Number(sr.target || 0);
              const srLanding = srTargetValue ? srTotal / srTargetValue * 100 : 0;
              const srGap = Math.max(0, srTargetValue - srTotal);

              return (
                <div key={sr.id} style={styles.srBox}>
                  <strong>{sr.name || sr.email}</strong>
                  <div style={styles.muted}>{sr.email}</div>
                  <p>
                    Target: {money(srTargetValue)} | Sales: {money(srTotal)}
                  </p>
                  <p>
                    Landing: {srLanding.toFixed(1)}% | Gap: {money(srGap)}
                  </p>
                  <Field
                    label="Change Target"
                    type="number"
                    value={targetEdits[sr.id] ?? ""}
                    onChange={v => setTargetEdits(old => ({ ...old, [sr.id]: v }))}
                  />
                  <div style={styles.actions}>
                    <Button onClick={() => updateTarget(sr)}>Save Target</Button>
                    <Button
                      color={sr.active === false ? "#067647" : "#b42318"}
                      onClick={() => toggleSR(sr)}
                    >
                      {sr.active === false ? "Activate" : "Deactivate"}
                    </Button>
                  </div>
                </div>
              );
            })}
            {users.filter(u => u.role === "sr").length === 0 && <p>No SR added yet.</p>}
          </Card>

          
          <Button onClick={() => exportSalesReport(sales, users)}>
            <Button onClick={() => exportWeeklyReport(sales, users)}>
  Export Weekly Report
</Button>
  Export Sales Excel
</Button>

<Button onClick={() => exportRanking(users, sales)}>
  Export SR Ranking
</Button>

<Button onClick={() => window.print()}>
  Print / Save PDF
</Button>


          <Card title="Zone Sales History">
            {sales.slice().sort((a, b) => (b.date || "").localeCompare(a.date || "")).map(s => (
              <div key={s.id} style={styles.history}>
                <strong>{s.srName || "SR"}</strong>
                <span>{s.date}</span>
                <strong>{money(s.amount)}</strong>
              </div>
            ))}
            {sales.length === 0 && <p>No sales records yet.</p>}
          </Card>

          {error && <p style={styles.error}>{error}</p>}
        </div>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <div style={styles.wrap}>
        <header style={styles.header}>
          <div>
            <h2 style={{ margin: 0 }}>BSCL Tools</h2>
            <small>SR Dashboard — {profile.name || profile.email}</small>
          </div>
          <Button color="#475467" onClick={logout}>Logout</Button>
        </header>

        <div style={styles.stats}>
          <Stat label="Monthly Target" value={money(target)} />
          <Stat label="Total Sales" value={money(totalSales)} />
          <Stat label="Landing %" value={`${landing.toFixed(1)}%`} />
          <Stat label="Target Gap" value={money(gap)} />
          <Stat label="RDT" value={money(rdt)} />
        </div>

        <Card title="Daily Sales Entry">
          <form onSubmit={saveSale}>
            <Field label="Sales Date" type="date" value={saleDate} onChange={setSaleDate} />
            <Field label="Daily Sales Amount" type="number" value={saleAmount} onChange={setSaleAmount} />
            <Button>Save Daily Sales</Button>
          </form>
        </Card>

        <Card title="Target Achievement">
          {[70, 80, 90, 100].map(percent => {
            const milestone = target * percent / 100;
            const remaining = Math.max(0, milestone - totalSales);
            return (
              <div key={percent} style={styles.history}>
                <strong>{percent}%</strong>
                <span>Required: {money(milestone)}</span>
                <strong>Remaining: {money(remaining)}</strong>
              </div>
            );
          })}
        </Card>

        <Card title="My Daily Sales History">
          {mySales.slice().sort((a, b) => (b.date || "").localeCompare(a.date || "")).map(s => (
            <div key={s.id} style={styles.history}>
              <span>{s.date}</span>
              <strong>{money(s.amount)}</strong>
            </div>
          ))}
          {mySales.length === 0 && <p>No sales entered yet.</p>}
        </Card>

        {error && <p style={styles.error}>{error}</p>}
      </div>
    </main>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#f3f6fb",
    padding: 14,
    fontFamily: "Arial, sans-serif",
    color: "#172b4d"
  },
  wrap: {
    maxWidth: 850,
    margin: "0 auto"
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 18,
    padding: 14,
    background: "#fff",
    borderRadius: 12
  },
  stats: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
    gap: 10,
    marginBottom: 14
  },
  srBox: {
    border: "1px solid #e4e7ec",
    borderRadius: 9,
    padding: 12,
    marginBottom: 12
  },
  muted: {
    color: "#667085",
    fontSize: 13,
    marginTop: 4
  },
  actions: {
    display: "flex",
    gap: 8,
    flexWrap: "wrap"
  },
  history: {
    display: "flex",
    justifyContent: "space-between",
    gap: 8,
    padding: "10px 0",
    borderBottom: "1px solid #eaecf0",
    fontSize: 13,
    flexWrap: "wrap"
  },
  error: {
    color: "#b42318",
    background: "#fee4e2",
    padding: 12,
    borderRadius: 8
  }
};
function downloadCSV(filename, rows) {
  const csv = rows
    .map(row =>
      row.map(value =>
        `"${String(value ?? "").replace(/"/g, '""')}"`
      ).join(",")
    )
    .join("\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function exportSalesReport(sales, users) {
  const rows = [
    ["SR Name", "Date", "Daily Sales"]
  ];

  sales.forEach(sale => {
    const sr = users.find(u => u.id === sale.userId);
    rows.push([
      sr?.name || sale.srName || "SR",
      sale.date,
      Number(sale.amount || 0)
    ]);
  });

  downloadCSV("BSCL_Sales_Report.csv", rows);
}

function exportRanking(users, sales) {
  const ranking = users
    .filter(u => u.role === "sr" && u.active !== false)
    .map(u => {
      const total = sales
        .filter(s => s.userId === u.id)
        .reduce((sum, s) => sum + Number(s.amount || 0), 0);

      const target = Number(u.target || 0);

      return {
        name: u.name || u.email,
        target,
        total,
        achievement: target ? total / target * 100 : 0
      };
    })
    .sort((a, b) => b.achievement - a.achievement);

  const rows = [
    ["Rank", "SR Name", "Target", "Total Sales", "Achievement %"]
  ];

  ranking.forEach((sr, index) => {
    rows.push([
      index + 1,
      sr.name,
      sr.target,
      sr.total,
      sr.achievement.toFixed(2)
    ]);
  });

  downloadCSV("BSCL_SR_Ranking.csv", rows);
}

function exportWeeklyReport(sales, users) {
  const now = new Date();
  const day = now.getDay();

  // Saturday is the start of the working week
  const diff = (day + 1) % 7;
  const start = new Date(now);
  start.setDate(now.getDate() - diff);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(start.getDate() + 5);
  end.setHours(23, 59, 59, 999);

  const startDate = [
    start.getFullYear(),
    String(start.getMonth() + 1).padStart(2, "0"),
    String(start.getDate()).padStart(2, "0")
  ].join("-");

  const endDate = [
    end.getFullYear(),
    String(end.getMonth() + 1).padStart(2, "0"),
    String(end.getDate()).padStart(2, "0")
  ].join("-");

  const weeklySales = sales.filter(
    s => s.date >= startDate && s.date <= endDate
  );

  const rows = [
    ["SR Name", "Weekly Sales", "Weekly Entries"]
  ];

  users
    .filter(u => u.role === "sr")
    .forEach(sr => {
      const records = weeklySales.filter(
        s => s.userId === sr.id
      );

      const total = records.reduce(
        (sum, s) => sum + Number(s.amount || 0),
        0
      );

      rows.push([
        sr.name || sr.email,
        total,
        records.length
      ]);
    });

  downloadCSV("BSCL_Weekly_Report.csv", rows);
}
