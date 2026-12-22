import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import course from "./course-index.json";
import {WEEK_FOUR_TITLE, courseSourceLabel, normalizeWeekFourTitle} from "./week-four-title.js";
import "./styles.css";
import "./workspace.css";
import "./institutional.css";
import "./ui-refinement.css";
import "./pitch-design.css";
import "./release-design.css";
import "./home-and-footer.css";
const loadSimulation = () => import("./Simulation.jsx");
const loadOptimization = () => import("./Optimization.jsx");
const loadAcademic = () => import("./Academic.jsx");
const loadWeek2Budgets = () => import("./Week2Budgets.jsx");
const loadPremiumDesigner = () => import("./PremiumDesigner.jsx");
const loadBusLab = () => import("./BusLab.jsx");
const loadMissionLab = () => import("./MissionLab.jsx");
const loadSection3Reference = () => import("./Section3Dashboard.jsx");
const loadWeek2Assembly = () => import("./Week2Assembly.jsx");
const loadReadiness = () => import("./Readiness.jsx");
const loadIntegrationLab = () => import("./IntegrationLab.jsx");
const loadOperationalTwin = () => import("./OperationalTwin.jsx");
const loadGuidedTour = () => import("./GuidedTour.jsx");
const loadWeek2Orbit = () => import("./Week2Orbit.jsx");
const loadKnowledgeBase = () => import("./KnowledgeBase.jsx");
const Simulation = lazy(loadSimulation);
const Optimization = lazy(loadOptimization);
const Academic = lazy(() => loadAcademic());
const Glossary = lazy(() => loadAcademic().then(m=>({default:m.Glossary})));
const Payload = lazy(() => loadAcademic().then(m=>({default:m.Payload})));
const AcademicTooltips = lazy(() => loadAcademic().then(m=>({default:m.AcademicTooltips})));
const Week2Budgets = lazy(loadWeek2Budgets);
const PremiumDesigner = lazy(loadPremiumDesigner);
const BusLab = lazy(loadBusLab);
const MissionLab = lazy(loadMissionLab);
const Section3Reference = lazy(loadSection3Reference);
const Week2Assembly = lazy(loadWeek2Assembly);
const Readiness = lazy(loadReadiness);
const IntegrationLab = lazy(loadIntegrationLab);
const OperationalTwin = lazy(loadOperationalTwin);
const GuidedTour = lazy(loadGuidedTour);
const Week2Orbit = lazy(loadWeek2Orbit);
const KnowledgeBase = lazy(loadKnowledgeBase);
const weekPrefetchers = {
  1: loadSimulation,
  2: loadPremiumDesigner,
  3: loadBusLab,
  4: loadMissionLab,
  5: loadIntegrationLab,
  tour: loadGuidedTour,
  kb: loadKnowledgeBase,
};
const prefetched = new Set();
function prefetchWorkspace(key) {
  const fn = weekPrefetchers[key];
  if (!fn || prefetched.has(key)) return;
  prefetched.add(key);
  fn().catch(() => prefetched.delete(key));
}

const weeks = course.weeks;
const symbols = {
  home: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.4" />
      <rect x="14" y="3" width="7" height="7" rx="1.4" />
      <rect x="3" y="14" width="7" height="7" rx="1.4" />
      <rect x="14" y="14" width="7" height="7" rx="1.4" />
    </>
  ),
  orbit: (
    <>
      <circle cx="12" cy="12" r="4" />
      <ellipse cx="12" cy="12" rx="11" ry="6" transform="rotate(-42 12 12)" />
      <circle cx="19" cy="5" r="2" fill="currentColor" stroke="none" />
    </>
  ),
  cube: (
    <>
      <path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10" />
    </>
  ),
  bus: (
    <>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <path d="M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4" />
      <path d="m10 14 4-4" />
    </>
  ),
  radio: (
    <>
      <circle cx="12" cy="12" r="2" />
      <path d="M8 8a5.7 5.7 0 0 0 0 8m8-8a5.7 5.7 0 0 1 0 8M5 5a10 10 0 0 0 0 14m14-14a10 10 0 0 1 0 14M12 14v8" />
    </>
  ),
  verify: (
    <>
      <path d="m12 2 8 3v7c0 5-5 8-8 10-3-2-8-5-8-10V5z" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  book: (
    <>
      <path d="M12 6C9 3 5 3 2 4v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-3-1-7-1-10 2v15" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 5 5" />
    </>
  ),
  arrow: (
    <>
      <path d="M4 12h16m-6-6 6 6-6 6" />
    </>
  ),
  back: (
    <>
      <path d="M20 12H4m6 6-6-6 6-6" />
    </>
  ),
  menu: (
    <>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </>
  ),
  close: (
    <>
      <path d="m5 5 14 14M19 5 5 19" />
    </>
  ),
  check: (
    <>
      <path d="m4 12 5 5L20 6" />
    </>
  ),
  download: (
    <>
      <path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4" />
    </>
  ),
  file: (
    <>
      <path d="M5 2h9l5 5v15H5zM14 2v6h5M8 12h8m-8 4h8" />
    </>
  ),
  reset: (
    <>
      <path d="M3 11a9 9 0 1 1 2 7M3 4v7h7" />
    </>
  ),
  launch: (
    <>
      <path d="M7 17 17 7M9 7h8v8M13 3h8v8M3 13v8h8" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="4" ry="9" />
      <path d="M3 12h18" />
    </>
  ),
  play: (
    <>
      <polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none" />
    </>
  ),
};
const glyphs = ["orbit", "cube", "bus", "radio", "verify"];
const weekHeroImages = [
  "orbit-dynamics",
  "engineering-budgets",
  "spacecraft-bus",
  "payload-comms-obsw",
  "integration-verification",
 ];
const landingHeroImage = "digital-twin";
const asset = (path) => `${import.meta.env.BASE_URL}${path}`;
const widths = [480, 768, 1280];
function Artwork({ name, sizes, priority = false, className }) {
  return <img className={className} src={asset(`images/cards/${name}-768.webp`)}
    srcSet={widths.map(w => `${asset(`images/cards/${name}-${w}.webp`)} ${w}w`).join(", ")}
    sizes={sizes} alt="" aria-hidden="true" draggable="false"
    loading={priority ? "eager" : "lazy"} decoding={priority ? "sync" : "async"} fetchPriority={priority ? "high" : "auto"} />;
}

function LandingHero({ heading }) {
  function openModules() {
    const target = document.getElementById("course-sections-heading");
    target?.focus({preventScroll: true});
    target?.scrollIntoView({block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
  }
  return (
    <section className="landing-hero" aria-labelledby="home-heading">
      <div className="landing-hero-visual">
        <Artwork className="landing-hero-art" name={landingHeroImage} sizes="(max-width: 820px) 100vw, (max-width: 1650px) 76vw, 1280px" priority />
      </div>
      <div className="landing-hero-light" aria-hidden="true" />
      <div className="landing-copy">
        <div className="kicker"><span className="eyebrow-line"/>NCGSA · Institute of Space Technology</div>
        <h1 id="home-heading" tabIndex={-1} ref={heading}>{course.title}</h1>
        <p className="mission-subtitle">1U optical Earth observation CubeSat</p>
        <p className="philosophy">{course.philosophy}</p>
        <div className="landing-hero-actions">
          <a className="landing-demo-link" href="#tour" onMouseEnter={() => prefetchWorkspace("tour")} onFocus={() => prefetchWorkspace("tour")}><Icon name="play" size={14}/> Play live mission</a>
          <button className="landing-module-link" type="button" onClick={openModules}>Explore the modules</button>
          <a href="#week-1/orbital-simulation" onMouseEnter={() => prefetchWorkspace(1)} onFocus={() => prefetchWorkspace(1)}>Open orbital simulator <Icon name="orbit" size={19}/></a>
        </div>
        <dl className="landing-hero-metrics" aria-label="Laboratory snapshot">
          <div><dt>Spacecraft</dt><dd>1U Optical CubeSat</dd></div>
          <div><dt>Modules</dt><dd>5 Coupled Stages</dd></div>
          <div><dt>Cadence</dt><dd>1 s · 86,401 / 24 h</dd></div>
          <div><dt>Verification</dt><dd>198 Tests Passing</dd></div>
        </dl>
      </div>
    </section>
  );
}
// Keep the full text and search index off the initial route. Cache successful requests
// for the session, but allow retry after transient network failure.
const resourceCache = new Map();
function loadJSON(path) {
  if (!resourceCache.has(path)) {
    const pending = fetch(asset(path)).then(r => {
      if (!r.ok) throw new Error(`Unable to load resource (${r.status})`);
      return r.json();
    }).catch(e => { resourceCache.delete(path); throw e; });
    resourceCache.set(path, pending);
  }
  return resourceCache.get(path);
}
class SimulationBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: false }; }
  static getDerivedStateFromError() { return { error: true }; }
  render() { return this.state.error ? <div className="loading-panel" role="alert">Unable to load this workspace. <button onClick={() => location.reload()}>Reload page</button></div> : this.props.children; }
}
function Icon({ name, size = 22, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {symbols[name] || symbols.file}
    </svg>
  );
}
function route() {
  const h = location.hash.slice(1).split("?")[0];
  if (h === "workspace") return "home";
  if (h === "task-01") return "week-1/orbital-simulation";
  if (h === "week-1") return sourceFromHash() ? "week-1/lecture" : "week-1/orbital-simulation";
  if (h === "week-3") {
    const source = weeks[2].sources.find(s => s.id === sourceFromHash());
    return source ? sourceLink(weeks[2],source).slice(1).split("?")[0] : "week-3/bus";
  }
  if (h === "week-4") return sourceFromHash() ? "week-4/materials" : "week-4/mission";
  if (h === "week-5") return sourceFromHash() ? "week-5/materials" : "week-5/integration";
  return [
    "home","tour","knowledge-base",
    "week-1/references",
    "week-1/lecture",
    "week-1/optimization",
    "week-1/mathematics",
    "week-1/payload",
    "week-1/glossary",
    "week-1/knowledge-base",
    "week-1/task",
    "week-1/orbital-simulation",
    "week-2/components",
    "week-2/assembly",
    "week-2/reference-budgets",
    "week-2/reference-assembly",
    "week-2/orbit",
    "week-2/readiness",
    "week-2/knowledge-base",
    "week-2/lecture",
    "week-2/references",
    "week-2/task",
    "week-3/bus","week-3/reference-lab","week-3/knowledge-base","week-3/lecture","week-3/references","week-3/task",
    "week-4/mission","week-4/knowledge-base","week-4/materials","week-4/task","week-4/lecture","week-4/references",
    "week-5/integration","week-5/operational-twin","week-5/knowledge-base","week-5/materials","week-5/task","week-5/lecture","week-5/references",
    "resources",
    ...weeks.map((w) => `week-${w.number}`),
  ].includes(h)
    ? h
    : "home";
}
function sourceFromHash() {
  return new URLSearchParams(location.hash.split("?")[1] || "").get("source") || "";
}
function demoFromHash() {
  if(route()!=="week-4/mission")return null;
  const demo=new URLSearchParams(location.hash.split("?")[1]||"").get("demo");
  return demo==="delivery"||demo==="priority"?demo:null;
}
function sourceLink(w, s) {
  const folder=s.path.split("/")[1];
  const base = !w ? "resources" : w.number > 3 ? `week-${w.number}` : `week-${w.number}/${folder === "01_Preclass_References" ? "references" : folder === "02_Task_At_Briefing" ? "task" : "lecture"}`;
  return `#${base}?source=${encodeURIComponent(s.id)}`;
}
function loadProgress() {
  try {
    return [...new Set(JSON.parse(
      localStorage.getItem("ncdtl-react-progress") || "[]",
    ).filter((n) => weeks.some((w) => w.number === n)))];
  } catch {
    return [];
  }
}
const resourceURL = (s) =>
  `${import.meta.env.BASE_URL}resources/${s.path.split("/").map(encodeURIComponent).join("/")}`;
function ModuleNavigation({tabs, selected, week}) {
  const studio = tabs.filter(t => !t.folder && t.id !== "glossary" && t.id !== "payload");
  const study = tabs.filter(t => !studio.includes(t));
  const studyActive = study.some(t => t.id === selected.id);
  return <div className="module-navigation-layout"><nav className="module-tabs pitch-module-tabs" data-week={week} data-workspaces={studio.length>1?"multiple":"single"} aria-label={`Week ${week} sections`}>
    <div className="pitch-tab-strip">{studio.map(t => <a key={t.id} href={t.href} className={selected.id===t.id?"current":""} aria-current={selected.id===t.id?"page":undefined}><Icon name={t.icon||"file"} size={16}/><span>{t.label}</span></a>)}</div>
    {studio.length>1&&<label className="pitch-workspace-select"><span>Workspace</span><select aria-label="Module workspace" value={studio.includes(selected)?selected.id:""} onChange={e=>{const target=studio.find(t=>t.id===e.target.value);if(target)location.hash=target.href.slice(1);}}>
      <option value="" disabled>Choose workspace</option>{studio.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}
    </select></label>}
    <label className={`pitch-study-select ${studyActive?"current":""}`}><Icon name="book" size={17}/><select aria-label="Study materials and assignment" value={studyActive?selected.id:""} onChange={e=>{const target=study.find(t=>t.id===e.target.value);if(target)location.hash=target.href.slice(1)}}><option value="" disabled>Study &amp; task</option>{study.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
  </nav></div>;
}
const presentationViews = [
  ["week-1/optimization", "Orbit optimization"],
  ["week-1/orbital-simulation", "Orbital simulation"],
  ["week-2/components", "Spacecraft designer"],
  ["week-2/orbit", "Orbit & IST evidence"],
  ["week-2/readiness", "Engineering readiness"],
  ["week-3/bus", "Spacecraft bus simulator"],
  ["week-3/reference-lab", "D05 bus reference lab"],
  ["week-4/mission", WEEK_FOUR_TITLE],
  ["week-5/integration", "Integration and verification"],
  ["week-5/operational-twin", "Operational twin & live HIL"],
];

function App() {
  const [view, setView] = useState(route),
    [sourceId, setSourceId] = useState(sourceFromHash),
    [done, setDone] = useState(loadProgress),
    [drawer, setDrawer] = useState(false),
    [search, setSearch] = useState(""),
    [openSearch, setOpenSearch] = useState(false);
  const [presentation,setPresentation]=useState(()=>Boolean(demoFromHash()));
  const [demo,setDemo]=useState(demoFromHash);
  const heading = useRef(null);
  const presentationTrigger=useRef(null);
  const presentationSelect=useRef(null);
  const searchTrigger = useRef(null);
  const drawerTrigger = useRef(null);
  const closeSearch = () => { setOpenSearch(false); searchTrigger.current?.focus(); };
  const closeDrawer = () => { setDrawer(false); drawerTrigger.current?.focus(); };
  const [moduleRoute, subsection] = view.split("/");
  const active = Number(moduleRoute.split("-")[1]) || 0;
  const presentationView = view === "week-2" || view === "week-2/assembly" ? "week-2/components" : view;
  const canPresent = presentationViews.some(([route]) => route === presentationView);
  const isPresenting = presentation && canPresent;
  const exitPresentation=()=>{
    if(demoFromHash())history.replaceState(null,"","#week-4/mission");
    setPresentation(false);
    window.scrollTo(0,0);
  };
  useEffect(() => {
    if (!canPresent) setPresentation(false);
  }, [canPresent]);
  useEffect(() => {
    if (!isPresenting) return;
    const exitOnEscape = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      exitPresentation();
      requestAnimationFrame(() => presentationTrigger.current?.focus());
    };
    window.addEventListener("keydown", exitOnEscape);
    return () => window.removeEventListener("keydown", exitOnEscape);
  }, [isPresenting]);
  const [optimizationStudy, setOptimizationStudy] = useState(null);
  const [week2Selection, setWeek2Selection] = useState(null);
  useEffect(() => setWeek2Selection(null), [optimizationStudy?.selected, optimizationStudy?.result?.inputs]);
  const loadSession = () => {
    try { return JSON.parse(localStorage.getItem("ncdtl-session-v1") || "{}") || {}; } catch { return {}; }
  };
  const [savedSession] = useState(loadSession);
  const [week2Configuration,setWeek2Configuration] = useState(undefined);
  const [premiumConfiguration,setPremiumConfiguration] = useState(() => savedSession.premiumConfiguration || {});
  const [twinEvidence,setTwinEvidence] = useState(() => savedSession.twinEvidence || {});
  const busSession=useRef(null);
  const missionSession=useRef(null);
  const [simulationConfig, setSimulationConfig] = useState(() => savedSession.simulationConfig ?? null);
  useEffect(() => {
    try {
      localStorage.setItem("ncdtl-session-v1", JSON.stringify({
        simulationConfig,
        premiumConfiguration,
        twinEvidence,
      }));
    } catch {}
  }, [simulationConfig, premiumConfiguration, twinEvidence]);
  const [candidateNotice, setCandidateNotice] = useState("");
  const applyCandidate = (values, notice) => {
    setSimulationConfig(previous => ({...previous, ...values}));
    setCandidateNotice(notice);
    location.hash = "week-1/orbital-simulation";
  };
  const legacyOpticsNote = <div className="candidate-notice" role="note"><span>Within the default 400–800 km search range, the standard XCAM C3D lens cannot achieve 40 m ground sampling distance (GSD) at nadir. The study uses a provisional 450 m nadir GSD limit.</span> <a href="#week-2/components">Inspect 1U hardware</a></div>;
  const weekOneTabs = [
    { id: "orbital-simulation", label: "Orbital simulation", href: "#week-1/orbital-simulation", hint: "Explore your orbit", icon: "orbit" },
    { id: "optimization", label: "Orbit optimization", href: "#week-1/optimization", hint: "Design & compare", icon: "bus" },
    { id: "mathematics", label: "Orbital mathematics", href: "#week-1/mathematics", icon: "orbit" },
    { id: "payload", label: "Payload specifications", href: "#week-1/payload", icon: "cube" },
    { id: "glossary", label: "Glossary", href: "#week-1/glossary", icon: "book" },
    { id: "knowledge-base", label: "Knowledge base", href: "#week-1/knowledge-base", icon: "book" },
    { id: "lecture", label: "Lecture", href: "#week-1/lecture", folder: "03_Lecture_Study_Copy", icon: "book" },
    { id: "references", label: "Reference materials", href: "#week-1/references", folder: "01_Preclass_References" },
    { id: "task", label: "Task 01", href: "#week-1/task", folder: "02_Task_At_Briefing" },
  ];
  const selectedTab = weekOneTabs.find(t => t.id === (subsection || "lecture"));
  const weekTwoTabs = [
    {id:"components",label:"Spacecraft designer",href:"#week-2/components",icon:"cube"},
    {id:"reference-budgets",label:"D05 reference budgets",href:"#week-2/reference-budgets",icon:"bus"},
    {id:"reference-assembly",label:"1U reference assembly",href:"#week-2/reference-assembly",icon:"cube"},
    {id:"orbit",label:"Orbit & IST evidence",href:"#week-2/orbit",icon:"orbit"},
    {id:"readiness",label:"Engineering readiness",href:"#week-2/readiness",icon:"verify"},
    {id:"knowledge-base",label:"Knowledge base",href:"#week-2/knowledge-base",icon:"book"},
    {id:"lecture",label:"Lecture",href:"#week-2/lecture",folder:"03_Lecture_Study_Copy",icon:"book"},
    {id:"references",label:"Reference materials",href:"#week-2/references",folder:"01_Preclass_References",icon:"book"},
    {id:"task",label:"Task 02",href:"#week-2/task",folder:"02_Task_At_Briefing",icon:"file"},
  ];
  const weekTwoSelectedTab=weekTwoTabs.find(t=>t.id===(subsection==="assembly"?"components":subsection||"components"))||weekTwoTabs[0];
  const weekThreeTabs=[
    {id:"bus",label:"Bus simulator",href:"#week-3/bus",icon:"bus"},
    {id:"reference-lab",label:"D05 bus reference lab",href:"#week-3/reference-lab",icon:"verify"},
    {id:"knowledge-base",label:"Knowledge base",href:"#week-3/knowledge-base",icon:"book"},
    ...weekTwoTabs.filter(t=>t.folder).map(t=>({...t,href:`#week-3/${t.id}`,label:t.id==="task"?"Task 03":t.label}))
  ];
  const weekThreeSelectedTab=weekThreeTabs.find(t=>t.id===subsection)||weekThreeTabs[0];
  const weekFourTabs=[
    {id:"mission",label:WEEK_FOUR_TITLE,href:"#week-4/mission",icon:"orbit"},
    {id:"knowledge-base",label:"Knowledge base",href:"#week-4/knowledge-base",icon:"book"},
    {id:"materials",label:"All study materials",href:"#week-4/materials",folder:"*"},
    ...weekTwoTabs.filter(t=>t.folder).map(t=>({...t,href:`#week-4/${t.id}`,label:t.id==="task"?"Task 04":t.label}))
  ];
  const weekFourSelectedTab=weekFourTabs.find(t=>t.id===subsection)||weekFourTabs[0];
  const weekFiveTabs=[
    {id:"integration",label:"Integration and verification",href:"#week-5/integration",icon:"verify"},
    {id:"operational-twin",label:"Operational twin & HIL",href:"#week-5/operational-twin",icon:"radio"},
    {id:"knowledge-base",label:"Knowledge base",href:"#week-5/knowledge-base",icon:"book"},
    {id:"materials",label:"All study materials",href:"#week-5/materials",folder:"*"},
    ...weekTwoTabs.filter(t=>t.folder).map(t=>({...t,href:`#week-5/${t.id}`,label:t.id==="task"?"Task 05":t.label}))
  ];
  const weekFiveSelectedTab=weekFiveTabs.find(t=>t.id===subsection)||weekFiveTabs[0];
  const week = weeks.find((w) => w.number === active);
  const pct = Math.round((done.length / weeks.length) * 100);
  useEffect(() => {
    const fn = () => {
      let r = route();
      if (location.hash && r === "home" && location.hash.split("?")[0] !== "#home")
        history.replaceState(null, "", "#home");
      if (location.hash === "#task-01") history.replaceState(null, "", "#week-1/orbital-simulation");
      if (location.hash.split("?")[0] === "#week-1") history.replaceState(null, "", `#${r}${location.hash.includes("?") ? "?" + location.hash.split("?")[1] : ""}`);
      setView(r);
      const requestedDemo=demoFromHash();
      setDemo(requestedDemo);
      if(requestedDemo)setPresentation(true);
      setSourceId(sourceFromHash());
      setDrawer(false);
      setOpenSearch(false);
    };
    window.addEventListener("hashchange", fn);
    fn();
    return () => window.removeEventListener("hashchange", fn);
  }, []);
  useEffect(() => {
    document.title = `${view === "home" ? "NCGSA CubeSat Digital Twin Laboratory" : view === "resources" ? "Course resources" : week?.title || "Overview"} | NCDTL`;
    const target = presentationSelect.current ?? heading.current;
    target?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    if (sourceId) {
      const item = document.getElementById(sourceId);
      if (item) { item.open = true; item.scrollIntoView({block:"start"}); item.querySelector("summary")?.focus({preventScroll:true}); }
    }
  }, [view, sourceId]);
  useEffect(() => {
    try {
      localStorage.setItem("ncdtl-react-progress", JSON.stringify(done));
    } catch {}
  }, [done]);
  useEffect(() => {
    const fn = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpenSearch(o => {
          if (o) { searchTrigger.current?.focus(); return false; }
          return true;
        });
        return;
      }
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = document.activeElement?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT" && !document.activeElement?.isContentEditable) {
          e.preventDefault();
          setOpenSearch(true);
          return;
        }
      }
      if (e.key === "Escape") {
        if (drawer) closeDrawer();
        if (openSearch) closeSearch();
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [drawer, openSearch]);
  useEffect(() => {
    if (view !== "home") return;
    const schedule = window.requestIdleCallback || (cb => setTimeout(cb, 1200));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const id = schedule(() => prefetchWorkspace(1));
    return () => cancel(id);
  }, [view]);
  const toggle = (n) =>
    setDone((old) =>
      old.includes(n) ? old.filter((v) => v !== n) : [...old, n],
    );
  const q = search.trim().toLowerCase();
  const [searchIndex, setSearchIndex] = useState(null);
  const [searchError, setSearchError] = useState(false);
  const [searchRetry, setSearchRetry] = useState(0);
  useEffect(() => {
    if (!openSearch || !q || searchIndex) return;
    let live = true;
    setSearchError(false);
    loadJSON("course-content/search-index.json").then(data => { if (live) setSearchIndex(data); }, () => { if (live) setSearchError(true); });
    return () => { live = false; };
  }, [openSearch, Boolean(q), searchIndex, searchRetry]);
  const results = useMemo(() => {
    if (!q || !searchIndex) return [];
    const match = s => normalizeWeekFourTitle(`${courseSourceLabel(s.name)} ${searchIndex[s.id] || ""}`).toLowerCase().includes(q);
    return [{w:null,title:"Course resources",m:course.shared.filter(match)}, ...weeks.map(w=>({w,title:w.title,m:w.sources.filter(match)}))].filter(({title,m})=>title.toLowerCase().includes(q)||m.length);
  }, [q, searchIndex]);
  const resultCount = results.reduce((total,r)=>total+Math.max(1,r.m.length),0);


  return (
    <>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Skip to content
      </a>
      <div className={`app-shell ${view === "home" ? "landing-shell" : view === "tour" ? "tour-shell" : "workspace-shell"} ${canPresent ? "live-workspace" : ""} ${isPresenting ? "presentation-mode" : ""}`}>
        <header className="topbar global-header">
          <div className="header-inner">
            <button ref={drawerTrigger} className="icon-button mobile-menu" aria-controls="course-rail" aria-expanded={drawer} aria-label="Toggle course navigation" onClick={() => setDrawer(!drawer)}><Icon name="menu" /></button>
            <a className="brand" href="#home" aria-label="NCDTL home">
              <span className="brand-mark"><Icon name="cube" size={27}/></span>
              <span><b>NCDTL<span className="brand-dot">.</span></b><small>CUBESAT DIGITAL TWIN LABORATORY</small></span>
            </a>
            <nav className="header-nav" aria-label="Primary navigation">
              <a href="#home" className={view === "home" ? "current" : ""} aria-current={view === "home" ? "page" : undefined}>Overview</a>
              <a href="#tour" onMouseEnter={() => prefetchWorkspace("tour")} onFocus={() => prefetchWorkspace("tour")} className={view === "tour" ? "current" : ""} aria-current={view === "tour" ? "page" : undefined}>Live mission</a>
              <a href="#resources" className={view === "resources" ? "current" : ""} aria-current={view === "resources" ? "page" : undefined}>Course resources</a>
              <a href="#knowledge-base" onMouseEnter={() => prefetchWorkspace("kb")} onFocus={() => prefetchWorkspace("kb")} className={view === "knowledge-base" ? "current" : ""} aria-current={view === "knowledge-base" ? "page" : undefined}>Knowledge base</a>
            </nav>
            <div className="top-right">
              <button ref={searchTrigger} className="search-btn" aria-controls="course-search" aria-label="Search course (Ctrl+K)" title="Search course (Ctrl+K or /)" onClick={() => setOpenSearch(!openSearch)} aria-expanded={openSearch}><Icon name="search" size={19}/><span>Search course</span><kbd className="search-kbd" aria-hidden="true">Ctrl K</kbd></button>
              {week && <span className="header-active-module" aria-label={`Active module ${week.code}`}>{week.code}</span>}
              <div className="progress-pill" aria-label={`${done.length} of ${weeks.length} weeks complete`}><span className="header-progress-ring" style={{"--percent":`${pct}%`}} aria-hidden="true"/><span>{done.length}/{weeks.length}<span className="progress-word"> complete</span></span></div>
            </div>
          </div>
        </header>
        <aside id="course-rail" className={`sidebar ${drawer ? "open" : ""}`} aria-label="Course navigation">
          <div className="rail-mobile-links">
            <a className={`rail-item ${view === "home" ? "selected" : ""}`} href="#home" onClick={() => setDrawer(false)}><Icon name="home"/>Overview</a>
            <a className={`rail-item ${view === "tour" ? "selected" : ""}`} href="#tour" onClick={() => setDrawer(false)}><Icon name="play" size={15}/>Live mission</a>
            <a className={`rail-item ${view === "resources" ? "selected" : ""}`} href="#resources" onClick={() => setDrawer(false)}><Icon name="book"/>Course resources</a>
            <a className={`rail-item ${view === "knowledge-base" ? "selected" : ""}`} href="#knowledge-base" onClick={() => setDrawer(false)}><Icon name="book"/>Knowledge base</a>
          </div>
          <div className="rail-label rail-spaced">COURSE MODULES</div>
          {weeks.map((w, i) => (
            <a
              key={w.code}
              href={w.number === 1 ? "#week-1/orbital-simulation" : `#week-${w.number}`}
              onClick={() => setDrawer(false)}
              onMouseEnter={() => prefetchWorkspace(w.number)}
              onFocus={() => prefetchWorkspace(w.number)}
              className={`rail-item week-rail ${active === w.number ? "selected" : ""}`}
              aria-current={active === w.number ? "page" : undefined}
            >
              <span className="rail-icon">
                <Icon name={glyphs[i]} size={20} />
              </span>
              <span>
                <small>
                  {w.code} {done.includes(w.number) ? " / COMPLETE" : ""}
                </small>
                {w.title}
              </span>
            </a>
          ))}
          <div className="rail-bottom">
            <div className="progress-label">
              <span>Course progress</span>
              <b>{pct}%</b>
            </div>
            <progress value={done.length} max={weeks.length} />
            <small>
              {done.length} of {weeks.length} weeks complete
            </small>
            <button
              className="reset"
              onClick={() => {
                if (confirm("Reset all course progress?")) setDone([]);
              }}
            >
              <Icon name="reset" size={15} /> Reset progress
            </button>
            <div className="institution">NCGSA · IST Islamabad</div>
          </div>
        </aside>
        {drawer && (
          <button
            className="drawer-scrim"
            aria-label="Close navigation"
            onClick={closeDrawer}
          />
        )}
        <div className="main-shell">
          {openSearch && (
            <section id="course-search" className="search-panel" aria-label="Search course">
              <div className="search-input">
                <Icon name="search" />
                <input
                  autoFocus
                  value={search}
                  placeholder="Search titles and source content"
                  aria-label="Search course"
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    className="icon-button search-clear"
                    type="button"
                    aria-label="Clear search query"
                    onClick={() => setSearch("")}
                  >
                    Clear
                  </button>
                )}
                <button
                  className="icon-button"
                  aria-label="Close search"
                  onClick={closeSearch}
                >
                  <Icon name="close" />
                </button>
              </div>
              {q && !searchIndex ? (
                <div className="loading-panel" role="status">{searchError ? <>Search index unavailable. <button onClick={() => setSearchRetry(n=>n+1)}>Retry</button></> : "Loading course search…"}</div>
              ) : q ? (
                <>
                  <div className="kicker" role="status">{resultCount} RESULTS</div>
                  {results.length ? (
                    results.map(({ w, title, m }) => (
                      <div className="search-group" key={w?.code || "shared"}>
                        <a className="search-result search-group-title" href={w ? `#week-${w.number}` : "#resources"} onClick={() => setOpenSearch(false)}>
                          <b>{w ? `${w.code} · ${title}` : title}</b>
                        </a>
                        {m.map(s => <a className="search-file" key={s.id} href={sourceLink(w,s)} onClick={() => setOpenSearch(false)}><Icon name="file" size={16}/><span>{courseSourceLabel(s.name)}</span><Icon name="arrow" size={15}/></a>)}
                      </div>
                    ))
                  ) : (
                    <p>No results for “{search}”.</p>
                  )}
                </>
              ) : (
                <p>Enter a word or phrase to search course content.</p>
              )}
            </section>
          )}
          <main id="main" tabIndex={-1} className="main-content">
            {canPresent && (
              <div className="release-presentbar">
                {isPresenting && (
                  <select ref={presentationSelect} className="release-present-select" aria-label="Presentation workspace" value={presentationView} onChange={event => { location.hash = event.target.value; }}>
                    {presentationViews.map(([route, label]) => <option key={route} value={route}>{label}</option>)}
                  </select>
                )}
                <button
                  ref={presentationTrigger}
                  className="release-present-button"
                  aria-pressed={isPresenting}
                  onClick={() => { isPresenting?exitPresentation():setPresentation(true); window.scrollTo(0, 0); }}
                >
                  {isPresenting ? "Exit presentation" : "Presentation view"}
                </button>
              </div>
            )}
            {view === "knowledge-base" ? (
              <SimulationBoundary><Suspense fallback={<div className="loading-panel" role="status"><span className="loading-indicator"/>Loading Mission Knowledge Base…</div>}><KnowledgeBase initialModule="all"/></Suspense></SimulationBoundary>
            ) : view === "tour" ? <SimulationBoundary><Suspense fallback={<div className="loading-panel" role="status"><span className="loading-indicator"/>Preparing guided tour…</div>}><GuidedTour configuration={premiumConfiguration} orbit={simulationConfig}/></Suspense></SimulationBoundary> : view === "home" ? (
              <>
                <LandingHero heading={heading} />
                <div className="landing-content">
                  <aside className="landing-capabilities" aria-label="Dashboard capabilities and validation">
                    <p><strong>Follow a Pakistan imaging mission from orbit selection to checksum-verified delivery.</strong> Inspect the candidate 1U design, coupled bus physics, and ground-link evidence.</p>
                    <div className="landing-cap-links">
                      <a href="#knowledge-base" onMouseEnter={() => prefetchWorkspace("kb")} onFocus={() => prefetchWorkspace("kb")}>Mission Knowledge Base <Icon name="book" size={16}/></a>
                      <a href="#week-2/readiness">Engineering readiness <Icon name="arrow" size={16}/></a>
                    </div>
                  </aside>
                  <section className="section landing-modules" aria-labelledby="course-sections-heading">
                    <div className="section-heading">
                      <div><div className="kicker">NCDTL-1 / DEVELOPMENT ROADMAP</div><h2 id="course-sections-heading" tabIndex={-1}>Engineering modules</h2></div>
                      <span className="section-note">{weeks.length} interactive modules</span>
                    </div>
                    <ol className="landing-flow-strip" aria-label="Connected digital twin pipeline">
                      <li>Orbit</li>
                      <li>1U Design</li>
                      <li>Bus Physics</li>
                      <li>Payload &amp; RF</li>
                      <li>Verification &amp; HIL</li>
                    </ol>
                    <div className="landing-card-grid">
                      {weeks.map((w, i) => (
                        <a href={w.number === 1 ? "#week-1/orbital-simulation" : `#week-${w.number}`} onMouseEnter={() => prefetchWorkspace(w.number)} onFocus={() => prefetchWorkspace(w.number)} className={`landing-card ${i === 0 ? "featured" : ""}`} key={w.code}>
                          <div className="landing-card-media">
                            <Artwork className="landing-card-image" name={weekHeroImages[i]} sizes="(max-width: 620px) calc(100vw - 32px), (max-width: 1100px) 48vw, (max-width: 1424px) 33vw, 440px" priority />
                            <div className="landing-card-overlay" />
                            <div className="landing-card-meta"><span className="card-symbol"><Icon name={glyphs[i]} size={21}/></span></div>
                          </div>
                          <div className="landing-card-body">
                            <h3>{w.title}</h3>
                            <div className="landing-card-footer">
                              <span className={`module-status ${done.includes(w.number) || i < 5 ? "available" : ""}`}><span aria-hidden="true" className="module-status-dot"/>{done.includes(w.number) ? "Complete" : ["Orbital simulator","Spacecraft designer","Bus simulator","Mission simulator","Integration console"][i]}</span>
                              <span className="landing-card-cta" aria-hidden="true"><Icon name="arrow" size={19}/></span>
                            </div>
                          </div>
                        </a>
                      ))}
                    </div>
                  </section>
                </div>
              </>
            ) : view === "resources" ? (
              <>
                <div className="page-heading">
                  <div className="kicker">COURSE LIBRARY</div>
                  <h1 ref={heading} tabIndex={-1}>
                    Course resources
                  </h1>
                  <p>{course.title}</p>
                </div>
                <Sources sources={course.shared} defaultOpen={sourceId} />
              </>
            ) : week ? (
              <>
                <div className="page-heading week-page-heading lab-page-heading" data-week={week.number}>
                  <div className="week-banner-visual"><Artwork className="week-page-art" name={weekHeroImages[week.number - 1]} sizes="(max-width: 960px) 100vw, (max-width: 1450px) 80vw, 1220px" priority /></div>
                  <h1 ref={heading} tabIndex={-1}>
                    {week.title}
                  </h1>
                  <div className="hero-actions">
                    {week.number > 4 && <span className="status">Integration workspace</span>}
                    <button
                      className="secondary"
                      onClick={() => toggle(week.number)}
                      aria-pressed={done.includes(week.number)}
                    >
                      <Icon name="check" />
                      {done.includes(week.number)
                        ? "Completed — undo"
                        : "Mark as complete"}
                    </button>
                  </div>
                </div>
                {week.number === 1 ? (
                  <>
                    <ModuleNavigation tabs={weekOneTabs} selected={selectedTab} week={1}/>
                    {selectedTab.id === "orbital-simulation" ? (
                      <section aria-label="Orbital simulation workspace" className="module-panel">
                        {legacyOpticsNote}{candidateNotice && <div className="candidate-notice" role="status"><span>{candidateNotice}</span><button onClick={() => setCandidateNotice("")} aria-label="Dismiss candidate information">Dismiss</button></div>}
                        <SimulationBoundary><Suspense fallback={<div className="loading-panel" role="status"><span className="loading-indicator"/>Loading orbital simulation…</div>}><Simulation initialConfig={simulationConfig} onConfigChange={setSimulationConfig} /></Suspense></SimulationBoundary>
                      </section>
                    ) : selectedTab.id === "knowledge-base" ? (
                      <section className="module-panel" aria-label="Mission Knowledge Base"><SimulationBoundary><Suspense fallback={<div className="loading-panel" role="status">Loading Mission Knowledge Base…</div>}><KnowledgeBase initialModule={1}/></Suspense></SimulationBoundary></section>
                    ) : ["mathematics","payload","glossary"].includes(selectedTab.id) ? (
                      <section className="module-panel">{selectedTab.id!=="glossary"&&legacyOpticsNote}<SimulationBoundary><Suspense fallback={<div className="loading-panel" role="status">Loading academic material…</div>}><AcademicTooltips/>{selectedTab.id === "mathematics" ? <Academic configuration={simulationConfig} onInspect={values=>{setSimulationConfig(values);location.hash="week-1/orbital-simulation";}}/> : selectedTab.id === "payload" ? <Payload/> : <Glossary/>}</Suspense></SimulationBoundary></section>
                    ) : selectedTab.id === "optimization" ? (
                      <section className="module-panel" aria-label="Orbit optimization workspace">{legacyOpticsNote}<SimulationBoundary><Suspense fallback={<div className="loading-panel" role="status">Loading orbit optimization…</div>}><Optimization onApply={applyCandidate} savedStudy={optimizationStudy} onSaveStudy={setOptimizationStudy}/></Suspense></SimulationBoundary></section>
                    ) : (
                      <Sources key={selectedTab.id} sources={week.sources.filter(s => s.path.split("/")[1] === selectedTab.folder)} defaultOpen={sourceId || (selectedTab.id === "task" ? week.sources.find(s => s.name.includes("SGP4_Orbit_Dashboard"))?.id : undefined)} />
                    )}
                  </>
                ) : week.number===2 ? (
                  <>
                    <ModuleNavigation tabs={weekTwoTabs} selected={weekTwoSelectedTab} week={2}/>
                    {weekTwoSelectedTab.id==="knowledge-base" ? <section className="module-panel" aria-label="Mission Knowledge Base"><SimulationBoundary><Suspense fallback={<div className="loading-panel" role="status">Loading Mission Knowledge Base…</div>}><KnowledgeBase initialModule={2}/></Suspense></SimulationBoundary></section>
                    : ["components","reference-budgets","reference-assembly","orbit","readiness"].includes(weekTwoSelectedTab.id) ? <section className="module-panel" aria-label="Spacecraft design workspace">{weekTwoSelectedTab.id==="orbit"&&legacyOpticsNote}{["reference-budgets","reference-assembly"].includes(weekTwoSelectedTab.id)&&<div className="candidate-notice">D05 teaching baseline. Find the current 1U component set in Spacecraft designer.</div>}<SimulationBoundary><Suspense fallback={<div className="loading-panel" role="status">Loading spacecraft design…</div>}>{weekTwoSelectedTab.id==="readiness"?<Readiness configuration={premiumConfiguration} candidate={week2Selection?.candidate||optimizationStudy?.selected||undefined} study={week2Selection?.study||optimizationStudy?.result?.inputs||undefined} validation={week2Selection?null:optimizationStudy?.validation||undefined}/>:weekTwoSelectedTab.id==="components"?<PremiumDesigner configuration={premiumConfiguration} onConfigurationChange={setPremiumConfiguration}/>:weekTwoSelectedTab.id==="reference-budgets"?<Week2Budgets configuration={week2Configuration} onConfigurationChange={setWeek2Configuration}/>:weekTwoSelectedTab.id==="reference-assembly"?<Week2Assembly configuration={week2Configuration}/>:<Week2Orbit candidate={week2Selection?.candidate||optimizationStudy?.selected||undefined} study={week2Selection?.study||optimizationStudy?.result?.inputs||undefined} validation={week2Selection?null:optimizationStudy?.validation||undefined} configuration={premiumConfiguration} onConfigurationChange={setPremiumConfiguration} onApplyCandidate={async (orbit,study)=>{const {configFor}=await import('./optimization.js');setWeek2Selection({candidate:orbit,study});applyCandidate(configFor(orbit,study,30),'Task 02 candidate ranked by revisit at individual targets. Camera pointing and radio link parameters are provisional.')}}/>}</Suspense></SimulationBoundary></section>
                    : <Sources key={weekTwoSelectedTab.id} sources={week.sources.filter(s=>s.path.split("/")[1]===weekTwoSelectedTab.folder)} defaultOpen={sourceId}/>
                    }
                  </>
                ) : week.number===3 ? <>
                  <ModuleNavigation tabs={weekThreeTabs} selected={weekThreeSelectedTab} week={3}/>
                  {!weekThreeSelectedTab.folder
                    ? <section className="module-panel" aria-label="Spacecraft bus workspace"><SimulationBoundary key={weekThreeSelectedTab.id}><Suspense fallback={<div className="loading-panel" role="status"><span className="loading-indicator"/>Loading bus simulator…</div>}>
                        {weekThreeSelectedTab.id==="bus"
                          ? <BusLab orbit={simulationConfig} configuration={premiumConfiguration} session={busSession} missionSession={missionSession}/>
                          : weekThreeSelectedTab.id==="knowledge-base"
                          ? <KnowledgeBase initialModule={3}/>
                          : <Section3Reference orbit={simulationConfig} configuration={week2Configuration}/>}
                      </Suspense></SimulationBoundary></section>
                    : <Sources key={subsection} sources={week.sources.filter(s=>s.path.split("/")[1]===weekThreeSelectedTab.folder)} defaultOpen={sourceId||week.sources.find(s=>s.name==="NCDTL_L03.pdf")?.id}/>}
                </> : week.number===4 ? <>
                  <ModuleNavigation tabs={weekFourTabs} selected={weekFourSelectedTab} week={4}/>
                  {weekFourSelectedTab.id==="mission"
                    ? <section className="module-panel" aria-label={WEEK_FOUR_TITLE}><SimulationBoundary><Suspense fallback={<div className="loading-panel" role="status"><span className="loading-indicator"/>Loading Week 4 workspace…</div>}>
                        <MissionLab key={demo??"mission"} orbit={simulationConfig} configuration={premiumConfiguration} session={missionSession} busSession={busSession} launchDemo={demo} presenting={isPresenting} onOpenWorkspace={exitPresentation}/>
                      </Suspense></SimulationBoundary></section>
                    : weekFourSelectedTab.id==="knowledge-base"
                    ? <section className="module-panel" aria-label="Mission Knowledge Base"><SimulationBoundary><Suspense fallback={<div className="loading-panel" role="status">Loading Mission Knowledge Base…</div>}><KnowledgeBase initialModule={4}/></Suspense></SimulationBoundary></section>
                    : <Sources key={weekFourSelectedTab.id} sources={weekFourSelectedTab.folder==="*"?week.sources:week.sources.filter(s=>s.path.split("/")[1]===weekFourSelectedTab.folder)} defaultOpen={sourceId}/>}
                </> : week.number===5 ? <>
                  <ModuleNavigation tabs={weekFiveTabs} selected={weekFiveSelectedTab} week={5}/>
                  {weekFiveSelectedTab.id==="integration"
                    ? <section className="module-panel" aria-label="Integration and verification workspace"><SimulationBoundary><Suspense fallback={<div className="loading-panel" role="status"><span className="loading-indicator"/>Loading integration console…</div>}><IntegrationLab missionSession={missionSession} configuration={premiumConfiguration} orbit={simulationConfig} twinEvidence={twinEvidence}/></Suspense></SimulationBoundary></section>
                    : weekFiveSelectedTab.id==="operational-twin"
                    ? <section className="module-panel" aria-label="Operational twin and live HIL workspace"><SimulationBoundary><Suspense fallback={<div className="loading-panel" role="status"><span className="loading-indicator"/>Loading operational twin…</div>}><OperationalTwin orbit={simulationConfig} configuration={premiumConfiguration} onEvidence={setTwinEvidence}/></Suspense></SimulationBoundary></section>
                    : weekFiveSelectedTab.id==="knowledge-base"
                    ? <section className="module-panel" aria-label="Mission Knowledge Base"><SimulationBoundary><Suspense fallback={<div className="loading-panel" role="status">Loading Mission Knowledge Base…</div>}><KnowledgeBase initialModule={5}/></Suspense></SimulationBoundary></section>
                    : <Sources key={weekFiveSelectedTab.id} sources={weekFiveSelectedTab.folder==="*"?week.sources:week.sources.filter(s=>s.path.split("/")[1]===weekFiveSelectedTab.folder)} defaultOpen={sourceId}/>}
                </> : <Sources sources={week.sources} defaultOpen={sourceId} />}
                <div className="page-nav">
                  <a
                    href={
                      week.number === 1
                        ? "#home"
                        : `#week-${week.number - 1}`
                    }
                  >
                    <Icon name="back" />
                    {week.number === 1 ? "Overview" : "Previous week"}
                  </a>
                  {week.number < 5 && (
                    <a href={`#week-${week.number + 1}`}>
                      Next week
                      <Icon name="arrow" />
                    </a>
                  )}
                </div>
              </>
            ) : null}
            {view !== "tour" && <InstitutionalFooter week={week} view={view} />}
          </main>
        </div>
      </div>
    </>
  );
}
const affiliations = [
  {name:"Ministry of Planning, Development & Special Initiatives",label:"Planning Ministry",file:"planning.webp",url:"https://www.pc.gov.pk/"},
  {name:"URAAN Pakistan",label:"URAAN Pakistan",file:"uraan.webp",url:"https://www.pc.gov.pk/web/uraan"},
  {name:"National Center of GIS & Space Applications",label:"NCGSA",file:"ncgsa.webp",url:"https://ncgsa.org.pk/"},
  {name:"Higher Education Commission",label:"HEC",file:"hec.webp",url:"https://www.hec.gov.pk/"},
  {name:"Institute of Space Technology",label:"IST",file:"ist.webp",url:"https://ist.edu.pk/"},
  {name:"Space Education Research Lab",label:"SERL",file:"serl.webp",url:"https://ncgsa.org.pk/space-awareness-program/"}
];
const footerReflections = {
  home: ["Cosmos is illuminated where you stand", "Opening reflection"],
  resources: ["A traceable source makes a result easier to verify.", "NCDTL · Course resources"],
  1: ["We need to look deeply to see that we are the Earth.", "Thích Nhất Hạnh", {
    title: "Love Letter to the Earth",
    url: "https://plumvillage.org/wp-content/uploads/2015/11/Touching-the-Earth-to-Mother-Earth-10-texts.pdf#page=1",
  }],
  2: ["To be is to inter-be.", "Thích Nhất Hạnh", {
    title: "The Other Shore, p. 28",
    url: "https://plumvillage.org/about/thich-nhat-hanh/biography/thich-nhat-hanh-full-biography#:~:text=To%20be%20is%20to%20inter%2Dbe",
  }],
  3: ["A subsystem model earns its value when it explains how the spacecraft responds.", "NCDTL · Subsystem modelling"],
  4: ["An observation serves the mission when its data can be recovered and understood.", `NCDTL · ${WEEK_FOUR_TITLE}`],
  5: ["Verification turns design intent into evidence.", "NCDTL · Integration and verification"],
};

const footerLinks = [
  ["Overview", "#home"],
  ["Course resources", "#resources"],
  ["Engineering readiness", "#week-2/readiness"],
];

function InstitutionalFooter({ week, view }) {
  const [quotation, credit, source] = footerReflections[week?.number ?? view] ?? footerReflections.home;
  function returnToTop() {
    document.getElementById("main")?.focus({preventScroll: true});
    window.scrollTo({top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
  }
  return (
    <footer className="institutional-footer" role="contentinfo" aria-label="Institutional information">
      <figure className="footer-reflection">
        <blockquote cite={source?.url}>“{quotation}”</blockquote>
        <figcaption>
          {credit}{source && <> · <cite><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a></cite></>}
        </figcaption>
      </figure>
      <div className="footer-body">
        <div className="footer-columns">
          <section className="footer-contact" aria-labelledby="footer-contact-heading">
            <h3 id="footer-contact-heading">Contact information</h3>
            <p className="footer-lab-name">Space Education Research Lab</p>
            <address>Institute of Space Technology<br/>1, Islamabad Highway<br/>Islamabad 44000, Pakistan</address>
            <div className="footer-contact-links">
              <span>NCGSA Secretariat</span>
              <a href="tel:+92519675799">+92 51 967 5799</a>
              <a href="mailto:info@ncgsa.org.pk">info@ncgsa.org.pk</a>
            </div>
          </section>
          <section className="footer-social" aria-labelledby="footer-social-heading">
            <h3 id="footer-social-heading">Get social</h3>
            <ul className="footer-social-links">
              <li><a href="https://pk.linkedin.com/company/serl-ncgsa" target="_blank" rel="noopener noreferrer"><span className="footer-social-icon" aria-hidden="true">in</span>LinkedIn</a></li>
              <li><a href="https://www.youtube.com/@serl_ncgsa" target="_blank" rel="noopener noreferrer"><span className="footer-social-icon" aria-hidden="true"><i className="footer-video-icon" /></span>YouTube</a></li>
            </ul>
          </section>
          <section className="footer-affiliations" aria-labelledby="footer-affiliations-heading">
            <h3 id="footer-affiliations-heading">Affiliations</h3>
            <ul className="institutional-logo-grid">
              {affiliations.map(a => (
                <li key={a.file}>
                  <a href={a.url} target="_blank" rel="noopener noreferrer" title={a.name} aria-label={a.name + " (opens in new tab)"}>
                    <img src={asset("logos/institutional/" + a.file)} alt="" loading="lazy" decoding="async"/>
                    <span>{a.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="footer-bottom">
          <span>NCDTL · Educational simulation</span>
          <nav className="footer-navigation" aria-label="Footer course navigation">
            <ul>{footerLinks.map(([label, href]) => <li key={href}><a href={href} aria-current={href === '#' + view ? 'page' : undefined}>{label}</a></li>)}</ul>
          </nav>
          <button type="button" onClick={returnToTop}>Back to top <Icon className="footer-up-arrow" name="arrow" size={16}/></button>
        </div>
      </div>
    </footer>
  );
}
function Sources({ sources, defaultOpen }) {
  return (
    <section className="section">
      <div className="section-heading">
        <div>
          <div className="kicker">SOURCE MATERIAL</div>
          <h2>Course documents</h2>
        </div>
        <span className="section-note">{sources.length} original files</span>
      </div>
      <div className="source-list">
        {sources.map(s => <SourceItem key={s.id} source={s} defaultOpen={s.id === defaultOpen} />)}
      </div>
    </section>
  );
}
function SourceItem({ source: s, defaultOpen }) {
  const ref = useRef(null);
  const [expanded,setExpanded] = useState(defaultOpen);
  const [html,setHtml] = useState(null);
  const [failed,setFailed] = useState(false);
  const [retry,setRetry] = useState(0);
  useEffect(() => { if (defaultOpen && ref.current) { ref.current.open = true; setExpanded(true); } }, [defaultOpen]);
  useEffect(() => {
    if (!expanded || !s.hasContent || html !== null) return;
    let live = true;
    setFailed(false);
    loadJSON(`course-content/${s.id}.json`).then(data => { if(live) setHtml(data.content); }, () => { if(live) setFailed(true); });
    return () => {live=false;};
  }, [expanded, html, retry, s.id, s.hasContent]);
  return <details id={s.id} ref={ref} className="source-item" onToggle={e=>setExpanded(e.currentTarget.open)}>
    <summary><Icon name="file"/><span>{courseSourceLabel(s.name)}</span><small>{s.ext.slice(1).toUpperCase()}</small></summary>
    {expanded && <div className="source-inner">
      <a className="secondary" href={resourceURL(s)} download={s.name}><Icon name="download" size={18}/> {s.recoveryStatus ? "Download recovered text" : "Download original"}</a>
      {s.ext === ".pdf" && <p><a href={resourceURL(s)} target="_blank" rel="noreferrer">Open original PDF study copy</a></p>}
      {s.ext === ".png" && <img src={resourceURL(s)} alt={s.name} loading="lazy" decoding="async"/>}
      {s.hasContent && (html !== null ? <div className="source-content" dangerouslySetInnerHTML={{__html:normalizeWeekFourTitle(html)}}/> : <div className="loading-panel" role="status">{failed ? <>Unable to load document preview. <button onClick={()=>setRetry(n=>n+1)}>Retry</button></> : "Loading document…"}</div>)}
    </div>}
  </details>;
}
createRoot(document.getElementById("root")).render(<App />);
