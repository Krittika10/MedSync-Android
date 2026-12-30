import { useEffect, useMemo, useState } from "react";
import {
  createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword,
  signOut, updateProfile
} from "firebase/auth";
import {
  get, onValue, push, ref, set, update, query, orderByChild, equalTo
} from "firebase/database";
import {
  Activity, CalendarDays, Check, ChevronRight, ClipboardList, HeartPulse,
  LogOut, Menu, Plus, ShieldCheck, Stethoscope, UserRound, Users, X
} from "lucide-react";
import { auth, db, firebaseConfigured } from "./firebase";

const fmt = (value) => value ? new Date(value).toLocaleDateString() : "—";
const statusClass = (s) => (s || "Pending").toLowerCase();

function AuthScreen() {
  const [mode, setMode] = useState("login");
  const [role, setRole] = useState("patient");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      if (mode === "register") {
        if (!name.trim()) throw new Error("Please enter your name.");
        if (role === "doctor" && !specialization.trim()) throw new Error("Please enter your specialization.");
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(credential.user, { displayName: name.trim() });
        const profileData = {
          uid: credential.user.uid, name: name.trim(), email: email.trim(),
          role, ...(role === "doctor" ? { specialization: specialization.trim() } : {}),
          createdAt: Date.now()
        };
        await set(ref(db, `Users/${credential.user.uid}`), profileData);
        if (role === "doctor") {
          await set(ref(db, `Doctors/${credential.user.uid}`), {
            uid: credential.user.uid, name: name.trim(), specialization: specialization.trim()
          });
        }
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) { setError(err.message || "Unable to continue. Please try again."); }
    finally { setBusy(false); }
  }

  return <main className="auth-wrap">
    <section className="auth-brand">
      <div className="brand-mark"><HeartPulse size={27}/></div>
      <span className="eyebrow">CARE, CONNECTED</span>
      <h1>Healthcare,<br/><em>thoughtfully</em> managed.</h1>
      <p>One secure space for appointments, care plans and the people who make care happen.</p>
      <div className="auth-note"><ShieldCheck size={17}/> Patient and clinician access</div>
    </section>
    <section className="auth-panel">
      <div className="panel-top"><span className="brand-name">pulsequill<span>.</span></span><span className="muted">Medical management</span></div>
      <div className="auth-card">
        <span className="eyebrow">{mode === "login" ? "WELCOME BACK" : "GET STARTED"}</span>
        <h2>{mode === "login" ? "Sign in to your space" : "Create your account"}</h2>
        <p className="muted">{mode === "login" ? "Enter your details to continue." : "Choose your account type to get started."}</p>
        {mode === "register" && <div className="role-switch">
          <button type="button" className={role === "patient" ? "selected" : ""} onClick={() => setRole("patient")}><UserRound size={16}/> Patient</button>
          <button type="button" className={role === "doctor" ? "selected" : ""} onClick={() => setRole("doctor")}><Stethoscope size={16}/> Doctor</button>
        </div>}
        <form onSubmit={submit} className="form-stack">
          {mode === "register" && <label>Full name<input value={name} onChange={e=>setName(e.target.value)} placeholder="Your name" required/></label>}
          <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required/></label>
          {mode === "register" && role === "doctor" && <label>Specialization<input value={specialization} onChange={e=>setSpecialization(e.target.value)} placeholder="e.g. General physician" required/></label>}
          <label>Password<input type="password" minLength="6" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters" required/></label>
          {error && <div className="error-box">{error}</div>}
          <button className="primary-btn" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"} <ChevronRight size={17}/></button>
        </form>
        <p className="switch-copy">{mode === "login" ? "New to PulseQuill?" : "Already have an account?"} <button onClick={()=>{setMode(mode==="login"?"register":"login");setError("");}}>{mode==="login"?"Create an account":"Sign in"}</button></p>
      </div>
      <p className="legal">By continuing, you agree to use this demo responsibly. Do not enter real patient information until production security and privacy controls have been reviewed.</p>
    </section>
  </main>;
}

function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("overview");
  const [showBooking, setShowBooking] = useState(false);
  const [doctors, setDoctors] = useState([]);
  const [booking, setBooking] = useState({ doctorId: "", doctorName: "", date: "", disease: "" });
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!auth) { setLoading(false); return; }
    return onAuthStateChanged(auth, async (current) => {
      setUser(current);
      if (!current) { setProfile(null); setLoading(false); return; }
      try {
        const snap = await get(ref(db, `Users/${current.uid}`));
        setProfile(snap.exists() ? snap.val() : null);
      } catch { setProfile(null); }
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!user || !profile) return;
    const doctorsUnsub = onValue(ref(db, "Doctors"), snap => {
      setDoctors(Object.entries(snap.val() || {}).map(([uid, value]) => ({ uid, ...value })));
    });
    const usersUnsub = isAdmin ? onValue(ref(db, "Users"), snap => {
      setUsers(Object.entries(snap.val() || {}).map(([uid, value]) => ({ uid, ...value })));
    }) : () => {};
    const appointmentQuery = isAdmin ? ref(db, "Appointments")
      : query(ref(db, "Appointments"), orderByChild(profile.role === "doctor" ? "doctorId" : "patientId"), equalTo(user.uid));
    const apptUnsub = onValue(appointmentQuery, snap => {
      const rows = Object.entries(snap.val() || {}).map(([id, value]) => ({ id, ...value }));
      setAppointments(rows.sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)));
    });
    return () => { doctorsUnsub(); usersUnsub(); apptUnsub(); };
  }, [user, profile]);

  const stats = useMemo(() => ({
    total: appointments.length,
    pending: appointments.filter(a => (a.status || "Pending").toLowerCase() === "pending").length,
    completed: appointments.filter(a => (a.status || "").toLowerCase() === "completed").length
  }), [appointments]);

  async function book(e) {
    e.preventDefault(); setNotice("");
    try {
      const doctor = doctors.find(d => d.uid === booking.doctorId);
      if (!doctor) throw new Error("Please choose a doctor.");
      const item = push(ref(db, "Appointments"));
      await set(item, {
        appointmentId: item.key, patientId: user.uid, patientName: profile.name,
        doctorId: doctor.uid, doctorName: doctor.name, date: booking.date,
        disease: booking.disease.trim(), status: "Pending", createdAt: Date.now()
      });
      setShowBooking(false); setBooking({ doctorId: "", doctorName: "", date: "", disease: "" });
      setNotice("Appointment request submitted.");
    } catch (e) { setNotice(e.message || "Could not submit appointment."); }
  }

  async function changeStatus(id, status) {
    try {
      await update(ref(db, `Appointments/${id}`), { status, updatedAt: Date.now() });
      setNotice(`Appointment marked ${status.toLowerCase()}.`);
    } catch (e) { setNotice(e.message || "Update failed."); }
  }

  async function saveTreatment(id, fields) {
    try {
      await update(ref(db, `Appointments/${id}`), { ...fields, status: "Completed", updatedAt: Date.now() });
      setNotice("Treatment record saved.");
    } catch (e) { setNotice(e.message || "Could not save treatment."); }
  }

  if (!firebaseConfigured) return <div className="setup-screen"><div className="setup-card"><div className="brand-mark"><HeartPulse/></div><span className="eyebrow">PULSEQUILL WEB SETUP</span><h1>Connect your Firebase project</h1><p>Create <code>web/.env.local</code> using <code>web/.env.example</code>, then add your Firebase Web App configuration. Setup instructions are in <code>web/README.md</code>.</p></div></div>;
  if (loading) return <div className="loading">Loading PulseQuill…</div>;
  if (!user) return <AuthScreen/>;
  if (!profile) return <div className="setup-screen"><div className="setup-card"><h2>Profile not found</h2><p>Your account is signed in, but there is no matching <code>Users/{user.uid}</code> record. Contact the system administrator.</p><button className="primary-btn" onClick={()=>signOut(auth)}>Sign out</button></div></div>;

  const isAdmin = profile.role === "admin";
  const isDoctor = profile.role === "doctor";
  const nav = [
    { id:"overview", label:"Overview", icon:Activity },
    ...(profile.role === "patient" ? [{id:"appointments",label:"My appointments",icon:CalendarDays},{id:"records",label:"Care history",icon:ClipboardList}] : []),
    ...(isDoctor ? [{id:"appointments",label:"Appointments",icon:CalendarDays},{id:"records",label:"Patient records",icon:ClipboardList}] : []),
    ...(isAdmin ? [{id:"appointments",label:"All appointments",icon:CalendarDays},{id:"people",label:"People",icon:Users}] : [])
  ];

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="side-brand"><div className="brand-mark small"><HeartPulse size={20}/></div><span>pulsequill<span>.</span></span></div>
      <div className="side-label">WORKSPACE</div>
      <nav>{nav.map(n=><button key={n.id} className={view===n.id?"active":""} onClick={()=>setView(n.id)}><n.icon size={18}/>{n.label}</button>)}</nav>
      <div className="sidebar-bottom"><div className="avatar">{(profile.name||"U").slice(0,1).toUpperCase()}</div><div className="user-mini"><strong>{profile.name}</strong><span>{profile.role}</span></div><button className="icon-btn" title="Sign out" onClick={()=>signOut(auth)}><LogOut size={17}/></button></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div><span className="eyebrow">PULSEQUILL / {view.toUpperCase()}</span><h1>{view==="overview"?"Your care, at a glance":view==="appointments"?"Appointments":view==="records"?"Care records":"People directory"}</h1></div><div className="top-user"><span className="online-dot"/> {profile.name}</div></header>
      {notice && <div className="notice"><Check size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={15}/></button></div>}
      {view==="overview" && <>
        <section className="welcome-card"><div><span className="eyebrow light">YOUR HEALTHSPACE</span><h2>Hello, {profile.name?.split(" ")[0]}.</h2><p>{isDoctor?"Here is the latest activity from your practice.":isAdmin?"Here is your platform activity overview.":"A clearer view of your appointments and care journey."}</p></div><div className="welcome-icon"><HeartPulse size={46}/></div></section>
        <section className="stat-grid">
          <Stat icon={CalendarDays} label="Total appointments" value={stats.total}/>
          <Stat icon={Activity} label="Pending requests" value={stats.pending}/>
          <Stat icon={Check} label="Completed visits" value={stats.completed}/>
        </section>
        <div className="section-heading"><div><span className="eyebrow">LATEST ACTIVITY</span><h2>Recent appointments</h2></div>{profile.role==="patient"&&<button className="primary-btn compact" onClick={()=>setShowBooking(true)}><Plus size={16}/> Book appointment</button>}</div>
        <AppointmentList rows={appointments.slice(0,5)} isDoctor={isDoctor} isAdmin={isAdmin} onStatus={changeStatus} onSave={saveTreatment}/>
      </>}
      {view==="appointments" && <><div className="section-heading"><div><span className="eyebrow">SCHEDULE</span><h2>{appointments.length} appointment(s)</h2></div>{profile.role==="patient"&&<button className="primary-btn compact" onClick={()=>setShowBooking(true)}><Plus size={16}/> Book appointment</button>}</div><AppointmentList rows={appointments} isDoctor={isDoctor} isAdmin={isAdmin} onStatus={changeStatus} onSave={saveTreatment}/></>}
      {view==="records" && <><div className="section-heading"><div><span className="eyebrow">MEDICAL HISTORY</span><h2>{appointments.filter(a=>a.status==="Completed").length} completed visit(s)</h2></div></div><AppointmentList rows={appointments.filter(a=>a.status==="Completed")} isDoctor={false} isAdmin={false} onStatus={changeStatus} onSave={saveTreatment}/></>}
      {view==="people" && <section className="table-card"><div className="table-head"><strong>Registered accounts</strong><span>{users.length} total</span></div>{users.map(p=><div className="person-row" key={p.uid}><div className="avatar">{(p.name||"U")[0]}</div><div className="person-info"><strong>{p.name}</strong><span>{p.email}</span></div><span className="role-pill">{p.role}</span></div>)}</section>}
    </main>
    {showBooking && <div className="modal-backdrop" onClick={()=>setShowBooking(false)}><form className="modal" onSubmit={book} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setShowBooking(false)}><X/></button><span className="eyebrow">NEW REQUEST</span><h2>Book an appointment</h2><label>Choose doctor<select required value={booking.doctorId} onChange={e=>setBooking({...booking,doctorId:e.target.value})}><option value="">Select a doctor</option>{doctors.map(d=><option value={d.uid} key={d.uid}>{d.name} · {d.specialization||"Doctor"}</option>)}</select></label><label>Date<input type="date" required min={new Date().toISOString().slice(0,10)} value={booking.date} onChange={e=>setBooking({...booking,date:e.target.value})}/></label><label>Reason for visit<textarea required rows="3" value={booking.disease} onChange={e=>setBooking({...booking,disease:e.target.value})} placeholder="Briefly describe what you need help with"/></label><button className="primary-btn">Submit appointment request <ChevronRight size={17}/></button></form></div>}
  </div>;
}

function Stat({icon:Icon,label,value}) { return <div className="stat-card"><div className="stat-icon"><Icon size={19}/></div><span>{label}</span><strong>{value}</strong></div>; }

function AppointmentList({rows,isDoctor,isAdmin,onStatus,onSave}) {
  if (!rows.length) return <div className="empty-state"><CalendarDays size={28}/><strong>No appointments yet</strong><span>New requests and visits will appear here.</span></div>;
  return <div className="appointment-list">{rows.map(a=><article className="appointment-card" key={a.id}><div className="appointment-date"><CalendarDays size={17}/><strong>{fmt(a.date)}</strong></div><div className="appointment-details"><strong>{isDoctor||isAdmin ? a.patientName||"Patient" : a.doctorName||"Doctor"}</strong><span>{a.disease||"General consultation"}</span><small>{isDoctor||isAdmin ? "Patient visit" : "Doctor appointment"}</small></div><span className={`status ${statusClass(a.status)}`}>{a.status||"Pending"}</span>{isDoctor && (a.status==="Pending"||!a.status) && <div className="actions"><button className="soft-btn" onClick={()=>onStatus(a.id,"Accepted")}>Accept</button><button className="reject-btn" onClick={()=>onStatus(a.id,"Rejected")}>Decline</button></div>}{isDoctor && a.status==="Accepted" && <TreatmentForm onSave={fields=>onSave(a.id,fields)}/>}</article>)}</div>;
}

function TreatmentForm({onSave}) {
  const [open,setOpen]=useState(false);
  const [fields,setFields]=useState({disease:"",prescription:"",progress:"",billAmount:""});
  return <div className="treatment-inline">{!open?<button className="soft-btn" onClick={()=>setOpen(true)}>Complete visit</button>:<div className="treatment-fields">{Object.keys(fields).map(k=><input key={k} placeholder={k==="billAmount"?"Bill amount (INR)":k[0].toUpperCase()+k.slice(1)} value={fields[k]} onChange={e=>setFields({...fields,[k]:e.target.value})} required/>)}<button className="primary-btn compact" onClick={()=>onSave(fields)}>Save record</button></div>}</div>;
}

export default App;