import { useState, useEffect } from "react";
import { api } from "../../lib/api";
import { downloadExcel, printReport } from "../../lib/reportExport";
import Layout from "../../components/Layout";
import DataTable from "../../components/DataTable";
import { useInterventions } from "../../hooks/useInterventions";
import { useAlerts } from "../../hooks/useAlerts";
import { useMeta } from "../../hooks/useMeta";
import { useAssets } from "../../hooks/useAssets";
import { useFormExitGuard } from "../../hooks/useFormExitGuard";

function fmtDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("fr-FR", { day:"2-digit", month:"short", year:"numeric" });
}
function fmtDuration(min) {
  if (!min) return "—";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min/60), m = min%60;
  return m > 0 ? `${h}h${String(m).padStart(2,"0")}` : `${h}h`;
}
function n(v) { return (v === undefined || v === "") ? null : v; }

const STATUS_LABELS = { done:"Terminée", in_progress:"En cours", planned:"Planifiée" };
const STATUS_COLORS = { done:"success", in_progress:"warning", planned:"info" };
const INTERVENTION_COLORS = { black:"Noir", cyan:"Cyan", magenta:"Magenta", yellow:"Jaune" };
const COLOR_SWATCHES = { black:"#20242b", cyan:"#19b9d1", magenta:"#d946a0", yellow:"#eab308" };

function parseColorQuantities(value) {
  try { return typeof value === "string" ? JSON.parse(value || "{}") : value || {}; } catch { return {}; }
}

function parseInterventionAssets(intervention) {
  try {
    const linked = typeof intervention.assets_json === "string"
      ? JSON.parse(intervention.assets_json || "[]")
      : intervention.assets_json || [];
    if (linked.length) return linked;
  } catch {}
  return intervention.asset_id
    ? [{ id: intervention.asset_id, name: intervention.asset_name, asset_tag: intervention.asset_tag }]
    : [];
}

function formatColorQuantities(value) {
  return Object.entries(parseColorQuantities(value)).filter(([, quantity]) => Number(quantity) > 0).map(([color, quantity]) => `${INTERVENTION_COLORS[color] || color}: ${quantity}`).join(" · ");
}

function AssetPicker({ assets, meta, selectedIds, onChange, onClose }) {
  const [query, setQuery] = useState("");
  const [siteId, setSiteId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [selection, setSelection] = useState(selectedIds.map(Number));
  const departments = meta.deptsBySite(siteId);
  const filtered = assets.filter(asset => {
    const text = `${asset.name || ""} ${asset.asset_tag || ""} ${asset.brand || ""} ${asset.model || ""}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase()))
      && (!siteId || String(asset.site_id) === siteId)
      && (!departmentId || String(asset.department_id) === departmentId)
      && (!type || asset.type === type)
      && (!status || asset.status === status);
  });
  const toggle = id => setSelection(current => current.includes(Number(id))
    ? current.filter(selected => selected !== Number(id))
    : [...current, Number(id)]);

  return (
    <div className="modal-overlay" style={{zIndex:210}} onClick={event => event.target === event.currentTarget && onClose()}>
      <div className="modal" style={{maxWidth:760}}>
        <div className="modal-header">
          <h3>Choisir les équipements concernés</h3>
          <button type="button" onClick={onClose} style={{background:"none",border:"none",color:"var(--text2)",cursor:"pointer",fontSize:20}}>×</button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label className="form-label">Rechercher</label>
            <input autoFocus className="form-input" value={query} onChange={event => setQuery(event.target.value)} placeholder="Nom, tag, marque ou modèle..."/>
          </div>
          <div className="form-grid">
            <select aria-label="Filtrer par département" className="form-input form-select" value={siteId} onChange={event => {setSiteId(event.target.value);setDepartmentId("");}}>
              <option value="">Tous les départements</option>
              {meta.sites.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
            </select>
            <select aria-label="Filtrer par service" className="form-input form-select" value={departmentId} onChange={event => setDepartmentId(event.target.value)}>
              <option value="">Tous les services</option>
              {departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
            <select aria-label="Filtrer par type" className="form-input form-select" value={type} onChange={event => setType(event.target.value)}>
              <option value="">Tous les types</option>
              {Object.entries({laptop:"Laptop",screen:"Écran",uc:"UC",printer:"Imprimante",all_in_one:"Tout-en-un",scanner:"Scanner"}).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select aria-label="Filtrer par statut" className="form-input form-select" value={status} onChange={event => setStatus(event.target.value)}>
              <option value="">Tous les statuts</option>
              {Object.entries({in_service:"En service",maintenance:"En maintenance",retired:"Retiré",storage:"En stock"}).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div style={{fontSize:12,color:"var(--text3)",margin:"10px 0"}}>{filtered.length} équipement(s) · {selection.length} sélectionné(s)</div>
          <div style={{maxHeight:"42vh",overflowY:"auto",border:"1px solid var(--border)",borderRadius:8}}>
            {filtered.length ? filtered.map(asset => (
              <label key={asset.id} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 12px",borderBottom:"1px solid var(--border)",cursor:"pointer"}}>
                <input type="checkbox" checked={selection.includes(Number(asset.id))} onChange={() => toggle(asset.id)}/>
                <span style={{flex:1,minWidth:0}}>
                  <span style={{display:"block",fontSize:13,fontWeight:500}}>{asset.name}</span>
                  <span style={{display:"block",fontSize:11,color:"var(--text3)"}}>{asset.asset_tag} · {asset.site_name || "Sans département"}{asset.department_name ? ` / ${asset.department_name}` : ""}</span>
                </span>
                <span className="badge badge-neutral">{asset.type}</span>
                <span className={`badge badge-${asset.status === "in_service" ? "success" : asset.status === "maintenance" ? "warning" : "neutral"}`}>{asset.status === "in_service" ? "En service" : asset.status === "maintenance" ? "En maintenance" : asset.status === "retired" ? "Retiré" : "En stock"}</span>
              </label>
            )) : <div className="empty-state"><p>Aucun équipement ne correspond aux filtres.</p></div>}
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={() => setSelection([])}>Tout désélectionner</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Annuler</button>
          <button type="button" className="btn btn-primary" onClick={() => onChange(selection)}>Valider la sélection ({selection.length})</button>
        </div>
      </div>
    </div>
  );
}

function InterventionModal({ intervention, meta, assets, consumables, onClose, onSave }) {
  const isEdit = !!intervention;
  const today  = new Date().toISOString().split("T")[0];
  const [form, setForm] = useState(intervention ? {...intervention, asset_ids:parseInterventionAssets(intervention).map(asset => String(asset.id)), intervention_type: intervention.intervention_type || "dépannage", asset_status: intervention.asset_status || "", consumables: intervention.consumables_json ? JSON.parse(intervention.consumables_json).map(line => ({...line, color_quantities: parseColorQuantities(line.color_quantities)})) : []} : { status:"done", intervention_type:"dépannage", asset_status:"in_service", date: today, asset_ids:[], consumables:[] });
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState("");
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const requestClose = useFormExitGuard(form, onClose);
  const set = (k,v) => setForm(f => ({...f, [k]: v}));
  const depts = meta.deptsBySite(form.site_id);
  const addConsumable=()=>set("consumables",[...(form.consumables||[]),{consumable_id:"",quantity:1,color_quantities:{}}]);
  const changeConsumable=(i,k,v)=>setForm(current=>({...current,consumables:current.consumables.map((x,n)=>n===i?{...x,[k]:v}:x)}));
  const selectedConsumable = line => consumables.find(item => Number(item.id) === Number(line.consumable_id));
  const selectedAssets = (form.asset_ids || []).map(id => assets.find(asset => Number(asset.id) === Number(id))).filter(Boolean);
  const setColorQuantity = (index, color, value) => set("consumables", form.consumables.map((line, lineIndex) => lineIndex === index ? {...line, color_quantities:{...(line.color_quantities || {}), [color]:value}, quantity:Object.values({...line.color_quantities, [color]:value}).reduce((total, amount) => total + (Number(amount) || 0), 0)} : line));

  async function submit(e) {
    e.preventDefault();
    if (!form.title?.trim()) { setError("Le titre est requis"); return; }
    if (!form.date)           { setError("La date est requise"); return; }
    setLoading(true); setError("");
    try { await onSave(form); requestClose(true); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && requestClose()}>
      <div className="modal" style={{ maxWidth:560 }}>
        <div className="modal-header">
          <h3>{isEdit ? "Modifier l'intervention" : "Nouvelle intervention"}</h3>
          <button type="button" onClick={() => requestClose()} style={{background:"none",border:"none",color:"var(--text2)",cursor:"pointer",fontSize:20}}>×</button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-body">
            {error && <div className="error-msg">{error}</div>}

            <div className="form-group">
              <label className="form-label">Titre *</label>
              <input className="form-input" value={form.title||""} onChange={e=>set("title",e.target.value)}
                placeholder="Ex: Changement cartouche — Service Comptabilité"/>
            </div>

            <div className="form-group">
              <label className="form-label">Description</label>
              <textarea className="form-input" rows={3} value={form.description||""} onChange={e=>set("description",e.target.value)}
                placeholder="Détails de l'intervention, observations, actions réalisées..."/>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Département</label>
                <select className="form-input form-select" value={form.site_id||""} onChange={e=>{set("site_id",e.target.value);set("department_id","");}}>
                  <option value="">— Choisir —</option>
                  {meta.sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Service concerné</label>
                <select className="form-input form-select" value={form.department_id||""} onChange={e=>set("department_id",e.target.value)}>
                  <option value="">— Choisir —</option>
                  {depts.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group" style={{borderTop:"1px solid var(--border)",paddingTop:14}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}><label className="form-label" style={{margin:0}}>Consommables utilisés</label><button type="button" className="btn btn-ghost btn-sm" onClick={addConsumable}>+ Ajouter</button></div>
              <div style={{fontSize:11,color:"var(--text3)",marginBottom:8}}>Les quantités sont déduites seulement lorsque l’intervention est terminée.</div>
              {(form.consumables||[]).map((line,i)=>{const selected=selectedConsumable(line);const colorCartridge=selected?.category==="toner"&&selected?.cartridge_type==="color";return <div key={i} style={{marginBottom:10,padding:10,border:"1px solid var(--border)",borderRadius:4}}><div style={{display:"flex",gap:8}}><select className="form-input form-select" style={{flex:1}} value={line.consumable_id} onChange={e=>{const item=consumables.find(c=>String(c.id)===e.target.value);changeConsumable(i,"consumable_id",e.target.value);if(item?.cartridge_type!=="color")changeConsumable(i,"color_quantities",{});}}><option value="">— Consommable —</option>{consumables.map(c=><option key={c.id} value={c.id}>{c.name} · stock: {c.stock_qty}</option>)}</select>{!colorCartridge&&<input className="form-input" style={{width:72}} type="number" min="1" value={line.quantity||1} onChange={e=>changeConsumable(i,"quantity",e.target.value)}/>}<button type="button" className="btn btn-ghost btn-sm" onClick={()=>set("consumables",form.consumables.filter((_,n)=>n!==i))}>×</button></div>{colorCartridge&&<div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>{Object.entries(INTERVENTION_COLORS).map(([color,label])=><label key={color} style={{display:"flex",alignItems:"center",gap:5,fontSize:12}}><i style={{width:9,height:9,borderRadius:"50%",background:COLOR_SWATCHES[color],border:color==="yellow"?"1px solid #a16207":"none"}} />{label}<input className="form-input" style={{width:58}} type="number" min="0" value={line.color_quantities?.[color]||""} onChange={e=>setColorQuantity(i,color,e.target.value)}/></label>)}</div>}</div>})}
            </div>

            <div className="form-group">
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12}}>
                <label className="form-label" style={{margin:0}}>Équipements concernés <span style={{color:"var(--text3)",fontSize:11}}>(optionnel)</span></label>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAssetPickerOpen(true)}>+ Ajouter un équipement concerné</button>
              </div>
              {selectedAssets.length ? (
                <div style={{display:"flex",flexWrap:"wrap",gap:8,marginTop:10}}>
                  {selectedAssets.map(asset => <span key={asset.id} className="badge badge-info" style={{display:"inline-flex",alignItems:"center",gap:6,padding:"6px 9px"}}>{asset.name} <span className="mono">{asset.asset_tag}</span><button type="button" aria-label={`Retirer ${asset.name}`} onClick={() => set("asset_ids",form.asset_ids.filter(id => Number(id) !== Number(asset.id)))} style={{border:0,background:"none",color:"inherit",cursor:"pointer",fontSize:15,padding:0}}>×</button></span>)}
                </div>
              ) : <div style={{fontSize:12,color:"var(--text3)",marginTop:8}}>Aucun équipement sélectionné.</div>}
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Type d'intervention</label>
                <select className="form-input form-select" value={form.intervention_type || "dépannage"} onChange={e=>set("intervention_type", e.target.value)}>
                  <option value="dépannage">Dépannage</option>
                  <option value="cartouche">Cartouche / consommable</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Statut de l'équipement</label>
                <select className="form-input form-select" value={form.asset_status ?? "in_service"} onChange={e=>set("asset_status", e.target.value)}>
                  <option value="">Ne pas modifier le statut</option>
                  <option value="in_service">En service</option>
                  <option value="maintenance">En panne / en maintenance</option>
                  <option value="retired">Retiré</option>
                  <option value="storage">En stock</option>
                </select>
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Date *</label>
                <input className="form-input" type="date" value={form.date||""} onChange={e=>set("date",e.target.value)}/>
              </div>
              <div className="form-group">
                <label className="form-label">Durée (minutes)</label>
                <input className="form-input" type="number" min="1" value={form.duration_min||""} onChange={e=>set("duration_min",e.target.value)} placeholder="30"/>
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Technicien</label>
                <input className="form-input" value={form.performed_by||""} onChange={e=>set("performed_by",e.target.value)} placeholder="Nom du technicien"/>
              </div>
              <div className="form-group">
                <label className="form-label">Statut</label>
                <select className="form-input form-select" value={form.status||"done"} onChange={e=>set("status",e.target.value)}>
                  {Object.entries(STATUS_LABELS).map(([v,l])=><option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={() => requestClose()}>Annuler</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? "Enregistrement..." : isEdit ? "Modifier" : "Enregistrer"}
            </button>
          </div>
        </form>
      </div>
      {assetPickerOpen && <AssetPicker assets={assets} meta={meta} selectedIds={form.asset_ids || []} onChange={selection => {set("asset_ids",selection.map(String));setAssetPickerOpen(false);}} onClose={() => setAssetPickerOpen(false)}/>}
    </div>
  );
}

function DetailModal({ item, onClose, onExport }) {
  const consumables = item.consumables_json ? JSON.parse(item.consumables_json).map(line => ({...line, color_quantities: parseColorQuantities(line.color_quantities)})) : [];
  const linkedAssets = parseInterventionAssets(item);
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth:500 }}>
        <div className="modal-header">
          <h3>{item.title}</h3>
          <button onClick={onClose} style={{background:"none",border:"none",color:"var(--text2)",cursor:"pointer",fontSize:20}}>×</button>
        </div>
        <div className="modal-body">
          <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:16}}>
            <span className={`badge badge-${STATUS_COLORS[item.status]||"neutral"}`}>{STATUS_LABELS[item.status]||item.status}</span>
            {item.site_name       && <span className="badge badge-info">{item.site_name}</span>}
            {item.department_name && <span className="badge badge-neutral">{item.department_name}</span>}
          </div>

          <div className="kv"><span className="kv-label">Date</span><span className="kv-val">{fmtDate(item.date)}</span></div>
          <div className="kv"><span className="kv-label">Durée</span><span className="kv-val">{fmtDuration(item.duration_min)}</span></div>
          <div className="kv"><span className="kv-label">Technicien</span><span className="kv-val">{item.performed_by||"—"}</span></div>
          <div className="kv" style={{alignItems:"flex-start"}}><span className="kv-label">Équipements</span><span className="kv-val">{linkedAssets.length ? linkedAssets.map(asset => <div key={asset.id}>{asset.name} <span className="mono" style={{fontSize:11}}>({asset.asset_tag})</span></div>) : "—"}</span></div>

          {item.description && (
            <div style={{marginTop:16}}>
              <div className="section-title" style={{marginBottom:8}}>Description</div>
              <div style={{fontSize:13,color:"var(--text2)",lineHeight:1.7,borderLeft:"3px solid var(--border2)",paddingLeft:12}}>
                {item.description}
              </div>
            </div>
          )}
          {consumables.length > 0 && (
            <div style={{marginTop:16}}>
              <div className="section-title" style={{marginBottom:8}}>Consommables utilisés</div>
              {consumables.map((line, index) => <div key={`${line.consumable_id}-${index}`} style={{display:"flex",justifyContent:"space-between",gap:12,padding:"9px 0",borderBottom:"1px solid var(--border)",fontSize:13}}><span>{line.name || "Consommable"}</span><span style={{color:"var(--text2)",textAlign:"right"}}>{formatColorQuantities(line.color_quantities) || `Quantité : ${line.quantity}`}</span></div>)}
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn btn-primary" onClick={onExport}>Exporter PDF</button>
          <button className="btn btn-ghost" onClick={onClose}>Fermer</button>
        </div>
      </div>
    </div>
  );
}

export default function Interventions() {
  const [filters, setFilters] = useState({ site_id:"", department_id:"" });
  const [modal, setModal]     = useState(false);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail]   = useState(null);
  const { interventions, loading, create, update, remove } = useInterventions(filters);
  const { alertCount } = useAlerts();
  const meta           = useMeta();
  const { assets }     = useAssets({});
  const [consumables,setConsumables]=useState([]);
  useEffect(()=>{api.consumables.list().then(setConsumables).catch(()=>{});},[]);
  const depts          = meta.deptsBySite(filters.site_id);

  async function handleSave(form) {
    if (editing) await update(editing.id, form);
    else await create(form);
  }

  function exportDetail(item) {
    const consumablesUsed = item.consumables_json ? JSON.parse(item.consumables_json).map(line => ({...line, color_quantities: parseColorQuantities(line.color_quantities)})) : [];
    const linkedAssets = parseInterventionAssets(item);
    const rows = [
      ["Date", fmtDate(item.date)],
      ["Durée", fmtDuration(item.duration_min)],
      ["Technicien", item.performed_by || "—"],
      ["Équipements", linkedAssets.length ? linkedAssets.map(asset => `${asset.name} (${asset.asset_tag || ""})`).join(", ") : "—"],
      ["Service", item.department_name || "—"],
      ["Description", item.description || "—"],
      ...consumablesUsed.map(line => ["Consommable", `${line.name || "Consommable"} — ${formatColorQuantities(line.color_quantities) || `Quantité : ${line.quantity}`}`]),
    ];
    printReport(`Rapport intervention — ${item.title}`, ["Élément", "Détail"], rows, `${STATUS_LABELS[item.status] || item.status} · ${fmtDate(item.date)}`);
  }

  const COLUMNS = [
    {
      label:"Titre", accessor:"title", sortable:true,
      render: r => (
        <div>
          <div style={{fontWeight:500}}>{r.title}</div>
          {r.description && <div style={{fontSize:11,color:"var(--text3)",marginTop:2,maxWidth:280,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{r.description}</div>}
        </div>
      )
    },
    {
      label:"Service", accessor:"department_name", sortable:true,
      render: r => (
        <div>
          <div style={{fontSize:13}}>{r.department_name||"—"}</div>
          {r.site_name && <div style={{fontSize:11,color:"var(--text3)"}}>{r.site_name}</div>}
        </div>
      )
    },
    { label:"Équipements", accessor:"asset_name", sortable:true, render: r => {
      const linked = parseInterventionAssets(r);
      return linked.length ? <div>{linked.map(asset => <div key={asset.id} style={{fontSize:12}}>{asset.name} <span className="mono" style={{fontSize:10}}>{asset.asset_tag}</span></div>)}</div> : <span className="text-faint">—</span>;
    } },
    { label:"Technicien",  accessor:"performed_by",  sortable:true, render: r => r.performed_by || <span className="text-faint">—</span> },
    { label:"Date",        accessor:"date",          sortable:true, render: r => fmtDate(r.date) },
    { label:"Durée",       accessor:"duration_min",  sortable:true, render: r => fmtDuration(r.duration_min) },
    { label:"Statut",      accessor:"status",        sortable:true, render: r => <span className={`badge badge-${STATUS_COLORS[r.status]||"neutral"}`}>{STATUS_LABELS[r.status]||r.status}</span> },
    {
      label:"", key:"actions",
      render: r => (
        <div style={{display:"flex",gap:6}}>
          <button className="btn btn-ghost btn-sm" onClick={e=>{e.stopPropagation();setDetail(r);}}>Voir</button>
          <button className="btn btn-ghost btn-sm" onClick={e=>{e.stopPropagation();setEditing(r);setModal(true);}}>Modifier</button>
        </div>
      )
    },
  ];

  const totalDuration = interventions.reduce((s, i) => s + (i.duration_min || 0), 0);
  const reportHeaders=["Titre","Service","Département","Équipements","Technicien","Date","Durée","Statut"];
  const reportRows=interventions.map(i=>[i.title,i.department_name||"—",i.site_name||"—",parseInterventionAssets(i).map(asset=>`${asset.name} (${asset.asset_tag||""})`).join(", ")||"—",i.performed_by||"—",fmtDate(i.date),fmtDuration(i.duration_min),STATUS_LABELS[i.status]||i.status]);

  return (
  <Layout title="Interventions" alertCount={alertCount} actions={<div style={{display:"flex",gap:8}}>
      <button className="btn btn-ghost" onClick={()=>downloadExcel("rapport-interventions",reportHeaders,reportRows)}>Exporter Excel</button>
      <button className="btn btn-ghost" onClick={()=>printReport("Rapport des interventions",reportHeaders,reportRows,`${interventions.length} intervention(s) — filtres actifs inclus`)}>Imprimer / PDF</button>
      <button className="btn btn-primary" onClick={() => { setEditing(null); setModal(true); }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14"/></svg>
        Nouvelle intervention
      </button></div>}>
      {/* Stats */}
      <div className="stats-grid mb-20">
        <div className="stat-card">
          <div className="stat-label">Total</div>
          <div className="stat-value">{interventions.length}</div>
          <div className="stat-sub">interventions</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Terminées</div>
          <div className="stat-value" style={{color:"var(--success)"}}>{interventions.filter(i=>i.status==="done").length}</div>
          <div className="stat-sub">réalisées</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">En cours</div>
          <div className="stat-value" style={{color:"var(--warning)"}}>{interventions.filter(i=>i.status==="in_progress").length}</div>
          <div className="stat-sub">en attente</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Temps total</div>
          <div className="stat-value" style={{fontSize:22}}>{fmtDuration(totalDuration)}</div>
          <div className="stat-sub">interventions filtrées</div>
        </div>
      </div>

      {/* Filtres */}
      <DataTable
        columns={COLUMNS}
        data={interventions}
        loading={loading}
        emptyMessage="Aucune intervention enregistrée"
        onRowClick={row => setDetail(row)}
        searchable
        searchPlaceholder="Titre, service, technicien..."
        pageSize={25}
        filters={
          <>
            <select className="form-input form-select" style={{width:150}} value={filters.site_id} onChange={e=>setFilters(f=>({...f,site_id:e.target.value,department_id:""}))}>
              <option value="">Tous les départements</option>
              {meta.sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select className="form-input form-select" style={{width:200}} value={filters.department_id} onChange={e=>setFilters(f=>({...f,department_id:e.target.value}))}>
              <option value="">Tous les services</option>
              {depts.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            {(filters.site_id||filters.department_id) && <button className="btn btn-ghost btn-sm" onClick={()=>setFilters({site_id:"",department_id:""})}>Effacer</button>}
          </>
        }
      />

      {modal && <InterventionModal intervention={editing} meta={meta} assets={assets} consumables={consumables} onClose={()=>{setModal(false);setEditing(null);}} onSave={handleSave}/>}
      {detail && <DetailModal item={detail} onClose={()=>setDetail(null)} onExport={()=>exportDetail(detail)}/>}
    </Layout>
  );
}
