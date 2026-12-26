
import React, { useEffect, useState } from "react";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut
} from "firebase/auth";

import {
  getFirestore,
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where
} from "firebase/firestore";

import { initializeApp, deleteApp } from "firebase/app";
import app, { auth, db } from "./src/firebase.js";

const today = () => new Date().toISOString().slice(0, 10);

const srEmail = id =>
  "sr_" + id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_") +
  "@bscltools.com";

function workdays(from, to) {
  let count = 0;
  const d = new Date(from + "T12:00:00");
  const end = new Date(to + "T12:00:00");

  while (d <= end) {
    if (d.getDay() !== 5) count++;
    d.setDate(d.getDate() + 1);
  }
  return count;
}

export default function App() {
  const [login, setLogin] = useState(null);
  const [profile, setProfile] = useState(null);
  const [users, setUsers] = useState([]);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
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

  useEffect(() => {
    return onAuthStateChanged(auth, async user => {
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

        setProfile({ id: user.uid, ...snap.data() });
      } catch (e) {
        setError(e.message);
      }

      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!profile) return;

    const unsubUsers = onSnapshot(
      collection(db, "users"),
      snap => setUsers(
        snap.docs.map(d => ({ id: d.id, ...d.data() }))
      ),
      e => setError(e.message)
    );

    const unsubSales = onSnapshot(
      collection(db, "sales"),
      snap => setSales(
        snap.docs.map(d => ({ id: d.id, ...d.data() }))
      ),
      e => setError(e.message)
    );

    return () => {
      unsubUsers();
      unsubSales();
    };
  }, [profile]);

  const isAdmin = profile?.role === "admin";

  const activeUsers = users.filter(u => u.active === true);

  const visibleUsers = isAdmin
    ? activeUsers
    : activeUsers.filter(u => u.id === login?.uid);

  const getTotal = id =>
    sales
      .filter(s => s.userId === id)
      .reduce((sum, s) => sum + Number(s.amount || 0), 0);

  const getStats = user => {
    const total = getTotal(user.id);
    const achievement = user.target
      ? total / user.target * 100 : 0;
    const remaining = Math.max(0, user.target - total);

    const endDate = user.endDate || today();
    const days = workdays(today(), endDate);
    const rdt = days ? remaining / days : remaining;

    return { total, achievement, remaining, days, rdt };
  };

  const totalZone = activeUsers.reduce(
    (sum, u) => sum + getTotal(u.id), 0
  );

  const targetZone = activeUsers.reduce(
    (sum, u) => sum + Number(u.target || 0), 0
  );

  const loginUser = async () => {
    try {
      setError("");

      const email = uid.trim().toLowerCase() === "admin"
        ? uid.trim()
        : srEmail(uid);

      await signInWithEmailAndPassword(auth, email, password);
    } catch (e) {
      setError("Login failed: " + e.message);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setTab("Dashboard");
    setPassword("");
  };

  const saveSR = async () => {
    try {
      if (!name.trim() || !newUid.trim() ||
          newPass.length < 6 || Number(target) <= 0) {
        alert("Enter valid details. Password must be at least 6 characters.");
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

        await setDoc(doc(db, "users", credential.user.uid), {
          name: name.trim(),
          userId: newUid.trim(),
          role: "sr",
          target: Number(target),
          active: true,
          endDate: new Date(
            new Date().getFullYear(),
            new Date().getMonth() + 1,
            0
          ).toISOString().slice(0, 10),
          createdAt: new Date().toISOString()
        });

        await signOut(secondaryAuth);
        alert("SR created successfully.");
        setName("");
        setNewUid("");
        setNewPass("");
        setTarget("");
      } finally {
        await deleteApp(secondaryApp);
      }
    } catch (e) {
      setError(e.message);
    }
  };

  const saveSales = async () => {
    try {
      const value = Number(amount);

      if (!Number.isFinite(value) || value < 0 || !salesDate) {
        alert("Enter valid sales.");
        return;
      }

      const existing = sales.find(
        s => s.userId === login.uid && s.date === salesDate
      );

      const id = existing
        ? existing.id
        : login.uid + "_" + salesDate;

      await setDoc(doc(db, "sales", id), {
        userId: login.uid,
        date: salesDate,
        amount: value,
        updatedAt: new Date().toISOString()
      });

      setAmount("");
      alert("Sales saved successfully.");
    } catch (e) {
      setError(e.message);
    }
  };

  const updateTarget = async (id, value) => {
    try {
      if (!Number.isFinite(Number(value)) || Number(value) <= 0) return;

      await updateDoc(doc(db, "users", id), {
        target: Number(value)
      });
    } catch (e) {
      setError(e.message);
    }
  };

  const toggleSR = async user => {
    try {
      await updateDoc(doc(db, "users", user.id), {
        active: !user.active
      });
    } catch (e) {
      setError(e.message);
    }
  };

  const weeklyTotal = id => {
    const start = new Date();
    start.setDate(start.getDate() - 6);
    const from = start.toISOString().slice(0, 10);

    return sales
      .filter(s => s.userId === id && s.date >= from && s.date <= today())
      .reduce((sum, s) => sum + Number(s.amount), 0);
  };

  const Card = ({ title, value }) => (
    <div style={styles.card}>
      <small>{title}</small>
      <h2>{value}</h2>
    </div>
  );

  if (loading) {
    return <div style={styles.login}>Loading BSCL Tools...</div>;
  }

  if (!login || !profile) {
    return (
      <div style={styles.login}>
        <div style={styles.loginBox}>
          <h1>BSCL TOOLS</h1>
          <p>Sales Management System</p>

          <input placeholder="User ID / Admin Email"
            value={uid}
            onChange={e => setUid(e.target.value)} />

          <input placeholder="Password" type="password"
            value={password}
            onChange={e => setPassword(e.target.value)} />

          <button onClick={loginUser}>LOGIN</button>

          {error && <p style={styles.error}>{error}</p>}
          <small>Authorized users only</small>
        </div>
      </div>
    );
  }

  const reportUsers = visibleUsers.filter(
    u => selected === "All" || u.id === selected
  );

  return (
    <div style={styles.app}>
      <header style={styles.header}>
        <div>
          <h2>BSCL TOOLS</h2>
          <small>{profile.name} | {profile.role}</small>
        </div>
        <button onClick={logout}>Logout</button>
      </header>

      <nav style={styles.nav}>
        {[
          "Dashboard",
          ...(isAdmin ? ["Manage SR", "Reports"] :
            ["Daily Sales", "My Report"])
        ].map(t => (
          <button key={t}
            style={tab === t ? styles.activeTab : {}}
            onClick={() => setTab(t)}>{t}</button>
        ))}
      </nav>

      {error && <p style={styles.error}>{error}</p>}

      {tab === "Dashboard" && (
        <>
          <h2>Dashboard</h2>

          <div style={styles.grid}>
            <Card title="Active SR" value={activeUsers.length} />
            <Card title="Total Zone Sales"
              value={totalZone.toLocaleString()} />
            <Card title="Zone Target"
              value={targetZone.toLocaleString()} />
            <Card title="Zone Achievement"
              value={(targetZone ? totalZone / targetZone * 100 : 0)
                .toFixed(2) + "%"} />
          </div>

          <h3>Sales Performance</h3>

          {visibleUsers.map(u => {
            const s = getStats(u);

            return (
              <div style={styles.panel} key={u.id}>
                <b>{u.name}</b>
                <p>Target: {u.target}</p>
                <p>Total Sales: {s.total.toLocaleString()}</p>
                <p>Achievement: {s.achievement.toFixed(2)}%</p>
                <p>Landing: {s.remaining.toLocaleString()}</p>
                <p>RDT: {s.rdt.toFixed(2)}</p>

                <div style={styles.progress}>
                  <div style={{
                    ...styles.progressFill,
                    width: Math.min(100, s.achievement) + "%"
                  }} />
                </div>
              </div>
            );
          })}
        </>
      )}

      {tab === "Manage SR" && isAdmin && (
        <>
          <h2>Manage SR</h2>

          <div style={styles.panel}>
            <h3>Create New SR</h3>

            <input placeholder="SR Name" value={name}
              onChange={e => setName(e.target.value)} />

            <input placeholder="Target" type="number" value={target}
              onChange={e => setTarget(e.target.value)} />

            <input placeholder="User ID" value={newUid}
              onChange={e => setNewUid(e.target.value)} />

            <input placeholder="Password (minimum 6 characters)"
              type="password" value={newPass}
              onChange={e => setNewPass(e.target.value)} />

            <button onClick={saveSR}>Create SR</button>
          </div>

          <h3>SR List</h3>

          {users.filter(u => u.role === "sr").map(u => (
            <div style={styles.panel} key={u.id}>
              <b>{u.name}</b>
              <p>User ID: {u.userId}</p>
              <p>Status: {u.active ? "Active" : "Inactive"}</p>

              <label>Target</label>
              <input type="number" defaultValue={u.target}
                onBlur={e => updateTarget(u.id, e.target.value)} />

              <button onClick={() => toggleSR(u)}>
                {u.active ? "Deactivate SR" : "Activate SR"}
              </button>
            </div>
          ))}
        </>
      )}

      {tab === "Daily Sales" && !isAdmin && (
        <div style={styles.panel}>
          <h2>Daily Sales Entry</h2>

          <label>Date</label>
          <input type="date" value={salesDate}
            onChange={e => setSalesDate(e.target.value)} />

          <label>Sales Amount</label>
          <input type="number" placeholder="Enter sales"
            value={amount}
            onChange={e => setAmount(e.target.value)} />

          <p>Existing sales: {
            sales.find(s =>
              s.userId === login.uid && s.date === salesDate
            )?.amount ?? 0
          }</p>

          <button onClick={saveSales}>Save Sales</button>
        </div>
      )}

      {(tab === "Reports" || tab === "My Report") && (
        <>
          <h2>Sales Reports</h2>

          {isAdmin && (
            <select style={styles.input} value={selected}
              onChange={e => setSelected(e.target.value)}>
              <option value="All">All SRs</option>
              {activeUsers.map(u => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          )}

          {reportUsers.map(u => {
            const s = getStats(u);

            return (
              <div style={styles.panel} key={u.id}>
                <h3>{u.name}</h3>
                <p>Target: {u.target}</p>
                <p>Total Sales: {s.total}</p>
                <p>Weekly Sales: {weeklyTotal(u.id)}</p>
                <p>Landing: {s.remaining}</p>
                <p>Achievement: {s.achievement.toFixed(2)}%</p>
                <p>RDT: {s.rdt.toFixed(2)}</p>

                <h4>Achievement Milestones</h4>

                {[70, 80, 90, 100].map(percent => {
                  const needed = Math.max(
                    0, u.target * percent / 100 - s.total
                  );

                  return (
                    <p key={percent}>
                      {percent}%: Remaining {needed.toFixed(2)}
                      {" | "}Required Daily: {
                        s.days ? (needed / s.days).toFixed(2) : "0.00"
                      }
                    </p>
                  );
                })}

                <h4>Daily Sales History</h4>

                {sales
                  .filter(x => x.userId === u.id)
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map(x => (
                    <p key={x.id}>
                      {x.date}: {Number(x.amount).toLocaleString()}
                    </p>
                  ))}
              </div>
            );
          })}
        </>
      )}

      <footer style={styles.footer}>BSCL TOOLS © 2026</footer>
    </div>
  );
}

const styles = {
  app: {
    minHeight: "100vh",
    background: "#f1f5f9",
    color: "#102a43",
    fontFamily: "Arial",
    paddingBottom: 30
  },
  header: {
    background: "#102a43",
    color: "white",
    padding: 18,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center"
  },
  nav: {
    display: "flex",
    gap: 5,
    overflowX: "auto",
    background: "white",
    padding: 8
  },
  activeTab: {
    background: "#1683d8",
    color: "white"
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: 10,
    padding: 10
  },
  card: {
    background: "white",
    padding: 15,
    borderRadius: 10,
    boxShadow: "0 2px 7px #0001"
  },
  panel: {
    background: "white",
    margin: 12,
    padding: 16,
    borderRadius: 10,
    boxShadow: "0 2px 7px #0001"
  },
  progress: {
    height: 9,
    background: "#dbe4ee",
    borderRadius: 10,
    overflow: "hidden"
  },
  progressFill: {
    height: "100%",
    background: "#1683d8"
  },
  login: {
    minHeight: "100vh",
    background: "#102a43",
    display: "grid",
    placeItems: "center",
    padding: 20,
    fontFamily: "Arial"
  },
  loginBox: {
    background: "white",
    width: "100%",
    maxWidth: 360,
    padding: 25,
    borderRadius: 15,
    textAlign: "center"
  },
  input: {
    width: "100%",
    padding: 12,
    margin: "8px 0"
  },
  error: {
    color: "red",
    padding: 10
  },
  footer: {
    textAlign: "center",
    padding: 20,
    color: "#627d98"
  }
};
