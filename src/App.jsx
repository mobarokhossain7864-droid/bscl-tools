
import React, { useEffect, useMemo, useState } from "react";

const today = () => new Date().toISOString().slice(0, 10);
const KEY = "bscl_tools_data_v1";

const initialData = {
  users: [],
  sales: {}
};

function loadData() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || initialData;
  } catch {
    return initialData;
  }
}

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
  const [data, setData] = useState(loadData);
  const [login, setLogin] = useState(null);
  const [uid, setUid] = useState("");
  const [password, setPassword] = useState("");
  const [tab, setTab] = useState("Dashboard");
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [newUid, setNewUid] = useState("");
  const [newPass, setNewPass] = useState("");
  const [salesDate, setSalesDate] = useState(today());
  const [amount, setAmount] = useState("");
  const [selected, setSelected] = useState("All");

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(data));
  }, [data]);

  const updateData = (fn) => {
    setData(old => fn(old));
  };

  const activeUsers = data.users.filter(u => u.active);

  const getTotal = (id) =>
    Object.values(data.sales[id] || {}).reduce(
      (sum, value) => sum + Number(value || 0), 0
    );

  const getStats = (user) => {
    const total = getTotal(user.id);
    const achievement = user.target > 0
      ? total / user.target * 100 : 0;
    const remaining = Math.max(0, user.target - total);
    const days = workdays(today(), user.endDate || today());
    const rdt = days > 0 ? remaining / days : remaining;

    return { total, achievement, remaining, days, rdt };
  };

  const saveSR = () => {
    if (!name.trim() || !newUid.trim() || !newPass || Number(target) <= 0) {
      alert("Please fill all fields correctly.");
      return;
    }
    if (data.users.some(u => u.id === newUid.trim())) {
      alert("User ID already exists.");
      return;
    }

    updateData(old => ({
      ...old,
      users: [...old.users, {
        id: newUid.trim(),
        name: name.trim(),
        password: newPass,
        target: Number(target),
        active: true,
        endDate: today().slice(0, 7) + "-31"
      }]
    }));

    setName("");
    setTarget("");
    setNewUid("");
    setNewPass("");
    alert("SR created successfully.");
  };

  const saveSales = () => {
    if (!amount || Number(amount) < 0 || !salesDate) {
      alert("Enter a valid sales amount and date.");
      return;
    }

    updateData(old => ({
      ...old,
      sales: {
        ...old.sales,
        [login.id]: {
          ...(old.sales[login.id] || {}),
          [salesDate]: Number(amount)
        }
      }
    }));

    setAmount("");
    alert("Sales saved successfully.");
  };

  const updateTarget = (id, value) => {
    if (!Number.isFinite(Number(value)) || Number(value) <= 0) return;
    updateData(old => ({
      ...old,
      users: old.users.map(u =>
        u.id === id ? { ...u, target: Number(value) } : u
      )
    }));
  };

  const loginUser = () => {
    if (uid === "admin" && password === "admin123") {
      setLogin({ id: "admin", role: "admin", name: "Administrator" });
      return;
    }

    const user = data.users.find(
      u => u.id === uid && u.password === password && u.active
    );

    if (user) {
      setLogin({ ...user, role: "sr" });
    } else {
      alert("Invalid login details or inactive account.");
    }
  };

  const logout = () => {
    setLogin(null);
    setUid("");
    setPassword("");
    setTab("Dashboard");
  };

  const Card = ({ title, value }) => (
    <div style={styles.card}>
      <small>{title}</small>
      <h2>{value}</h2>
    </div>
  );

  if (!login) {
    return (
      <div style={styles.login}>
        <div style={styles.loginBox}>
          <h1>BSCL TOOLS</h1>
          <p>Sales Management System</p>
          <input placeholder="User ID" value={uid}
            onChange={e => setUid(e.target.value)} />
          <input placeholder="Password" type="password"
            value={password}
            onChange={e => setPassword(e.target.value)} />
          <button onClick={loginUser}>LOGIN</button>
          <small>Authorized users only</small>
        </div>
      </div>
    );
  }

  const isAdmin = login.role === "admin";
  const visibleUsers = isAdmin
    ? activeUsers
    : activeUsers.filter(u => u.id === login.id);

  const totalZone = activeUsers.reduce((s, u) => s + getTotal(u.id), 0);
  const targetZone = activeUsers.reduce((s, u) => s + u.target, 0);

  const selectedUser = data.users.find(u => u.id === selected);

  const weeklyTotal = (userId) => {
    const now = new Date();
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    const from = start.toISOString().slice(0, 10);

    return Object.entries(data.sales[userId] || {})
      .filter(([date]) => date >= from && date <= today())
      .reduce((sum, [, value]) => sum + Number(value), 0);
  };

  return (
    <div style={styles.app}>
      <header style={styles.header}>
        <div>
          <h2>BSCL TOOLS</h2>
          <small>Sales Management System</small>
        </div>
        <button onClick={logout}>Logout</button>
      </header>

      <nav style={styles.nav}>
        {["Dashboard", ...(isAdmin
          ? ["Manage SR", "Reports"]
          : ["Daily Sales", "My Report"])].map(t => (
          <button key={t}
            style={tab === t ? styles.activeTab : {}}
            onClick={() => setTab(t)}>{t}</button>
        ))}
      </nav>

      {tab === "Dashboard" && (
        <>
          <h2>Dashboard</h2>
          <div style={styles.grid}>
            <Card title="Active SR" value={activeUsers.length} />
            <Card title="Total Zone Sales" value={totalZone.toLocaleString()} />
            <Card title="Zone Target" value={targetZone.toLocaleString()} />
            <Card title="Zone Achievement"
              value={(targetZone ? totalZone / targetZone * 100 : 0).toFixed(2) + "%"} />
          </div>

          <h3>Sales Performance</h3>
          {visibleUsers.map(u => {
            const s = getStats(u);
            return (
              <div style={styles.panel} key={u.id}>
                <b>{u.name}</b>
                <p>Target: {u.target.toLocaleString()}</p>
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
          <h2>Manage Sales Representatives</h2>
          <div style={styles.panel}>
            <h3>Create New SR</h3>
            <input placeholder="SR Name" value={name}
              onChange={e => setName(e.target.value)} />
            <input placeholder="Target" type="number" value={target}
              onChange={e => setTarget(e.target.value)} />
            <input placeholder="User ID" value={newUid}
              onChange={e => setNewUid(e.target.value)} />
            <input placeholder="Password" value={newPass}
              onChange={e => setNewPass(e.target.value)} />
            <button onClick={saveSR}>Create SR</button>
          </div>

          <h3>SR List</h3>
          {data.users.map(u => (
            <div style={styles.panel} key={u.id}>
              <b>{u.name}</b>
              <p>User ID: {u.id}</p>
              <p>Status: {u.active ? "Active" : "Inactive"}</p>
              <label>Target</label>
              <input type="number" defaultValue={u.target}
                onBlur={e => updateTarget(u.id, e.target.value)} />
              <button onClick={() => {
                updateData(old => ({
                  ...old,
                  users: old.users.map(x =>
                    x.id === u.id ? { ...x, active: !x.active } : x
                  )
                }));
              }}>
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
          <button onClick={saveSales}>Save Sales</button>
          <p>Existing sales for this date: {
            data.sales[login.id]?.[salesDate] ?? 0
          }</p>
        </div>
      )}

      {(tab === "Reports" || tab === "My Report") && (
        <>
          <h2>Sales Reports</h2>
          {isAdmin && (
            <select style={styles.input}
              value={selected}
              onChange={e => setSelected(e.target.value)}>
              <option value="All">All SRs</option>
              {activeUsers.map(u =>
                <option key={u.id} value={u.id}>{u.name}</option>
              )}
            </select>
          )}

          {activeUsers
            .filter(u => !isAdmin || selected === "All" || u.id === selected)
            .filter(u => isAdmin || u.id === login.id)
            .map(u => {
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
                        {" | "}Required daily: {
                          s.days ? (needed / s.days).toFixed(2) : "0.00"
                        }
                      </p>
                    );
                  })}

                  <h4>Daily Sales History</h4>
                  {Object.entries(data.sales[u.id] || {})
                    .sort((a, b) => b[0].localeCompare(a[0]))
                    .map(([date, value]) => (
                      <p key={date}>{date}: {value.toLocaleString()}</p>
                    ))}
                </div>
              );
            })}
        </>
      )}

      <footer style={styles.footer}>
        BSCL TOOLS © 2026
      </footer>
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
  activeTab: { background: "#1683d8", color: "white" },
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
  input: { width: "100%", padding: 12, margin: "8px 0" },
  footer: { textAlign: "center", padding: 20, color: "#627d98" }
};
