import { useEffect, useState } from "react";
import DashboardStats from "../components/DashboardStats";
import Layout from "../components/Layout";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";

const TYPE_LABELS = { laptop:"Laptop", screen:"Ecran", uc:"UC", printer:"Imprimante", all_in_one:"All-in-one", scanner:"Scanner" };
const STATUS_LABELS = { in_service:"En service", maintenance:"En maintenance", retired:"Retiré", storage:"En stock" };

export default function Dashboard() {
  const { user } = useAuth();
  if (user?.role === "guest") return <GuestDashboard />;
  return <DashboardStats title="Dashboard" />;
}

function GuestDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.dashboard().then(setData).catch(err => setError(err.message));
  }, []);

  if (error) return <Layout title="Dashboard"><div className="card"><p>{error}</p></div></Layout>;
  if (!data) return <Layout title="Dashboard"><div style={{display:"flex",justifyContent:"center",padding:60}}><div className="spinner"/></div></Layout>;

  const { stats } = data;
  return (
    <Layout title="Dashboard">
      <div className="stats-grid mb-20">
        <div className="stat-card"><div className="stat-label">Equipements</div><div className="stat-value">{stats.total_assets}</div><div className="stat-sub">actifs dans le parc</div></div>
        <div className="stat-card"><div className="stat-label">Retirés</div><div className="stat-value">{stats.retired_assets}</div><div className="stat-sub">hors du parc</div></div>
      </div>
      <div className="grid2 mb-20" style={{gap:16}}>
        <div className="card">
          <div className="section-title">Equipements par type</div>
          {stats.by_type.map(item => <div key={item.type} className="kv"><span className="kv-label">{TYPE_LABELS[item.type] || item.type}</span><span className="kv-val">{item.count}</span></div>)}
        </div>
        <div className="card">
          <div className="section-title">Equipements par statut</div>
          {stats.by_status.map(item => <div key={item.status} className="kv"><span className="kv-label">{STATUS_LABELS[item.status] || item.status}</span><span className="kv-val">{item.count}</span></div>)}
        </div>
      </div>
    </Layout>
  );
}
