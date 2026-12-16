"use client";

import { useEffect, useState, type FormEvent } from "react";
import { GraduationCap, School, Search, ShieldCheck, Users } from "lucide-react";
import { fetchAccounts, saveAccountAccess } from "@/lib/admin";
import type { DbProfile } from "@/lib/types";
import styles from "./teacher.module.css";

const roles = [
  { id: "student", label: "ผู้เรียน", icon: Users },
  { id: "teacher", label: "ครู", icon: GraduationCap },
  { id: "admin", label: "ผู้ดูแลระบบ", icon: ShieldCheck },
] as const;

type Role = DbProfile["role"];
const roleName = (role: Role) => roles.find(r => r.id === role)?.label ?? role;

export default function Accounts({ ownId }: { ownId: string }) {
  const [rows, setRows] = useState<DbProfile[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    fetchAccounts().then(({ rows, error }) => {
      if (!active) return;
      if (error) setError(true);
      else setRows(rows);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [attempt]);

  const needle = query.trim().toLowerCase();
  const shown = rows?.filter(p => (filter === "all" || p.role === filter) &&
    `${p.display_name} ${p.email ?? ""} ${p.managed_classroom} ${p.classroom}`.toLowerCase().includes(needle));
  const classrooms = [...new Set(rows?.map(p => p.managed_classroom).filter(Boolean))].sort();

  return <>
    {rows && <div className={styles.roleCards} aria-label="จำนวนบัญชีตามบทบาท">
      {roles.map(({ id, label, icon: Icon }) => <div key={id}><Icon size={23} aria-hidden="true" /><span>{label}</span><strong>{rows.filter(p => p.role === id).length}</strong></div>)}
    </div>}
    <section className={styles.accounts} aria-labelledby="accounts-title">
      <h2 id="accounts-title">บัญชีและห้องเรียน</h2>
      <p>กำหนดห้องเดียวกันให้ครูและผู้เรียนในชั้นนั้น ครูจึงจะเห็นผลของผู้เรียน ห้องที่กรอกเองในโปรไฟล์ไม่ใช้กำหนดสิทธิ์</p>
      <div className={styles.accountFilters}>
        <label><Search size={18} aria-hidden="true" /><input aria-label="ค้นหาบัญชี" placeholder="ค้นหาชื่อ อีเมล หรือห้อง" value={query} onChange={e => { setQuery(e.target.value); setOpen(null); }} /></label>
        <select aria-label="กรองบัญชีตามบทบาท" value={filter} onChange={e => { setFilter(e.target.value); setOpen(null); }}>
          <option value="all">ทุกบทบาท</option>
          {roles.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
      </div>
      {notice && <p role="status" className={styles.gateMessage}>{notice}</p>}
      {error ? <div className={styles.error}><p role="alert">โหลดบัญชีไม่สำเร็จ ตรวจว่าส่วนตั้งค่าสิทธิ์ในฐานข้อมูลอัปเดตแล้ว</p>
        <button type="button" className={styles.secondary} onClick={() => { setError(false); setAttempt(n => n + 1); }}>ลองใหม่</button></div>
        : !shown ? <p role="status">กำลังโหลดบัญชี…</p> : !shown.length ? <p>ไม่พบบัญชีที่ตรงกับการค้นหา</p>
          : <ul className={styles.accountList}>
            {shown.map(p => <li key={p.id}>
              <div className={styles.accountRow}>
                <div><strong>{p.display_name || "ยังไม่ได้ตั้งชื่อ"}</strong><small>{p.email || "ไม่มีอีเมล"}</small></div>
                <span className={styles.classBadge}>{roleName(p.role)}{p.managed_classroom ? ` · ${p.managed_classroom}` : ""}</span>
                {p.id === ownId ? <small>บัญชีของคุณ</small> : <button type="button" className={styles.secondary} aria-expanded={open === p.id} onClick={() => { setNotice(""); setOpen(open === p.id ? null : p.id); }}>{open === p.id ? "ปิด" : "แก้ไขสิทธิ์"}</button>}
              </div>
              {open === p.id && <AccountEditor key={p.id} person={p} classrooms={classrooms} onSaved={(role, classroom) => {
                setRows(current => current?.map(row => row.id === p.id ? { ...row, role, managed_classroom: classroom } : row) ?? null);
                setOpen(null);
                setNotice("บันทึกบทบาทและห้องเรียนแล้ว");
              }} />}
            </li>)}
          </ul>}
    </section>
  </>;
}

function AccountEditor({ person, classrooms, onSaved }: { person: DbProfile; classrooms: string[]; onSaved: (role: Role, classroom: string) => void }) {
  const [role, setRole] = useState(person.role);
  const [room, setRoom] = useState(person.managed_classroom ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const classroom = role === "admin" ? "" : room.trim();
  const changed = role !== person.role || classroom !== (person.managed_classroom ?? "");

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || !changed) return;
    if (role === "admin" && person.role !== "admin" && !window.confirm("ให้สิทธิ์ผู้ดูแลระบบกับบัญชีนี้หรือไม่? บัญชีนี้จะจัดการสิทธิ์บัญชีอื่นและแก้เนื้อหาเกมได้")) return;
    setSaving(true);
    setError("");
    try {
      const problem = await saveAccountAccess(person.id, role, classroom);
      if (problem) setError("บันทึกไม่ได้ กรุณาตรวจสิทธิ์และลองใหม่");
      else onSaved(role, classroom);
    } catch {
      setError("ติดต่อฐานข้อมูลไม่ได้ กรุณาลองใหม่");
    } finally { setSaving(false); }
  }

  return <form className={styles.accountEditor} onSubmit={save}>
    <label>บทบาท
      <select value={role} disabled={saving} onChange={e => setRole(e.target.value as Role)}>
        {roles.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
      </select>
    </label>
    {role !== "admin" && <label><span><School size={15} aria-hidden="true" /> ห้องเรียนที่กำหนด</span>
      <input list="managed-classrooms" placeholder="เช่น ม.4/1" maxLength={60} value={room} disabled={saving} onChange={e => setRoom(e.target.value)} />
      <datalist id="managed-classrooms">{classrooms.map(c => <option key={c} value={c} />)}</datalist>
      {person.classroom && <small>ห้องที่ผู้ใช้กรอก: {person.classroom}</small>}
    </label>}
    <button className={styles.primary} type="submit" disabled={!changed || saving}>{saving ? "กำลังบันทึก…" : "บันทึกสิทธิ์"}</button>
    {error && <p role="alert" className={styles.error}>{error}</p>}
  </form>;
}
