import {calculate, consistency} from "./engine.mjs";
const $=id=>document.getElementById(id);
const val=id=>$(id).value;
const put=(id,x)=>{$(id).textContent=x};
const pct=n=>n==null?"Confirm":n===0?"None":n+"%";
const fmtN=(x,d=2)=>Number.isFinite(x)?new Intl.NumberFormat(undefined,{maximumFractionDigits:d}).format(x):"N/A";
const cash=x=>Number.isFinite(x)?(val("currency").toUpperCase()||"USD")+" "+fmtN(x):"N/A";
const create=(tag,text,cls)=>{const el=document.createElement(tag); if(text!=null)el.textContent=text;if(cls)el.className=cls;return el};
const opt=(select,value,label)=>{let o=create("option",label);o.value=value;select.append(o)};
const setList=(id,items)=>$(id).replaceChildren(...items.map(x=>create("li",x)));
let catalog,monitor,model=null;
const monitored=id=>monitor?.sources?.[id]||null;
function state(id){
  const s=monitored(id); return s ? s.status.replaceAll("_"," ") : "not checked";
}
function sourceRow(s){
  const li=create("li");let a=create("a",s.title);a.href=s.url;a.target="_blank";a.rel="noopener noreferrer";li.append(a,create("span",state(s.id),"source-state"));
  const signals=monitored(s.id)?.candidate_signals;
  if(signals){
    const text=Object.entries(signals.percent_candidates||{}).map(([k,v])=>k.replaceAll("_"," ")+": "+v.map(n=>n+"%").join(", ")).join(" · ");
    if(text)li.append(create("span","Unverified candidates — "+text,"source-state"));
    if(signals.topic_mentions?.length)li.append(create("span","Topic mentions: "+signals.topic_mentions.join(", ").replaceAll("_"," "),"source-state"));
  }
  return li;
}
function updateMonitor(){
  const all=catalog.sources;const counts={needs:0,changed:0,error:0,approved:0};
  for (const s of all){let st=monitored(s.id)?.status;if(st==="changed_review_required")counts.changed++;else if(st==="fetch_error"||st==="blocked")counts.error++;else if(st==="unchanged_reviewed")counts.approved++;else counts.needs++}
  put("monitorBadge",monitor.checked_at?"Last check recorded":"Not run yet");
  put("monitorSummary",monitor.checked_at?"Last scan: "+monitor.checked_at+" UTC. Candidates: "+(monitor.candidates||[]).length+". Review source status before relying on values.":"No live scan recorded yet. A scheduled GitHub Actions workflow checks registered sources daily once installed and enabled.");
  const c=$("monitorCounts");c.replaceChildren();
  for(const [label,value] of [["Unreviewed / pending",counts.needs],["Changes detected",counts.changed],["Unavailable / blocked",counts.error],["Unchanged vs reviewed",counts.approved]]){
    let el=create("div");el.append(create("span",label),create("strong",value));c.append(el)
  }
  $("monitorSources").replaceChildren(...all.map(sourceRow));
}
function renderModel(){
  model=catalog.models.find(m=>m.id===val("model"))||null;
  $("confirmed").checked=false;$("results").hidden=true;$("consistencyResult").hidden=true;$("calcError").hidden=true;
  for(const d of ["dailyFloor","totalFloor","ideaCapCash","maxShare","targetPct"])$(d).value="";
  $("noDaily").checked=false;$("noIdeaCap").checked=false;
  if(model){
    put("ruleDaily",pct(model.daily_pct));put("ruleTotal",pct(model.total_pct));put("ruleTarget",model.target_pct==null?((["Funded","Master","Instant"].includes(model.phase))?"No eval target":"Confirm"):pct(model.target_pct));
    put("ruleDays",model.min_days==null?"Confirm":model.min_days);
    put("ruleMode",model.total_mode);put("ruleBasis",model.daily_mode);
    put("ruleIdea",model.idea_risk_pct!=null?model.idea_risk_pct+"% (confirm basis)":"Check agreement");
    put("ruleConsistency",model.consistency_pct!=null?model.consistency_pct+"% · "+model.consistency_basis:"Check agreement");
    setList("ruleNotes",model.notes);$("ruleSources").replaceChildren(...model.sources.map(id=>sourceRow(catalog.sources.find(s=>s.id===id))));
    const needs=model.sources.some(id=>monitored(id)?.status!=="unchanged_reviewed");
    put("sourceWarning", needs?"Partial profile · Source monitoring needs review. Confirm numbers and all restrictions from the agreement for your account.":"Partial profile · Source fingerprints unchanged since review. Confirm all account-specific restrictions and actual floors.");
    put("confidence","Partial · "+model.reviewed_on);
    if(model.consistency_pct!=null)$("maxShare").value=model.consistency_pct;
    if(model.target_pct!=null)$("targetPct").value=model.target_pct;
  }else{
    for(const id of ["ruleDaily","ruleTotal","ruleTarget","ruleDays","ruleMode","ruleBasis","ruleIdea","ruleConsistency"])put(id,"Manual");
    put("confidence","Custom account");
    setList("ruleNotes",["Enter all actual rules and current floors from your account agreement. No automatic assumptions are made."]);$("ruleSources").replaceChildren();
    put("sourceWarning","No catalog coverage. Calculation can be performed only with your verified manual inputs.");
  }
  setDisabled()
}
function updateModels(){
  const m=$("model");m.replaceChildren();
  if(val("firm")==="custom")opt(m,"custom","Manual account model");
  else for(const x of catalog.models.filter(x=>x.firm===val("firm")))opt(m,x.id,x.name+" — "+x.phase);
  renderModel();
}
function setDisabled(){
  $("dailyFloor").disabled=$("noDaily").checked;$("ideaCapCash").disabled=$("noIdeaCap").checked;
  if(model?.daily_pct>0){$("noDaily").checked=false;$("noDaily").disabled=true;$("dailyFloor").disabled=false}
  else $("noDaily").disabled=false;
  if(model?.idea_risk_pct>0){$("noIdeaCap").checked=false;$("noIdeaCap").disabled=true;$("ideaCapCash").disabled=false}
  else $("noIdeaCap").disabled=false;
}
async function init(){
  try{
    const embedded=globalThis.RULEGUARD_DATA;
    if(embedded){
      catalog=embedded.catalog;monitor=embedded.monitor;
    }else{
      let [a,b]=await Promise.all([fetch("./data/catalog.json"),fetch("./data/monitor.json")]);
      if(!a.ok||!b.ok)throw Error("Could not load catalog.");
      catalog=await a.json();monitor=await b.json();
    }
    let firms=[...new Set(catalog.models.map(m=>m.firm))];put("firmCount",firms.length);put("modelCount",catalog.models.length);put("sourceCount",catalog.sources.length);
    for(const f of firms.sort())opt($("firm"),f,f);opt($("firm"),"custom","Custom / not listed");
    $("firm").value="FundingPips";updateModels();updateMonitor();
  }catch(e){$("loadError").hidden=false;put("loadError","Download the latest generated index.html or see the README. "+e.message);}
}
$("firm").addEventListener("change",updateModels);$("model").addEventListener("change",renderModel);
$("riskForm").addEventListener("input",e=>{
  $("results").hidden=true;$("calcError").hidden=true;
  if(e.target.id!=="confirmed")$("confirmed").checked=false;
  setDisabled();
});
$("demo").addEventListener("click",()=>{
  // Explicitly fictional assumptions, always manual model; not account recommendations.
  $("firm").value="custom";updateModels();
  let sample={currency:"USD",initial:10000,equity:10000,balance:10000,dailyFloor:9700,totalFloor:9400,openRisk:0,reserve:25,riskPct:.5,trades:3,maxLot:10,ideaCapCash:100,existingIdeaRisk:0,symbol:"Example gold CFD",side:"buy",entry:2000,sl:1995,tp:2010,tickSize:.01,tickValue:1,lotStep:.01,minLot:.01,cost:7,slippage:2};
  for(const [id,x] of Object.entries(sample))$(id).value=x;
  $("confirmed").checked=false;
});
$("riskForm").addEventListener("submit",e=>{
  e.preventDefault();
  const p={};for(const el of e.currentTarget.elements){if(el.id)p[el.id]=el.type==="checkbox"?el.checked:el.value}
  try{
    if(!/^[A-Za-z]{3}$/.test(p.currency))throw Error("Enter a three-letter account currency code.");
    if(model?.idea_risk_pct>0 && Number(p.ideaCapCash)>Number(p.initial)*model.idea_risk_pct/100+1e-8)throw Error("Entered cash cap exceeds the catalog's partial per-idea limit. Verify terms or use a lower cap.");
    const r=calculate(p);$("calcError").hidden=true;$("results").hidden=false;put("resultStatus",r.stop?"No valid size · pause":"Hypothetical sizing only");
    put("lots",fmtN(r.lots,9));put("rr",fmtN(r.rr,2)+" : 1");put("loss",cash(r.loss));put("reward",cash(r.reward));put("remaining",cash(r.remaining));put("riskCap",cash(r.riskCap));put("breakEven",fmtN(r.breakEven,2)+"%");put("worst",cash(r.worstPlanLoss));
    put("bufferLabel",cash(r.worstPlanLoss)+" / "+cash(r.remaining));$("bufferBar").style.width=(r.remaining?Math.min(100,r.worstPlanLoss/r.remaining*100):0)+"%";
    let notes=r.stop?["With these assumptions no position meets the minimum lot size and risk caps. Do not round up or widen the risk cap to force a trade."]:["At this lot size the estimated stop loss is "+cash(r.loss)+" ("+fmtN(r.riskUsedPct,3)+"% of initial size).","Keep the sum of further open-position losses and planned SL losses within current headroom, leaving the chosen cash reserve.","Recalculate after each trade, new equity high, payout or daily reset. Stop planning new trades if a rule is uncertain."];
    if(p.targetPct!==""&&(!Number.isFinite(Number(p.targetPct))||Number(p.targetPct)<0||Number(p.targetPct)>100))throw Error("Target must be between 0 and 100%.");
    if(!r.stop&&Number(p.targetPct)>0&&p.balance!==""&&Number.isFinite(Number(p.balance))&&Number(p.balance)>=0){
      let left=Math.max(0,Number(p.initial)*(1+Number(p.targetPct)/100)-Number(p.balance));
      notes.push("Illustrative target remaining: "+cash(left)+". At the same net TP, "+Math.ceil(left/r.reward)+" winning exits with no losses would reach that amount; this is neither a forecast nor a timeline.");
    }
    if(model?.consistency_pct!=null)notes.push("Check the best-day "+model.consistency_pct+"% rule with the relevant profit base and purchase-date terms before a payout or pass.");
    if(model?.total_mode?.toLowerCase().includes("trailing"))notes.push("Trailing floor can rise with your equity or day-end balance; use live dashboard figures and check again before any further risk.");
    setList("plan",notes);
  }catch(err){$("results").hidden=true;$("calcError").hidden=false;put("calcError",err.message)}
});
$("consistencyCalc").addEventListener("click",()=>{
  const ids=["bestDay","totalProfit","maxShare"],out=$("consistencyResult");out.hidden=false;
  try{
    if(ids.some(id=>val(id)===""))throw Error("Enter all three values.");
    const r=consistency(...ids.map(id=>Number(val(id))));
    out.className="notice "+(r.meets?"ok":"");
    out.textContent="Best-day share: "+(r.share==null?"undefined":fmtN(r.share)+"%")+". Required relevant profit: "+cash(r.required)+". Additional profit in the denominator: "+cash(r.additional)+". "+(r.meets?"Share arithmetic meets this threshold only.":"Share arithmetic does not meet the threshold. Do not chase a payout by increasing risk.");
  }catch(err){out.className="notice error";out.textContent=err.message}
});
init();
