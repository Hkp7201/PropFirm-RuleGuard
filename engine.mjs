// Pure deterministic calculator. Money/tick values must use the account currency.
export function calculate(p) {
  const required = ["initial","equity","dailyFloor","totalFloor","openRisk","reserve","riskPct","trades","entry","sl","tp","tickSize","tickValue","lotStep","minLot","cost","slippage","maxLot","ideaCapCash","existingIdeaRisk"];
  for (const k of required) {
    if (k === "dailyFloor" && p.noDaily) continue;
    if (k === "ideaCapCash" && p.noIdeaCap) continue;
    if (p[k] === "" || p[k] == null || !Number.isFinite(Number(p[k]))) throw Error("Enter a valid value for " + k + ".");
  }
  const n=k=>Number(p[k]);
  const {side}=p;
  if (!p.confirmed) throw Error("Confirm account floors, rule version, trading restrictions and contract specs before calculating.");
  if (!["buy","sell"].includes(side)) throw Error("Choose buy or sell.");
  for (const k of ["initial","equity","entry","sl","tp","tickSize","tickValue","lotStep","minLot","maxLot","riskPct","reserve"]) if(n(k)<=0) throw Error(k+" must be greater than zero.");
  for (const k of ["openRisk","cost","slippage","totalFloor","existingIdeaRisk"]) if(n(k)<0) throw Error(k+" cannot be negative.");
  if (!p.noDaily && n("dailyFloor")<0) throw Error("Daily floor cannot be negative.");
  if (!p.noIdeaCap && n("ideaCapCash")<0) throw Error("Trade-idea risk cap cannot be negative.");
  if (n("riskPct")>100) throw Error("Risk percentage must not exceed 100.");
  if (n("trades")<1 || !Number.isInteger(n("trades"))) throw Error("Planned trades must be a positive integer.");
  if (side === "buy" ? !(n("sl") < n("entry") && n("entry") < n("tp")) : !(n("tp") < n("entry") && n("entry") < n("sl"))) throw Error("SL and TP must be on the correct sides of entry.");
  const lossTicks = Math.abs(n("entry")-n("sl"))/n("tickSize");
  const profitTicks = Math.abs(n("tp")-n("entry"))/n("tickSize");
  const lossPerLot=(Math.ceil(lossTicks-1e-8)+n("slippage"))*n("tickValue")+n("cost");
  const winPerLot=(Math.floor(profitTicks+1e-8)-n("slippage"))*n("tickValue")-n("cost");
  if (!(lossPerLot>0 && winPerLot>0)) throw Error("Reward after the estimated costs must be positive.");
  const dailyHeadroom=p.noDaily?Infinity:n("equity")-n("dailyFloor");
  const totalHeadroom=n("equity")-n("totalFloor");
  const remaining=Math.max(0,Math.min(dailyHeadroom,totalHeadroom)-n("openRisk")-n("reserve"));
  const personalRisk=n("initial")*n("riskPct")/100;
  const ideaRemaining=p.noIdeaCap?Infinity:Math.max(0,n("ideaCapCash")-n("existingIdeaRisk"));
  const riskCap=Math.min(personalRisk,remaining/n("trades"),ideaRemaining);
  const limit=Math.min(riskCap/lossPerLot,n("maxLot"));
  const scale=1e9;
  let lots=Math.max(0,Math.floor((limit+1e-12)/n("lotStep"))*n("lotStep"));
  lots=Math.round(lots*scale)/scale;
  if(lots*lossPerLot>riskCap+1e-8 || lots>n("maxLot")+1e-8) lots=Math.max(0,Math.round((lots-n("lotStep"))*scale)/scale);
  if(lots+1e-12<n("minLot")) lots=0;
  const loss=lots*lossPerLot,reward=lots*winPerLot;
  return {lots,loss,reward,lossPerLot,winPerLot,riskCap,personalRisk,remaining,dailyHeadroom,totalHeadroom,ideaRemaining,lossTicks,profitTicks,breakEven:lossPerLot/(lossPerLot+winPerLot)*100,rr:winPerLot/lossPerLot,worstPlanLoss:loss*n("trades"),riskUsedPct:loss/n("initial")*100,stop:lots===0};
}
// Independent floor helpers. Only use after verifying the account's actual rule formula.
export function staticFloor(initial, pct) { if (!(initial>0 && pct>=0 && pct<=100)) throw Error("Invalid static floor."); return initial*(1-pct/100); }
export function trailingFloor(initial,pct,highest,lockAtInitial) {
  if(!(initial>0&&pct>=0&&pct<=100&&highest>=initial)) throw Error("Invalid trailing inputs.");
  const floor=highest-initial*pct/100; return lockAtInitial?Math.min(initial,floor):floor;
}
export function consistency(bestDay, totalProfit, maxShare) {
  if(![bestDay,totalProfit,maxShare].every(Number.isFinite)||bestDay<0||totalProfit<0||maxShare<=0||maxShare>100) throw Error("Invalid consistency inputs.");
  const required=bestDay/(maxShare/100), additional=Math.max(0,required-totalProfit);
  return {share:totalProfit>0?bestDay/totalProfit*100:null,required,additional,meets:totalProfit>0&&additional===0};
}
