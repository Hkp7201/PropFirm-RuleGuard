#!/usr/bin/env python3
"""Monitor public official documentation without guessing trading rules.

Only fingerprints, status, and candidate links are stored, not copied source pages.
Each URL must be registered in data/catalog.json. Sources that forbid crawling or
require login are left unavailable. Changes remain pending until a reviewer approves
the exact observed hash after updating the reviewed rule profiles.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import re
import time
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlparse, urljoin, urlunparse
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.robotparser import RobotFileParser

ROOT = Path(__file__).resolve().parents[1]
UA = "PropFirmRuleGuard/1.0 (public documentation change monitor)"
MAX_BYTES = 3_000_000

def host(url):
    p = urlparse(url)
    if p.scheme != "https" or not p.hostname or p.username or p.password or p.port not in (443,None):
        raise ValueError("Only standard HTTPS public documentation URLs are supported")
    # Only allow hostname equivalence for www redirects, not arbitrary external domains.
    return p.hostname.removeprefix("www.")

class SameHostRedirect(HTTPRedirectHandler):
    def __init__(self, allowed):
        self.allowed = allowed
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if host(newurl) != self.allowed:
            raise ValueError("Cross-host redirect: update the official source manually")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def request(url, accept):
    h = host(url)
    opener = build_opener(SameHostRedirect(h))
    with opener.open(Request(url, headers={"User-Agent":UA,"Accept":accept}), timeout=20) as r:
        if host(r.geturl())!=h:
            raise ValueError("Unexpected source hostname")
        raw=r.read(MAX_BYTES+1)
        if len(raw)>MAX_BYTES: raise ValueError("Document exceeds size limit")
        return raw.decode(r.headers.get_content_charset() or "utf-8", errors="replace"), r.geturl()

def robots_allowed(url, cache):
    p=urlparse(url); origin=f"{p.scheme}://{p.netloc}"; robots=origin+"/robots.txt"
    if origin not in cache:
        rp=RobotFileParser()
        try:
            body,_=request(robots,"text/plain")
            rp.parse(body.splitlines())
            cache[origin]=rp
        except HTTPError as e:
            if e.code==404: cache[origin]=True
            elif e.code in (401,403): cache[origin]=False
            else: raise
    r=cache[origin]
    return r if isinstance(r,bool) else r.can_fetch("PropFirmRuleGuard",url)

class Extract(HTMLParser):
    ignore={"script","style","svg","noscript","nav","footer","header","aside","form"}
    main={"main","article"}
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack=[]; self.text=[]; self.content=[]; self.links=[]; self.title=[]
    def handle_starttag(self,tag,attrs):
        attrs=dict(attrs)
        if tag=="a" and attrs.get("href"): self.links.append(attrs["href"])
        if tag not in {"area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"}: self.stack.append(tag)
    def handle_startendtag(self,tag,attrs):
        if tag=="a":
            href=dict(attrs).get("href")
            if href:self.links.append(href)
    def handle_endtag(self,tag):
        if tag in self.stack:
            i=len(self.stack)-1-self.stack[::-1].index(tag)
            self.stack=self.stack[:i]
    def handle_data(self,data):
        if "title" in self.stack:self.title.append(data)
        if any(t in self.ignore for t in self.stack):return
        self.text.append(data)
        if any(t in self.main for t in self.stack):self.content.append(data)
    def normalized(self):
        content=" ".join(self.content)
        if len(content.strip())<300:content=" ".join(self.text)
        content=re.sub(r"\bupdated\s+(?:over\s+)?(?:\d+|a|an)\s+(?:minute|hour|day|week|month|year)s?\s+ago\b","",content,flags=re.I)
        return re.sub(r"\s+"," ",content).strip()

# Candidate-only numeric and rule-topic signals: never used by the calculator.
SIGNALS = {
    "daily_loss": r"(?:daily (?:drawdown|loss(?: limit)?|pause)|max(?:imum)? daily loss)",
    "total_loss": r"(?:max(?:imum)? (?:overall |total )?(?:drawdown|loss(?: limit)?)|overall drawdown|stop.out)",
    "profit_target": r"(?:profit target|target profit)",
    "consistency": r"(?:consistency|best day|largest day)",
    "risk_per_idea": r"(?:risk per trade(?: idea)?|trade.idea risk|maximum risk)",
    "profit_split": r"(?:profit split|reward split|reward ratio)",
}
TOPICS = {
    "news": r"news trading|high.impact news",
    "weekend": r"weekend|overnight",
    "copy_trading": r"copy trading|copy-trading",
    "ea": r"expert advisor|\bea\b|automated trading",
    "ip": r"ip address|\bvpn\b|\bvps\b",
    "payout": r"payout|reward|withdrawal",
    "position_size": r"position size|lot size|leverage",
    "minimum_days": r"minimum (?:trading|active|profitable) days",
    "inactivity": r"inactivity|inactive",
    "prohibited": r"prohibited|restricted strateg|forbidden",
    "consistency": r"best.day|consistency|quick strike",
    "drawdown": r"drawdown|maximum loss|daily loss",
}
def candidate_signals(text):
    numbers={}
    for name,pattern in SIGNALS.items():
        hits=set()
        for match in re.finditer(pattern,text,re.I):
            # Very short adjacent window; may still contain another field/example.
            before=text[max(0,match.start()-18):match.start()]
            after=text[match.end():match.end()+45]
            for n in re.findall(r"(\d{1,3}(?:\.\d+)?)\s*%",before+" "+after):
                f=float(n)
                if 0<=f<=100:hits.add(f)
        if hits:numbers[name]=sorted(hits)
    return {"percent_candidates":numbers,"topic_mentions":[k for k,v in TOPICS.items() if re.search(v,text,re.I)]}

def fingerprint(html, url, discover=False, include_signals=False):
    parser=Extract(); parser.feed(html)
    normalized=parser.normalized()
    title=" ".join(parser.title).lower()
    if any(x in title for x in ("just a moment","access denied","verify you are human","sign in","page not found","404 not found","security check")):
        raise ValueError("Non-document response (access, login or not found page)")
    if len(normalized)<300:raise ValueError("Insufficient extractable document text; may need manual review")
    if not re.search(r"trade|trading|drawdown|account|challenge|funding|risk",normalized,re.I):
        raise ValueError("Expected trading documentation was not found")
    h=hashlib.sha256(normalized.encode()).hexdigest()
    candidates=[]
    if discover:
        for href in parser.links:
            try:
                parsed=urlparse(urljoin(url,href))
                candidate=urlunparse((parsed.scheme,parsed.netloc,parsed.path,"","",""))
                if host(candidate)!=host(url) or candidate==url:continue
                if re.search(r"(rule|risk|drawdown|loss|payout|reward|challenge|account|funded|trading|\b(?:1|2|3)-step|instant|model|program)",parsed.path,re.I) and parsed.path not in ("/",""):
                    candidates.append(candidate)
            except ValueError:continue
    result=(h,sorted(set(candidates))[:80])
    return (*result,candidate_signals(normalized)) if include_signals else result

def record_success(prev, observed, now, resolved):
    base=prev.get("baseline_hash") or observed
    approved=prev.get("approved_hash")
    if approved:
        status="unchanged_reviewed" if observed==approved else "changed_review_required"
    else:
        status="baseline_review_required" if base==observed else "changed_review_required"
    return {**prev,"baseline_hash":base,"observed_hash":observed,"status":status,"checked_at":now,"resolved_url":resolved,"error":None}

def approve(state, id, expected, now):
    row=state["sources"].get(id)
    if not row or row.get("observed_hash")!=expected or row.get("status") in {"fetch_error","blocked"}:
        raise ValueError("Exact successful observed hash required; fetch the source first")
    row.update(approved_hash=expected,approved_at=now,status="unchanged_reviewed")

def scan(catalog, old):
    now=datetime.now(timezone.utc).isoformat(timespec="seconds")
    state={"checked_at":now,"sources":{},"candidates":[]}
    known={s["url"].rstrip("/") for s in catalog["sources"]}
    candidates=set()
    cache={}
    for source in catalog["sources"]:
        ident,url=source["id"],source["url"];prev=old.get("sources",{}).get(ident,{})
        if prev.get("registered_url")!=url:prev={}
        try:
            if not robots_allowed(url,cache):
                row={**prev,"status":"blocked","error":"robots.txt disallows access","checked_at":now}
            else:
                html,resolved=request(url,"text/html,application/xhtml+xml")
                observed,links,signals=fingerprint(html,resolved,source.get("discover",False),True)
                row=record_success(prev,observed,now,resolved)
                row["candidate_signals"]=signals
                candidates.update(c for c in links if c.rstrip("/") not in known)
        except Exception as e:
            # Fail closed and retain any last good baseline/approval.
            row={**prev,"status":"fetch_error","error":str(e)[:180],"checked_at":now}
        row["registered_url"]=url
        state["sources"][ident]=row
        print(f"{ident}: {row['status']}")
        time.sleep(.55)
    state["candidates"]=sorted(set(old.get("candidates",[]))|candidates)[:300]
    return state

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--approve",metavar="SOURCE_ID",help="Acknowledge exact hash only AFTER reviewing and updating profiles")
    parser.add_argument("--expected-hash")
    parser.add_argument("--dry-run",action="store_true")
    args=parser.parse_args()
    file=ROOT/"data/monitor.json"
    old=json.loads(file.read_text())
    catalog=json.loads((ROOT/"data/catalog.json").read_text())
    if args.approve:
        if not args.expected_hash:parser.error("--expected-hash is required")
        if args.approve not in {s["id"] for s in catalog["sources"]}:parser.error("Unknown source ID")
        approve(old,args.approve,args.expected_hash,datetime.now(timezone.utc).isoformat(timespec="seconds")); state=old
    else:state=scan(catalog,old)
    if not args.dry_run:
        tmp=file.with_suffix(".tmp");tmp.write_text(json.dumps(state,indent=2,ensure_ascii=False)+"\n");tmp.replace(file)
    counts={}
    for row in state["sources"].values():counts[row["status"]]=counts.get(row["status"],0)+1
    print("Source status:",json.dumps(counts),"Candidates:",len(state["candidates"]))

if __name__=="__main__":main()
