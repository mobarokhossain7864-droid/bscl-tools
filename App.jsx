import React, { useEffect, useMemo, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  getAuth
} from "firebase/auth";

import {
  collection, doc, getDoc, setDoc, updateDoc,
  onSnapshot, query, where
} from "firebase/firestore";

import { initializeApp, deleteApp } from "firebase/app";
import { auth, db } from "./firebase.js";

const ADMIN_EMAIL = "mobarokhossain7864@gmail.com";

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
};

const monthKey = (date) => date.slice(0, 7);
const monthDays = (month) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m, 0).getDate();
};

const dateList = (month) =>
  Array.from({ length: monthDays(month) }, (_, i) =>
    `${month}-${String(i + 1).padStart(2, "0")}`
  );

const defaultWorkdays = (month) =>
  dateList(month).filter(d => new Date(d + "T12:00:00").getDay() !== 5);

const money = (v) =>
  Number(v || 0).toLocaleString("en-BD", {
    maximumFractionDigits: 2
  });

const emailFromSR = (id) =>
  `sr_${String(id).toLowerCase().replace(/[^a-z0-9]/g, "")}@bscltools.com`;

const weekStart = () => {
  const d = new Date(today() + "T12:00:00");
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

const weekEnd = () => {
  const d = new Date(weekStart() + "T12:00:00");
  d.setDate(d.getDate() + 6);
  return d.toISOString().slice(0, 10);
};

function Button({ children, onClick, danger = false, type = "button" }) {
  return (
    <button type={type} onClick={onClick} style={{
      padding: "10px 15px", border: 0, borderRadius: 8,
      background: danger ? "#c0392b" : "#1769aa",
      color: "white", fontWeight: 600, cursor: "pointer",
      margin: 3
    }}>{children}</button>
  );
}

function Field({ label, value, onChange, type = "text", required = false }) {
  return (
    <label style={{ display: "block", marginBottom: 12 }}>
      <span style={{ display: "block", marginBottom: 5, fontWeight: 600 }}>
        {label}
      </span>
      <input type={type} value={value}
        onChange={e => onChange(e.target.value)}
        required={required}
        style={{
          width: "100%", boxSizing: "border-box",
          padding: 11, border: "1px solid #ccd5df",
          borderRadius: 7, fontSize: 15
        }} />
    </label>
  );
}

function Card({ title, children }) {
  return (
    <section style={{
      background: "white", border: "1px solid #e2e8f0",
      borderRadius: 10, padding: 15, marginBottom: 15,
      boxShadow: "0 2px 7px #00000008"
    }}>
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
  const [settings, setSettings] = useState(null);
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
  const [reportStart, setReportStart] = useState(weekStart());
  const [reportEnd, setReportEnd] = useState(weekEnd());

  const [totalDaysInput, setTotalDaysInput] = useState("");
  const [exceptionDate, setExceptionDate] = useState(today());
  const [exceptionType, setExceptionType] = useState("work");

  const currentMonth = monthKey(today());

  useEffect(() => {
    return onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setProfile(null);

      if (!firebaseUser) {
        setLoading(false);
        return;
      }

      try {
        const ref = doc(db, "users", firebaseUser.uid);
        let snap = await getDoc(ref);

        if (!snap.exists() &&
          firebaseUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
          await setDoc(ref, {
            name: "Admin",
            email: ADMIN_EMAIL,
            role: "admin",
            active: true,
            target: 0,
            createdAt: new Date().toISOString()
          });
          snap = await getDoc(ref);
        }

        if (!snap.exists()) {
          await signOut(auth);
          setError("User profile not found. Contact administrator.");
          setLoading(false);
          return;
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
        setError(e.message);
      }

      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!user || !profile) return;

    const stops = [];

    if (profile.role === "admin") {
      stops.push(onSnapshot(collection(db, "users"), snap =>
        setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
        e => setError(e.message)
      ));

      stops.push(onSnapshot(collection(db, "sales"), snap =>
        setSales(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
        e => setError(e.message)
      ));
    } else {
      setUsers([{ id: user.uid, ...profile }]);

      stops.push(onSnapshot(
        query(collection(db, "sales"), where("userId", "==", user.uid)),
        snap => setSales(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
        e => setError(e.message)
      ));
    }

    return () => stops.forEach(stop => stop());
  }, [user, profile]);

  // Shared monthly working-day settings
  useEffect(() => {
    if (!user || !profile) return;

    const ref = doc(db, "settings", `workingDays_${currentMonth}`);

    return onSnapshot(ref, snap => {
      const data = snap.exists() ? snap.data() : null;
      setSettings(data);
      setTotalDaysInput(
        String(data?.totalWorkdays ?? defaultWorkdays(currentMonth).length)
      );
    }, e => setError(e.message));
  }, [user, profile, currentMonth]);

  const activeSRs = useMemo(
    () => users.filter(u => u.role === "sr" && u.active === true),
    [users]
  );

  const mySales = useMemo(
    () => sales.filter(s =>
      profile?.role === "admin" || s.userId === user?.uid
    ),
    [sales, profile, user]
  );

  const extraDates = settings?.extraWorkDates || [];
  const offDates = settings?.offDates || [];

  const isWorkday = (date) => {
    if (extraDates.includes(date)) return true;
    if (offDates.includes(date)) return false;
    return new Date(date + "T12:00:00").getDay() !== 5;
  };

  const allWorkDates = dateList(currentMonth).filter(isWorkday);

  const totalWorkdays = Number(
    settings?.totalWorkdays ?? defaultWorkdays(currentMonth).length
  );

  const passedWorkdays = allWorkDates.filter(d => d <= today()).length;
  const remainingWorkdays = Math.max(0, totalWorkdays - passedWorkdays);

  const calculate = (sr) => {
    const ownSales = mySales.filter(s => s.userId === sr.id);
    const total = ownSales.reduce((sum, s) => sum + Number(s.amount || 0), 0);
    const target = Number(sr.target || 0);
    const gap = Math.max(0, target - total);
    const landing = target > 0 ? total / target * 100 : 0;
    const rdt = remainingWorkdays > 0 ? gap / remainingWorkdays : gap;

    return { total, target, gap, landing, rdt };
  };

  const saveWorkingDays = async () => {
    const value = Number(totalDaysInput);

    if (!Number.isInteger(value) || value < 0 || value > monthDays(currentMonth)) {
      setError("Enter a valid monthly working-day total.");
      return;
    }

    try {
      await setDoc(doc(db, "settings", `workingDays_${currentMonth}`), {
        month: currentMonth,
        totalWorkdays: value,
        extraWorkDates: extraDates,
        offDates,
        updatedAt: new Date().toISOString(),
        updatedBy: user.uid
      }, { merge: true });

      setNotice("Monthly working days updated.");
      setError("");
    } catch (e) {
      setError(e.message);
    }
  };

  const saveException = async () => {
    if (!exceptionDate.startsWith(currentMonth)) {
      setError("Select a date in the current month.");
      return;
    }

    const extras = extraDates.filter(d => d !== exceptionDate);
    const offs = offDates.filter(d => d !== exceptionDate);

    if (exceptionType === "work") extras.push(exceptionDate);
    else offs.push(exceptionDate);

    try {
      await setDoc(doc(db, "settings", `workingDays_${currentMonth}`), {
        month: currentMonth,
        totalWorkdays,
        extraWorkDates: extras,
        offDates: offs,
        updatedAt: new Date().toISOString(),
        updatedBy: user.uid
      }, { merge: true });

      setNotice("Working-day calendar updated.");
      setError("");
    } catch (e) {
      setError(e.message);
    }
  };

  const login = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await signInWithEmailAndPassword(
        auth, loginEmail.trim().toLowerCase(), password
      );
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
    setSettings(null);
  };

  const addSR = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");

    if (!srName.trim() || !srId.trim() || !srPassword || !srTarget) {
      setError("Please complete all SR fields.");
      return;
    }

    if (Number(srTarget) <= 0) {
      setError("Target must be greater than zero.");
      return;
    }

    let secondaryApp;

    try {
      secondaryApp = initializeApp(
        auth.app.options,
        `bscl-sr-${Date.now()}`
      );

      const secondaryAuth = getAuth(secondaryApp);
      const email = emailFromSR(srId);

      const credential = await createUserWithEmailAndPassword(
        secondaryAuth, email, srPassword
      );

      await setDoc(doc(db, "users", credential.user.uid), {
        name: srName.trim(),
        srId: srId.trim(),
        email,
        role: "sr",
        active: true,
        target: Number(srTarget),
        createdAt: new Date().toISOString()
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
        try { await deleteApp(secondaryApp); } catch {}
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
      await updateDoc(doc(db, "users", sr.id), { target: value });
      setNotice(`Target updated for ${sr.name}.`);
      setEditTargets(old => ({ ...old, [sr.id]: "" }));
    } catch (e) {
      setError(e.message);
    }
  };

  const toggleSR = async (sr) => {
    try {
      await updateDoc(doc(db, "users", sr.id), { active: !sr.active });
      setNotice(`${sr.name} is now ${sr.active ? "inactive" : "active"}.`);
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
      const id = `${saleDate}_${user.uid}`;

      await setDoc(doc(db, "sales", id), {
        userId: user.uid,
        srName: profile.name,
        date: saleDate,
        amount,
        updatedAt: new Date().toISOString()
      }, { merge: true });

      setSaleAmount("");
      setNotice("Daily sales saved successfully.");
    } catch (e) {
      setError(e.message);
    }
  };

  const filteredSales = mySales.filter(
    s => s.date >= reportStart && s.date <= reportEnd
  );

  const reportTotal = uid =>
    filteredSales.filter(s => s.userId === uid)
      .reduce((sum, s) => sum + Number(s.amount || 0), 0);

  const summaryCard = (label, value) => (
    <div style={{
      background: "#edf4fa", padding: 13, borderRadius: 9,
      minWidth: 125, flex: 1
    }}>
      <div style={{ fontSize: 12, color: "#536577" }}>{label}</div>
      <strong style={{ fontSize: 20 }}>{value}</strong>
    </div>
  );

  const workingDaysPanel = (
    <Card title={`Working Days · ${currentMonth}`}>
      <div style={styles.stats}>
        {summaryCard("Total Working Days", totalWorkdays)}
        {summaryCard("Days Passed", passedWorkdays)}
        {summaryCard("Days Remaining", remainingWorkdays)}
      </div>

      <div style={{ marginTop: 14 }}>
        <div style={{
          height: 10, background: "#e5eaf0",
          borderRadius: 20, overflow: "hidden"
        }}>
          <div style={{
            height: "100%",
            width: `${totalWorkdays ? Math.min(100, passedWorkdays / totalWorkdays * 100) : 0}%`,
            background: "#16a34a"
          }} />
        </div>
        <small>
          Progress: {totalWorkdays
            ? (passedWorkdays / totalWorkdays * 100).toFixed(1)
            : 0}%
        </small>
      </div>

      {profile.role === "admin" && (
        <>
          <hr />
          <h4>Admin Working Days Control</h4>
          <Field
            label="Monthly Total Working Days"
            value={totalDaysInput}
            onChange={setTotalDaysInput}
            type="number"
          />
          <Button onClick={saveWorkingDays}>Save Total Days</Button>

          <hr />
          <h4>Manual Date Adjustment</h4>
          <Field
            label="Select Date"
            value={exceptionDate}
            onChange={setExceptionDate}
            type="date"
          />

          <label style={{ display: "block", marginBottom: 10 }}>
            Date Status
            <select
              value={exceptionType}
              onChange={e => setExceptionType(e.target.value)}
              style={styles.select}
            >
              <option value="work">Working Day</option>
              <option value="off">Holiday</option>
            </select>
          </label>

          <Button onClick={saveException}>Save Date Adjustment</Button>

          <p><small>
            Friday is normally a holiday. Select Working Day to include
            a working Friday. Select Holiday to exclude a normal workday.
          </small></p>

          <p>
            Extra working dates: {extraDates.length
              ? extraDates.join(", ") : "None"}
          </p>
          <p>
            Additional holidays: {offDates.length
              ? offDates.join(", ") : "None"}
          </p>
        </>
      )}
    </Card>
  );

  if (loading) {
    return <main style={styles.page}><Card>Loading application...</Card></main>;
  }

  if (!user || !profile) {
    return (
      <main style={styles.page}>
        <div style={styles.login}>
          <h1>BSCL Tools</h1>
          <p>Sales Management System</p>
          {error && <p style={styles.error}>{error}</p>}
          <form onSubmit={login}>
            <Field label="Email" value={loginEmail}
              onChange={setLoginEmail} type="email" required />
            <Field label="Password" value={password}
              onChange={setPassword} type="password" required />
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

      {workingDaysPanel}

      {profile.role === "admin" ? (
        <>
          <Card title="Zone Overview">
            <div style={styles.stats}>
              {summaryCard("Active SRs", activeSRs.length)}
              {summaryCard("Zone Target", money(
                activeSRs.reduce((s, sr) => s + Number(sr.target || 0), 0)
              ))}
              {summaryCard("Total Sales", money(
                activeSRs.reduce((s, sr) => s + calculate(sr).total, 0)
              ))}
            </div>
          </Card>

          <Card title="Add New SR">
            <form onSubmit={addSR}>
              <Field label="SR Name" value={srName}
                onChange={setSrName} required />
              <Field label="SR ID" value={srId}
                onChange={setSrId} required />
              <Field label="Login Password" value={srPassword}
                onChange={setSrPassword} type="password" required />
              <Field label="Monthly Target" value={srTarget}
                onChange={setSrTarget} type="number" required />
              <Button type="submit">Create SR Account</Button>
            </form>
            <small>SR login email is generated automatically from SR ID.</small>
          </Card>

          <Card title="SR Management">
            {users.filter(u => u.role === "sr").map(sr => {
              const stats = calculate(sr);

              return (
                <div key={sr.id} style={styles.srBox}>
                  <h3>{sr.name}</h3>
                  <p>ID: {sr.srId || "-"} | Status: {sr.active ? "Active" : "Inactive"}</p>
                  <div style={styles.stats}>
                    {summaryCard("Target", money(stats.target))}
                    {summaryCard("Sales", money(stats.total))}
                    {summaryCard("Landing", `${stats.landing.toFixed(1)}%`)}
                  </div>
                  <p>Gap: {money(stats.gap)}</p>
                  <p>RDT: {money(stats.rdt)} / working day</p>

                  <Field label="Update Target"
                    value={editTargets[sr.id] ?? ""}
                    onChange={v => setEditTargets(old => ({ ...old, [sr.id]: v }))}
                    type="number" />

                  <Button onClick={() => saveTarget(sr)}>Save Target</Button>
                  <Button danger onClick={() => toggleSR(sr)}>
                    {sr.active ? "Deactivate" : "Activate"}
                  </Button>
                </div>
              );
            })}
          </Card>

          <Card title="Achievement Milestones">
            {activeSRs.map(sr => {
              const stats = calculate(sr);
              return (
                <div key={sr.id} style={styles.srBox}>
                  <strong>{sr.name}</strong>
                  {[70, 80, 90, 100].map(percent => {
                    const required = Math.max(
                      0, stats.target * percent / 100 - stats.total
                    );
                    return (
                      <p key={percent}>
                        {percent}%: Remaining {money(required)} | RDT{" "}
                        {money(remainingWorkdays > 0
                          ? required / remainingWorkdays : required)}
                      </p>
                    );
                  })}
                </div>
              );
            })}
          </Card>

          <Card title="Date Range Report">
            <Field label="Start Date" value={reportStart}
              onChange={setReportStart} type="date" />
            <Field label="End Date" value={reportEnd}
              onChange={setReportEnd} type="date" />
            <h3>Total Zone Sales: {money(
              activeSRs.reduce((s, sr) => s + reportTotal(sr.id), 0)
            )}</h3>
            {activeSRs.map(sr => (
              <p key={sr.id}>
                {sr.name}: <strong>{money(reportTotal(sr.id))}</strong>
              </p>
            ))}
          </Card>

          <Card title="Daily Sales Records">
            {filteredSales.slice().sort((a, b) =>
              b.date.localeCompare(a.date)
            ).map(sale => (
              <p key={sale.id}>
                {sale.date} — {sale.srName}: {money(sale.amount)}
              </p>
            ))}
            {!filteredSales.length && <p>No sales records found.</p>}
          </Card>
        </>
      ) : (
        <>
          <Card title="My Performance">
            <div style={styles.stats}>
              {summaryCard("Target", money(ownStats.target))}
              {summaryCard("Total Sales", money(ownStats.total))}
              {summaryCard("Landing", `${ownStats.landing.toFixed(2)}%`)}
            </div>
            <p>Target Gap: {money(ownStats.gap)}</p>
            <p>Remaining Working Days: {remainingWorkdays}</p>
            <p>Required Daily Target (RDT): {money(ownStats.rdt)}</p>
          </Card>

          <Card title="Daily Sales Entry">
            <form onSubmit={submitSale}>
              <Field label="Sales Date" value={saleDate}
                onChange={setSaleDate} type="date" required />
              <Field label="Daily Sales Amount" value={saleAmount}
                onChange={setSaleAmount} type="number" required />
              <Button type="submit">Save Daily Sales</Button>
            </form>
            <small>Saving the same date again updates that day's record.</small>
          </Card>

          <Card title="Achievement Milestones">
            {[70, 80, 90, 100].map(percent => {
              const required = Math.max(
                0, ownStats.target * percent / 100 - ownStats.total
              );
              return (
                <p key={percent}>
                  {percent}%: Remaining {money(required)} | Daily RDT{" "}
                  {money(remainingWorkdays > 0
                    ? required / remainingWorkdays : required)}
                </p>
              );
            })}
          </Card>

          <Card title="My Sales History">
            {mySales.slice().sort((a, b) =>
              b.date.localeCompare(a.date)
            ).map(sale => (
              <p key={sale.id}>
                {sale.date}: {money(sale.amount)}
              </p>
            ))}
            {!mySales.length && <p>No sales records yet.</p>}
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
    boxSizing: "border-box"
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    background: "#102a43",
    color: "white",
    padding: 16,
    borderRadius: 10,
    marginBottom: 15
  },
  login: {
    maxWidth: 420,
    margin: "50px auto",
    background: "white",
    padding: 22,
    borderRadius: 12,
    boxShadow: "0 3px 15px #00000012"
  },
  error: {
    color: "#b42318",
    background: "#feeceb",
    padding: 10,
    borderRadius: 7,
    overflowWrap: "anywhere"
  },
  notice: {
    color: "#176b3a",
    background: "#e8f7ee",
    padding: 10,
    borderRadius: 7
  },
  stats: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8
  },
  srBox: {
    border: "1px solid #dce4ed",
    padding: 12,
    borderRadius: 9,
    marginBottom: 12
  },
  select: {
    display: "block",
    width: "100%",
    padding: 11,
    marginTop: 6,
    border: "1px solid #ccd5df",
    borderRadius: 7
  }
};

export default App;
