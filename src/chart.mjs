// Geocentric apparent longitudes referred to the true ecliptic/equinox of date.
// Only this module imports the pinned astronomy implementation.
import {Body, Ecliptic, GeoVector, MakeTime, SiderealTime, e_tilt}
  from '../vendor/astronomy-engine-2.1.19/astronomy.mjs';
import {birthWindow} from './birth.mjs';

export const bodyNames={
  Sun:'ดวงอาทิตย์',Moon:'ดวงจันทร์',Mercury:'ดาวพุธ',Venus:'ดาวศุกร์',Mars:'ดาวอังคาร',
  Jupiter:'ดาวพฤหัสบดี',Saturn:'ดาวเสาร์',Uranus:'ดาวยูเรนัส',Neptune:'ดาวเนปจูน',Pluto:'ดาวพลูโต'
};
export const bodies=Object.keys(bodyNames);
export const angleNames={0:'กุม',60:'หกสิบองศา',90:'ฉาก',120:'ตรีโกณ',180:'เล็ง'};
export const orbLimit=5;
const stepMs=1800000, radians=Math.PI/180;
const cuspGuard=0.02;
// Conservative motion allowances (deg/day) for the gap to the nearest sample.
// They widen the possible interval. These are engineering margins, not error bars.
const speed={Sun:1.2,Moon:18,Mercury:3,Venus:2,Mars:1.2,Jupiter:.5,Saturn:.3,Uranus:.2,Neptune:.2,Pluto:.2};
export const circle=x=>((x%360)+360)%360;
const delta=(a,b)=>circle(a-b+180)-180;
export const separation=(a,b)=>Math.abs(delta(a,b));
export const signIndex=lon=>Math.floor(circle(lon)/30)%12;

export function longitudes(ms) {
  const time=MakeTime(new Date(ms));
  return bodies.map(key=>Ecliptic(GeoVector(Body[key],time,true)).elon);
}

// Extended angles may exceed 360 or be negative. The span covered in 50h
// is less than 180 degrees even for the Moon. Do not take min/max across 0°.
export function rangeOf(samples,margin=0) {
  const start=samples[0];
  const path=samples.map(x=>start+delta(x,start));
  const low=Math.min(...path)-margin, high=Math.max(...path)+margin;
  const signs=[];
  for(let i=Math.floor(low/30);i<=Math.floor(high/30);i++) signs.push((i+12)%12);
  return {low,high,signs,sign:signs.length===1?signs[0]:null};
}

// Intersect the true ecliptic of date with the local geometric horizon.
// Choose the eastern solution. Above 66° the polar geometry is not supported.
export function risingPoint(ms,coords) {
  if (!coords || Math.abs(coords.latitude)>=66) return null;
  const time=MakeTime(new Date(ms));
  const theta=(SiderealTime(time)*15+coords.longitude)*radians;
  const eps=e_tilt(time).tobl*radians;
  const phi=coords.latitude*radians;
  const x=Math.cos(theta);
  const y=Math.sin(theta)*Math.cos(eps)+Math.tan(phi)*Math.sin(eps);
  let lambda=Math.atan2(x,-y);
  const east=Math.cos(theta)*Math.sin(lambda)*Math.cos(eps)-Math.sin(theta)*Math.cos(lambda);
  if (east<0) lambda+=Math.PI;
  return circle(lambda/radians);
}

export function aspectBetween(a,b) {
  // The smallest angular separation is Lipschitz in both arguments even
  // across 0° and 180°. Use the complete envelope, not a noon sample.
  const middle=separation((a.low+a.high)/2,(b.low+b.high)/2);
  const radius=(a.high-a.low+b.high-b.low)/2;
  const low=Math.max(0,middle-radius),high=Math.min(180,middle+radius);
  for(const angle of [0,60,90,120,180]) {
    const maxOrb=Math.max(Math.abs(low-angle),Math.abs(high-angle));
    if(maxOrb<=orbLimit+1e-9) return {a:a.body,b:b.body,angle,low,high,maxOrb};
  }
  return null;
}

export function computeChart(input,now=Date.now()) {
  const {earliestMs,latestMs,knownTime,offsetMinutes,coordinates}=birthWindow(input);
  if(earliestMs>now) throw new RangeError('วันหรือเวลาเกิดยังมาไม่ถึงค่ะ กรุณาตรวจปีและเขตเวลาอีกครั้ง');
  const finish=Math.min(now,latestMs);
  const exact=knownTime && offsetMinutes!==null;
  const span=finish-earliestMs;
  const steps=exact?0:Math.max(1,Math.ceil(span/stepMs));
  const samples=[];
  for(let i=0;i<=steps;i++) samples.push(longitudes(earliestMs+(steps?Math.round(i*span/steps):0)));
  const asc=exact?risingPoint(earliestMs,coordinates):null;
  const rising=asc===null?null:{longitude:asc,...rangeOf([
    asc,risingPoint(earliestMs-60000,coordinates),risingPoint(earliestMs+60000,coordinates)
  ],.05)};
  const houses=rising && rising.sign!==null?Array.from({length:12},(_,i)=>(i+rising.sign)%12):null;
  const positions=bodies.map((body,i)=>{
    const track=samples.map(row=>row[i]);
    const margin=exact?0:speed[body]*span/steps/2/86400000;
    const band=rangeOf(track,margin+cuspGuard);
    // For a known instant use the actual separation for aspects. The small
    // guard above only prevents categorical readings of borderline signs.
    const measured=exact?{low:track[0],high:track[0]}:{};
    const house=houses && band.sign!==null?(band.sign-rising.sign+12)%12+1:null;
    return {body,...band,...measured,longitude:exact?track[0]:null,house};
  });
  const aspects=[];
  for(let i=0;i<positions.length;i++) for(let j=i+1;j<positions.length;j++) {
    const candidate=aspectBetween(positions[i],positions[j]);
    if(candidate)aspects.push(candidate);
  }
  aspects.sort((a,b)=>a.maxOrb-b.maxOrb);
  return {positions,aspects,rising,houses,knownTime,zoneKnown:offsetMinutes!==null,exact,
    placeKnown:coordinates!==null,clipped:finish<latestMs,sampleCount:samples.length};
}
