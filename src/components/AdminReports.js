"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import useRequireAdmin from "@/hooks/useRequireAdmin";
import { fetchAllReports, REPORT_REASONS, reviewReport } from "@/lib/reportService";
import styles from "./Reports.module.css";
const labels = { pending:"Pending", in_review:"Under review", resolved:"Resolved", rejected:"Rejected" };
export default function AdminReports() {
  const { isChecking, loadError } = useRequireAdmin();
  const [reports,setReports]=useState([]); const [loading,setLoading]=useState(true); const [error,setError]=useState(""); const [filter,setFilter]=useState("open"); const [busy,setBusy]=useState(""); const [notes,setNotes]=useState({});
  const load=useCallback(async()=>{setLoading(true);setError("");try{setReports(await fetchAllReports());}catch(err){setError(err.message||"Could not load reports.");}finally{setLoading(false);}},[]);
  useEffect(()=>{if(!isChecking&&!loadError)load();},[isChecking,loadError,load]);
  async function decide(report,status){setBusy(report.id);setError("");try{await reviewReport(report.id,status,notes[report.id]||"");await load();}catch(err){setError(err.message||"Could not save review.");}finally{setBusy("");}}
  if(loadError)return <main className={styles.page}>You do not have permission to view this page.</main>;
  if(isChecking||loading)return <main className={styles.page}>Loading tenant reports...</main>;
  const shown=reports.filter(r=>filter==="all"||(filter==="open"?["pending","in_review"].includes(r.status):r.status===filter));
  return <main className={styles.page}>
    <header className={styles.top}><div><p className={styles.eyebrow}>ADMINISTRATION / INVESTIGATIONS</p><h1>Tenant reports</h1><p className={styles.intro}>Review reports and evidence, document decisions, and update the reporting tenant. A report is an allegation to investigate, not proof of fraud.</p></div><Link href="/admin/dashboard">← Admin dashboard</Link></header>
    <div className={styles.notice}><strong>Investigation checklist:</strong> Review the listing, compare submitted evidence with available verification records, check for related reports, and record a clear reason for your decision. Do not expose a reporter's phone number to landlords.</div>
    {error&&<p className={styles.error}>{error}</p>}
    <div className={styles.filters}>{[{v:"open",t:"Open reports"},{v:"pending",t:"Pending"},{v:"in_review",t:"Under review"},{v:"resolved",t:"Resolved"},{v:"rejected",t:"Rejected"},{v:"all",t:"All"}].map(x=><button key={x.v} className={filter===x.v?styles.active:""} onClick={()=>setFilter(x.v)}>{x.t}</button>)}</div>
    <p className={styles.muted}>{shown.length} report(s) · {reports.filter(r=>["pending","in_review"].includes(r.status)).length} currently open</p>
    {shown.length===0?<div className={styles.empty}>No reports in this category.</div>:shown.map(report=><article className={styles.report} key={report.id}>
      <div className={styles.reportHead}><div><h2>{report.properties?.title||"Property listing"}</h2><p>{report.properties?.neighborhood}, {report.properties?.city} · {new Date(report.created_at).toLocaleString()}</p></div><span className={`${styles.status} ${styles[report.status]}`}>{labels[report.status]}</span></div>
      <p className={styles.muted}>Reason: {REPORT_REASONS.find(r=>r.value===report.category)?.label||report.category}</p>
      <p className={styles.description}>{report.description}</p>
      <p className={styles.muted}>Reporter: {report.reporter?.full_name||"Name not provided"} · Report ID: <code>{report.id}</code></p>
      {report.evidence?.length>0&&<div><strong>Evidence files</strong><div className={styles.evidence}>{report.evidence.map(file=>file.url?<a key={file.id} href={file.url} target="_blank" rel="noreferrer">↗ {file.file_name}</a>:<span key={file.id} className={styles.muted}>{file.file_name} (preview unavailable)</span>)}</div></div>}
      <label className={styles.form} style={{marginTop:15}}>Investigation notes<textarea className={styles.notes} value={notes[report.id]??report.admin_notes??""} onChange={e=>setNotes(old=>({...old,[report.id]:e.target.value}))} maxLength={2000} placeholder="Record what you checked and why..." /></label>
      <div className={styles.actions}><button className={styles.secondary} disabled={busy===report.id} onClick={()=>decide(report,"in_review")}>Mark under review</button><button className={styles.button} disabled={busy===report.id} onClick={()=>decide(report,"resolved")}>Resolve report</button><button className={styles.secondary} disabled={busy===report.id} onClick={()=>decide(report,"rejected")}>Reject report</button></div>
    </article>)}
  </main>;
}
