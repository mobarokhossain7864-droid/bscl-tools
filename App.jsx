import React, { useEffect, useMemo, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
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
} from "firebase/firestore";

import { initializeApp, deleteApp } from "firebase/app";
import { auth, db } from "./firebase.js";

const ADMIN_EMAIL = "mobarokhossain7864@gmail.com";

const money = (value) =>
  Number(value || 0).toLocaleString("en-BD", {
    maximumFractionDigits: 2,
  });

const today = () => {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const monthEnd = (date) => {
  const d = new Date(date + "T12:00:00");
  return new Date(d.getFullYear(), d.getMonth() + 1, 0)
    .toISOString()
    .slice(0, 10);
};

const remainingWorkdays = (date) => {
  const end = monthEnd(date);
  let count = 0;
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + 1);

  while (d.toISOString().slice(0, 10) <= end) {
    if (d.getDay() !== 5) count++;
    d.setDate(d.getDate() + 1);
  }
  return count;
};

const getWeekStart = () => {
  const d = new Date(today() + "T12:00:00");
  const day = d.getDay();
  d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  return d.toISOString().slice(0, 10);
};

const getWeekEnd = () => {
  const d = new Date(getWeekStart() + "T12:00:00");
  d.setDate(d.getDate() + 6);
  return d.toISOString().slice(0, 10);
};

const emailFromSR = (id) =>
  `sr_${String(id).toLowerCase().replace(/[^a-z0-9]/g, "")}@bscltools.com`;

function Button({ children, onClick, type = "button", danger = false }) {
  return (
    <button
      type={type}
      onClick={onClick}
      style={{
        padding: "10px 15px",
        border: 0,
        borderRadius: 8,
        background: danger ? "#c0392b" : "#1769aa",
        color: "white",
        fontWeight: 600,
        cursor: "pointer",
        margin: "3px",
      }}
    >
      {children}
    </button>
  );
}

function Field({ label, value, onChange, type = "text", required = false }) {
  return (
    <label style={{ display: "block", marginBottom: 12 }}>
      <span style={{ display: "block", marginBottom: 5, fontWeight: 600 }}>
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        style={{
          width: "100%",
          boxSizing: "border-box",
          padding: 11,
          border: "1px solid #ccd5df",
          borderRadius: 7,
          fontSize: 15,
        }}
      />
    </label>
  );
}

function Card({ title, children }) {
  return (
    <section
      style={{
        background: "white",
        border: "1px solid #e2e8f0",
        borderRadius: 10,
        padding: 15,
        marginBottom: 15,
        boxShadow: "0 2px 7px #00000008",
      }}
    >
      {title && <h3 style={{ marginTop: 0 }}>{title}</h3>}
      {children}
    </section>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [users, setUsers] = useState([]);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loginEmail, setLoginEmail] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState("");

  const [srName, setSrName] = useState("");
  const [srId, setSrId] = useState("");
  const [srPassword, setSrPassword] = useState("");
  const [srTarget, setSrTarget] = useState("");

  const [saleAmount, setSaleAmount] = useState("");
  const [saleDate, setSaleDate] = useState(today());

  const [editTargets, setEditTargets] = useState({});
  const [reportStart, setReportStart] = useState(getWeekStart());
  const [reportEnd, setReportEnd] = useState(getWeekEnd());

  // Authentication and first Admin profile creation
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setProfile(null);

      if (!firebaseUser) {
        setLoading(false);
        return;
      }

      try {
        const ref = doc(db, "users", firebaseUser.uid);
        let snap = await getDoc(ref);

        if (!snap.exists()) {
          if (
            firebaseUser.email?.toLowerCase() ===
            ADMIN_EMAIL.toLowerCase()
          ) {
            await setDoc(ref, {
              name: "Admin",
              email: ADMIN_EMAIL,
              role: "admin",
              active: true,
              target: 0,
              createdAt: new Date().toISOString(),
            });

            snap = await getDoc(ref);
          } else {
            await signOut(auth);
            setError("User profile not found. Contact administrator.");
            setLoading(false);
            return;
          }
        }

        const data = snap.data();

        if (data.active !== true) {
          await signOut(auth);
          setError("Your account is inactive. Contact administrator.");
          setLoading(false);
          return;
        }

        setProfile({ id: firebaseUser.uid, ...data });
        setError("");
      } catch (e) {
        setError(e.code ? `${e.code}: ${e.message}` : e.message);
      }

      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Realtime users and sales
  useEffect(() => {
    if (!user || !profile) return;

    let stopUsers = () => {};
    let stopSales = () => {};

    if (profile.role === "admin") {
      stopUsers = onSnapshot(
        collection(db, "users"),
        (snapshot) => {
          setUsers(
            snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
          );
        },
        (e) => setError(e.message)
      );

      stopSales = onSnapshot(
        collection(db, "sales"),
        (snapshot) => {
          setSales(
            snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
          );
        },
        (e) => setError(e.message)
      );
    } else {
      stopSales = onSnapshot(
        query(
          collection(db, "sales"),
          where("userId", "==", user.uid)
        ),
        (snapshot) => {
          setSales(
            snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
          );
        },
        (e) => setError(e.message)
      );
      setUsers([{ id: user.uid, ...profile }]);
    }

    return () => {
      stopUsers();
      stopSales();
    };
  }, [user, profile]);

  const activeSRs = useMemo(
    () => users.filter((u) => u.role === "sr" && u.active === true),
    [users]
  );

  const mySales = useMemo(
    () =>
      sales.filter((s) =>
        profile?.role === "admin" ? true : s.userId === user?.uid
      ),
    [sales, profile, user]
  );

  const getSalesFor = (uid) =>
    mySales.filter((s) => s.userId === uid);

  const totalSalesFor = (uid) =>
    getSalesFor(uid).reduce(
      (sum, s) => sum + Number(s.amount || 0),
      0
    );

  const workdaysLeft = remainingWorkdays(today());

  const calculate = (sr) => {
    const total = totalSalesFor(sr.id);
    const target = Number(sr.target || 0);
    const gap = Math.max(0, target - total);
    const landing = target > 0 ? (total / target) * 100 : 0;
    const rdt = workdaysLeft > 0 ? gap / workdaysLeft : gap;

    return { total, target, gap, landing, rdt };
  };

  const login = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");

    try {
      const email = loginEmail.trim().toLowerCase();
      await signInWithEmailAndPassword(auth, email, password);
      setPassword("");
    } catch (e) {
      setError(`${e.code || "Login error"}: ${e.message}`);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
    setUsers([]);
    setSales([]);
  };

  // Create SR with a secondary Firebase Auth instance
  const addSR = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");

    if (!srName.trim() || !srId.trim() || !srPassword || !srTarget) {
      setError("Please complete all SR fields.");
      return;
    }

    if (Number(srTarget) < 0 || Number(srTarget) <= 0) {
      setError("Target must be greater than zero.");
      return;
    }

    const email = emailFromSR(srId);

    let secondaryApp;

    try {
      secondaryApp = initializeApp(
        auth.app.options,
        `bscl-sr-${Date.now()}`
      );

      const secondaryAuth = (await import("firebase/auth")).getAuth(
        secondaryApp
      );

      const credential = await createUserWithEmailAndPassword(
        secondaryAuth,
        email,
        srPassword
      );

      await setDoc(doc(db, "users", credential.user.uid), {
        name: srName.trim(),
        srId: srId.trim(),
        email,
        role: "sr",
        active: true,
        target: Number(srTarget),
        createdAt: new Date().toISOString(),
      });

      setSrName("");
      setSrId("");
      setSrPassword("");
      setSrTarget("");
      setNotice("SR account created successfully.");
    } catch (e) {
      setError(`${e.code || "Error"}: ${e.message}`);
    } finally {
      if (secondaryApp) {
        try {
          await deleteApp(secondaryApp);
        } catch {}
      }
    }
  };

  const saveTarget = async (sr) => {
    const value = Number(editTargets[sr.id]);

    if (!Number.isFinite(value) || value <= 0) {
      setError("Enter a valid target greater than zero.");
      return;
    }

    try {
      await updateDoc(doc(db, "users", sr.id), {
        target: value,
      });
      setNotice(`Target updated for ${sr.name}.`);
      setEditTargets((old) => ({ ...old, [sr.id]: "" }));
    } catch (e) {
      setError(e.message);
    }
  };

  const toggleSR = async (sr) => {
    try {
      await updateDoc(doc(db, "users", sr.id), {
        active: !sr.active,
      });
      setNotice(
        `${sr.name} is now ${sr.active ? "inactive" : "active"}.`
      );
    } catch (e) {
      setError(e.message);
    }
  };

  const submitSale = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");

    const amount = Number(saleAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid sales amount.");
      return;
    }

    try {
      const sr = profile;
      const id = `${saleDate}_${user.uid}`;

      await setDoc(
        doc(db, "sales", id),
        {
          userId: user.uid,
          srName: sr.name,
          date: saleDate,
          amount,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      setSaleAmount("");
      setNotice("Daily sales saved successfully.");
    } catch (e) {
      setError(e.message);
    }
  };

  const filteredSales = mySales.filter(
    (s) => s.date >= reportStart && s.date <= reportEnd
  );

  const reportTotal = (uid) =>
    filteredSales
      .filter((s) => s.userId === uid)
      .reduce((sum, s) => sum + Number(s.amount || 0), 0);

  const summaryCard = (label, value) => (
    <div
      style={{
        background: "#edf4fa",
        padding: 13,
        borderRadius: 9,
        minWidth: 125,
        flex: 1,
      }}
    >
      <div style={{ fontSize: 12, color: "#536577" }}>{label}</div>
      <strong style={{ fontSize: 20 }}>{value}</strong>
    </div>
  );

  if (loading) {
    return (
      <main style={styles.page}>
        <Card title="BSCL Tools">Loading application...</Card>
      </main>
    );
  }

  if (!user || !profile) {
    return (
      <main style={styles.page}>
        <div style={styles.login}>
          <h1>BSCL Tools</h1>
          <p>Sales Management System</p>

          {error && <p style={styles.error}>{error}</p>}

          <form onSubmit={login}>
            <Field
              label="Email"
              value={loginEmail}
              onChange={setLoginEmail}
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
        </div>
      </main>
    );
  }

  const ownStats = calculate(profile);

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={{ margin: 0 }}>BSCL Tools</h1>
          <small>Sales Management System</small>
        </div>
        <Button danger onClick={logout}>Logout</Button>
      </header>

      <Card>
        <strong>{profile.name}</strong>
        <div>{profile.role.toUpperCase()}</div>
        <small>{profile.email}</small>
      </Card>

      {error && <p style={styles.error}>{error}</p>}
      {notice && <p style={styles.notice}>{notice}</p>}

      {profile.role === "admin" ? (
        <>
          <Card title="Zone Overview">
            <div style={styles.stats}>
              {summaryCard("Active SRs", activeSRs.length)}
              {summaryCard(
                "Zone Target",
                money(
                  activeSRs.reduce(
                    (sum, sr) => sum + Number(sr.target || 0),
                    0
                  )
                )
              )}
              {summaryCard(
                "Total Sales",
                money(
                  activeSRs.reduce(
                    (sum, sr) => sum + totalSalesFor(sr.id),
                    0
                  )
                )
              )}
            </div>
          </Card>

          <Card title="Add New SR">
            <form onSubmit={addSR}>
              <Field label="SR Name" value={srName} onChange={setSrName} required />
              <Field label="SR ID" value={srId} onChange={setSrId} required />
              <Field
                label="Login Password"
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
                required
              />
              <Button type="submit">Create SR Account</Button>
            </form>
            <small>
              SR login email is generated automatically from the SR ID.
            </small>
          </Card>

          <Card title="SR Management">
            {users.filter((u) => u.role === "sr").length === 0 && (
              <p>No SR accounts yet.</p>
            )}

            {users
              .filter((u) => u.role === "sr")
              .map((sr) => {
                const stats = calculate(sr);

                return (
                  <div key={sr.id} style={styles.srBox}>
                    <h3>{sr.name}</h3>
                    <p>
                      ID: {sr.srId || "-"} | Status:{" "}
                      {sr.active ? "Active" : "Inactive"}
                    </p>
                    <div style={styles.stats}>
                      {summaryCard("Target", money(stats.target))}
                      {summaryCard("Sales", money(stats.total))}
                      {summaryCard(
                        "Landing",
                        `${stats.landing.toFixed(1)}%`
                      )}
                    </div>
                    <p>Gap: {money(stats.gap)}</p>
                    <p>RDT: {money(stats.rdt)} / working day</p>

                    <Field
                      label="Update Target"
                      value={editTargets[sr.id] ?? ""}
                      onChange={(v) =>
                        setEditTargets((old) => ({
                          ...old,
                          [sr.id]: v,
                        }))
                      }
                      type="number"
                    />

                    <Button onClick={() => saveTarget(sr)}>
                      Save Target
                    </Button>
                    <Button
                      danger
                      onClick={() => toggleSR(sr)}
                    >
                      {sr.active ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                );
              })}
          </Card>

          <Card title="Achievement Milestones">
            {activeSRs.map((sr) => {
              const stats = calculate(sr);

              return (
                <div key={sr.id} style={styles.srBox}>
                  <strong>{sr.name}</strong>
                  { [70, 80, 90, 100].map((percent) => {
                    const required = Math.max(
                      0,
                      (stats.target * percent) / 100 - stats.total
                    );
                    const daily =
                      workdaysLeft > 0
                        ? required / workdaysLeft
                        : required;

                    return (
                      <p key={percent}>
                        {percent}%: Remaining {money(required)} | RDT{" "}
                        {money(daily)}
                      </p>
                    );
                  })}
                </div>
              );
            })}
          </Card>

          <Card title="Date Range Report">
            <Field
              label="Start Date"
              value={reportStart}
              onChange={setReportStart}
              type="date"
            />
            <Field
              label="End Date"
              value={reportEnd}
              onChange={setReportEnd}
              type="date"
            />

            <h3>Total Zone Sales:{" "}
              {money(
                activeSRs.reduce(
                  (sum, sr) => sum + reportTotal(sr.id),
                  0
                )
              )}
            </h3>

            {activeSRs.map((sr) => (
              <p key={sr.id}>
                {sr.name}: <strong>{money(reportTotal(sr.id))}</strong>
              </p>
            ))}
          </Card>

          <Card title="Daily Sales Records">
            {filteredSales
              .slice()
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((sale) => (
                <p key={sale.id}>
                  {sale.date} — {sale.srName}: {money(sale.amount)}
                </p>
              ))}
            {filteredSales.length === 0 && <p>No sales records found.</p>}
          </Card>
        </>
      ) : (
        <>
          <Card title="My Performance">
            <div style={styles.stats}>
              {summaryCard("Target", money(ownStats.target))}
              {summaryCard("Total Sales", money(ownStats.total))}
              {summaryCard(
                "Landing",
                `${ownStats.landing.toFixed(2)}%`
              )}
            </div>
            <p>Target Gap: {money(ownStats.gap)}</p>
            <p>Remaining Working Days: {workdaysLeft}</p>
            <p>Required Daily Target (RDT): {money(ownStats.rdt)}</p>
          </Card>

          <Card title="Daily Sales Entry">
            <form onSubmit={submitSale}>
              <Field
                label="Sales Date"
                value={saleDate}
                onChange={setSaleDate}
                type="date"
                required
              />
              <Field
                label="Daily Sales Amount"
                value={saleAmount}
                onChange={setSaleAmount}
                type="number"
                required
              />
              <Button type="submit">Save Daily Sales</Button>
            </form>
          </Card>

          <Card title="Achievement Milestones">
            {[70, 80, 90, 100].map((percent) => {
              const required = Math.max(
                0,
                (ownStats.target * percent) / 100 - ownStats.total
              );

              return (
                <p key={percent}>
                  {percent}%: Remaining {money(required)} | Daily RDT{" "}
                  {money(
                    workdaysLeft > 0
                      ? required / workdaysLeft
                      : required
                  )}
                </p>
              );
            })}
          </Card>

          <Card title="My Sales History">
            {mySales
              .slice()
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((sale) => (
                <p key={sale.id}>
                  {sale.date}: {money(sale.amount)}
                </p>
              ))}
            {mySales.length === 0 && <p>No sales records yet.</p>}
          </Card>
        </>
      )}

      <footer style={{ textAlign: "center", padding: 20, color: "#667" }}>
        BSCL Tools · Sales Management
      </footer>
    </main>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#f3f6fa",
    color: "#1b2b3a",
    padding: 14,
    fontFamily: "Arial, sans-serif",
    boxSizing: "border-box",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    background: "#102a43",
    color: "white",
    padding: 16,
    borderRadius: 10,
    marginBottom: 15,
  },
  login: {
    maxWidth: 420,
    margin: "50px auto",
    background: "white",
    padding: 22,
    borderRadius: 12,
    boxShadow: "0 3px 15px #00000012",
  },
  error: {
    color: "#b42318",
    background: "#feeceb",
    padding: 10,
    borderRadius: 7,
    overflowWrap: "anywhere",
  },
  notice: {
    color: "#176b3a",
    background: "#e8f7ee",
    padding: 10,
    borderRadius: 7,
  },
  stats: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
  srBox: {
    border: "1px solid #dce4ed",
    padding: 12,
    borderRadius: 9,
    marginBottom: 12,
  },
};

export default App;
