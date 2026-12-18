// All rates and gaps are fractions until display. Baseline covers the full group.
export type Counts = {
  enrolled:number; baseline:number; tested:number; passed:number; failed:number; missing:number;
};
type Source = {label:string; text:string};

function group(g:Counts) {
  if (![g.enrolled,g.baseline,g.tested,g.passed,g.failed,g.missing].every(n=>Number.isSafeInteger(n)&&n>=0) ||
      !g.tested || g.baseline>g.enrolled || g.tested+g.missing!==g.enrolled || g.passed+g.failed!==g.tested)
    throw new Error("Check enrollment, unique passes, failures, missing outcomes and baseline totals.");
  const baseline=g.baseline/g.enrolled, observed=g.passed/g.tested;
  return {...g,baselineRate:baseline,observed,change:observed-baseline,attrition:g.missing/g.enrolled,
    low:g.passed/g.enrolled,high:(g.passed+g.missing)/g.enrolled};
}

// Two-sided normal tail (Abramowitz and Stegun 26.2.17).
function twoSided(z:number) {
  const x=Math.abs(z),t=1/(1+0.2316419*x);
  const tail=t*(0.319381530+t*(-0.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return Math.min(1,2*Math.exp(-x*x/2)*tail/Math.sqrt(2*Math.PI));
}

export function compareGroups(first:Counts,second:Counts, independentRandomSamples=false) {
  const a=group(first),b=group(second);
  const baseline=a.baselineRate-b.baselineRate, observed=a.observed-b.observed;
  // Opposite endpoints are attainable independently; these are identification
  // bounds, not confidence intervals. Repeated measurements need covariance.
  const low=a.low-b.high, high=a.high-b.low;
  let inference:null|{lower:number;upper:number;p:number}=null;
  if(independentRandomSamples && !a.missing && !b.missing &&
     Math.min(a.passed,b.passed,a.failed,b.failed)>=10){
    // Large-sample independent proportions: unpooled 95% CI and pooled H0 test.
    const pooled=(a.passed+b.passed)/(a.tested+b.tested);
    const se=Math.sqrt(a.observed*(1-a.observed)/a.tested+b.observed*(1-b.observed)/b.tested);
    const nullSe=Math.sqrt(pooled*(1-pooled)*(1/a.tested+1/b.tested));
    inference={lower:observed-1.95996398454*se,upper:observed+1.95996398454*se,p:twoSided(observed/nullSe)};
  }
  return {a,b,baseline,observed,low,high,change:observed-baseline,
    changeLow:low-baseline,changeHigh:high-baseline,inference};
}

function fmt(value:number,points=false){
  const n=Number((100*value).toFixed(3));
  return (points&&n>0?"+":"")+n+(points?"":"%");
}
const pp=(v:number)=>fmt(v,true);

function describe(r:ReturnType<typeof compareGroups>,base:string,follow:string){
  const {a,b}=r;
  const lines=[
    "Baseline: A "+a.baseline+"/"+a.enrolled+" ("+fmt(a.baselineRate)+"), B "+b.baseline+"/"+b.enrolled+" ("+fmt(b.baselineRate)+"). A minus B: "+pp(r.baseline)+" percentage points ["+base+"].",
    "Among those tested: A "+a.passed+"/"+a.tested+" ("+fmt(a.observed)+"), B "+b.passed+"/"+b.tested+" ("+fmt(b.observed)+"). Observed gap: "+pp(r.observed)+" percentage points ["+follow+"].",
  ];
  for (const [name,g] of [["A",a],["B",b]] as const) {
    lines.push(name+" missing: "+g.missing+"/"+g.enrolled+" ("+fmt(g.attrition)+"). Full-group range: "+g.passed+"/"+g.enrolled+" to "+(g.passed+g.missing)+"/"+g.enrolled+" ("+fmt(g.low)+" to "+fmt(g.high)+") ["+follow+"].");
  }
  lines.push("Full-group A minus B: "+pp(r.low)+" to "+pp(r.high)+" percentage points. At the lower extreme all missing A outcomes fail and all missing B outcomes pass ("+fmt(a.low)+" versus "+fmt(b.high)+"). The opposite allocation gives "+fmt(a.high)+" versus "+fmt(b.low)+".");
  if(r.low<0 && r.high>0)lines.push("Either group could lead.");
  lines.push("Descriptive change from baseline: A "+pp(a.change)+", B "+pp(b.change)+" percentage points. Difference in changes: "+pp(r.change)+" percentage points. Subtracting the baseline gap from both full-group endpoints gives "+pp(r.changeLow)+" to "+pp(r.changeHigh)+" percentage points.");
  if(a.missing||b.missing)lines.push("The observed changes compare different sets of participants. These ranges reflect missing outcomes, not sampling uncertainty.");
  if(r.inference){
    const {lower,upper,p}=r.inference;
    lines.push("Independent-sample follow-up gap: approximate 95% confidence interval "+pp(lower)+" to "+pp(upper)+" percentage points. Two-sided pooled z test: "+(p<0.0001?"p < 0.0001":"p = "+p.toFixed(4))+".");
  }
  return lines;
}

const invalid="The two-group records are incomplete or inconsistent. Check the original totals before interpreting this comparison.";
function parseCSV(text:string){
  const rows=text.trim().split(/\r?\n/);
  if(rows[0].trim().toLowerCase()!=="group,enrolled,baseline_passed,tested,unique_passed,failed,missing")return;
  if(rows.length!==3)throw new Error(invalid);
  return ["A","B"].map(name=>{
    const row=rows.find(line=>line.startsWith(name+","));
    if(!row||!/^([AB])(?:,\d+){6}$/.test(row))throw new Error(invalid);
    const [enrolled,baseline,tested,passed,failed,missing]=row.split(",").slice(1).map(Number);
    return {enrolled,baseline,tested,passed,failed,missing};
  });
}

export function groupReport(sources:Source[]){
  const audits=sources.filter(s=>/\b[AB] enrolled \d+/i.test(s.text)&&/\b[AB] follow[- ]up:/i.test(s.text));
  const csv=sources.filter(s=>/^group,enrolled,baseline_passed,/i.test(s.text.trim()));
  if(!csv.length&&!audits.length)return;
  try {
    if(csv.length+audits.length!==1)throw new Error(invalid);
    const audit=csv[0]??audits[0];
    const protocol=csv.length?csv:sources.filter(s=>/\bbaseline:\s*A had \d+/i.test(s.text));
    if(protocol.length!==1)throw new Error(invalid);
    const base=protocol[0];
    const groups=csv.length?parseCSV(audit.text):["A","B"].map(name=>{
      const one=(s:string,pattern:string)=>{
        const matches=[...s.matchAll(new RegExp("\\b"+name+" "+pattern,"gi"))];
        if(matches.length!==1)throw new Error(invalid);
        return matches[0].slice(1).map(Number);
      };
      const [enrolled]=one(audit.text,"enrolled (\\d+)\\b");
      const [tested,passed,failed,missing]=one(audit.text,"follow[- ]up:\\s*(\\d+) tested, (\\d+) unique passes, (\\d+) failures, (\\d+) outcomes unknown\\b");
      const [baseline,n]=one(base.text,"had (\\d+)(?: passes)? among (\\d+)\\b");
      if(n!==enrolled)throw new Error(invalid);
      return {enrolled,baseline,tested,passed,failed,missing};
    });
    if(!groups)throw new Error(invalid);
    const random=csv.length>0 && sources.some(s=>s.text.trim()==="Design: independent random samples.");
    const result=compareGroups(groups[0],groups[1],random);
    const lines=describe(result,base.label,audit.label);
    for (const [name,g] of [["A",result.a],["B",result.b]] as const){
      const duplicate=audit.text.match(new RegExp("\\b(\\d+|one|two|three|four|five|six|seven|eight|nine|ten) (?:extra )?duplicate "+name+" pass entries","i"));
      if(!duplicate)continue;
      const count=/^\d+$/.test(duplicate[1])?Number(duplicate[1]):"zero one two three four five six seven eight nine ten".split(" ").indexOf(duplicate[1].toLowerCase());
      const raw=new RegExp("\\b"+name+" had (\\d+) pass entries among (\\d+) tested","i");
      const records=sources.filter(s=>raw.test(s.text));
      if(records.length!==1)throw new Error(invalid);
      const match=records[0].text.match(raw)!;
      if(Number(match[1])-count!==g.passed||Number(match[2])!==g.tested)throw new Error(invalid);
      lines.splice(1,0,name+": "+match[1]+" entries ["+records[0].label+"] minus "+count+" duplicates gives "+g.passed+" unique passes ["+audit.label+"].");
    }
    if(/no random assignment/i.test(base.text))lines.push("Without random assignment, the comparison alone cannot establish causation ["+base.label+"].");
    return {lines,result};
  }catch{return {lines:[invalid],result:null};}
}
