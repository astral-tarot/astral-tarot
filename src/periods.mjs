import {tarot,topics} from './decks.mjs';
import {guide} from './guide.mjs';

// Periods use civil dates in Thailand (fixed UTC+7). Numeric UTC methods
// avoid the device's zone, DST and locale-specific calendars.
const dayMs=86400000;
const shift=7*3600000;
const pad=n=>String(n).padStart(2,'0');
function label(day) {
  const d=new Date(day*dayMs);
  return d.getUTCDate()+' '+['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'][d.getUTCMonth()]+' '+(d.getUTCFullYear()+543);
}
export const periods=['day','week','month'];
export const periodNames={day:'รายวัน',week:'รายสัปดาห์',month:'รายเดือน'};
export function windowFor(kind,now=new Date()) {
  const d=new Date(now.getTime()+shift);
  if(!periods.includes(kind)||!Number.isFinite(d.getTime()))throw new RangeError('Invalid period');
  const y=d.getUTCFullYear(),m=d.getUTCMonth();
  let start=Math.floor(d.getTime()/dayMs),end=start+1,serial=start;
  if(kind==='week'){
    start-=(d.getUTCDay()+6)%7;
    end=start+7; serial=(start+3)/7;
  }else if(kind==='month'){
    start=Date.UTC(y,m,1)/dayMs; end=Date.UTC(y,m+1,1)/dayMs;
    serial=(y-1970)*12+m;
  }
  const first=new Date(start*dayMs);
  const key=kind+'-'+first.getUTCFullYear()+'-'+pad(first.getUTCMonth()+1)+'-'+pad(first.getUTCDate());
  return {key,start:start*dayMs-shift,end:end*dayMs-shift,serial,
    label:label(start)+(end===start+1?'':' – '+label(end-1))};
}

// A common editorial calendar, not a simulated random draw. All three
// offsets are different multiples of three. Adjacent periods therefore
// share no card. The date is the sole input, even after clock corrections.
const mod=(n,m)=>((n%m)+m)%m;
export function periodCards(kind,now=new Date()){
  const span=windowFor(kind,now),sector=periods.indexOf(kind);
  const serial=span.serial,cycle=Math.floor(serial/78);
  const first=mod(17*serial+23*sector+5,78);
  const offsets=[0,1+4*sector+mod(cycle+serial,4),13+mod(5*serial+Math.floor(cycle/4),13)];
  return {...span,cards:offsets.map(n=>tarot[mod(first+3*n,78)])};
}

const plan={
  day:['วันนี้','จุดตั้งต้น','เรื่องที่อาจสะดุด','สิ่งที่ทำได้ก่อนจบวัน','เย็นนี้'],
  week:['สัปดาห์นี้','ต้นสัปดาห์','กลางสัปดาห์','ก่อนจบสัปดาห์','ก่อนวันจันทร์หน้า'],
  month:['เดือนนี้','ต้นเดือน','กลางเดือน','ช่วงปลายเดือน','ก่อนขึ้นเดือนใหม่']
};
const timing={
  overview:['ให้เลือกแค่เรื่องเดียวที่คุณจัดการได้ทันที','ลองวางเรื่องสำคัญไว้ต้นสัปดาห์ แล้วเผื่อเวลาปรับแผน','เลือกสิ่งที่อยากเห็นเปลี่ยนแปลง จดจุดเริ่มไว้เทียบตอนสิ้นเดือน'],
  work:['เลือกงานที่ทำให้ขั้นต่อไปเดินได้หนึ่งชิ้น','ตกลงเป้าหมายกับคนที่ทำงานด้วย แล้วนัดเช็กความคืบหน้ากลางสัปดาห์','เทียบภาระงานกับเวลาที่มี แล้วแบ่งรอบส่งให้คนรับงานเห็นตรงกัน'],
  love:['เริ่มจากบทสนทนาที่ทั้งสองฝ่ายมีเวลาฟัง','หาเวลาที่ตรงกันสักครั้งเพื่อถามว่าต่างคนอยากดูแลความสัมพันธ์อย่างไร','มองสิ่งที่เกิดซ้ำหลายครั้ง แล้วแยกออกจากความรู้สึกในวันเดียว'],
  money:['เลือกตรวจรายจ่ายที่กำลังจะจ่ายวันนี้หนึ่งรายการ','เทียบยอดที่ต้องจ่ายกับวันที่เงินเข้าตลอดเจ็ดวันนี้','ทำเครื่องหมายวันครบกำหนดบนปฏิทินแล้วเผื่อรายจ่ายที่ไม่ได้เกิดทุกเดือน']
};
export function periodReading(kind,topic,now=new Date()) {
  if(!Object.prototype.hasOwnProperty.call(topics,topic))throw new RangeError('Invalid topic');
  const span=periodCards(kind,now);
  const [when,first,middle,end,review]=plan[kind];
  const items=span.cards.map((card,i)=>{
    const g=guide.get(card.id),lens=g.lenses[topic];
    const line=i===0?lens.perspective:i===1?g.caution+' เช่น '+lens.scene:card.meanings[topic];
    return {card,position:[first,middle,end][i],line,focus:lens.focus,question:g.question};
  });
  const intro=when+' แม่หมอชวนคุณ'+items[0].focus+'ค่ะ '+timing[topic][periods.indexOf(kind)];
  const wrap=review+' ลองทบทวนดูนะคะว่า เมื่อคุณลอง'+items[2].focus+'แล้ว มีอะไรเปลี่ยนไปบ้าง ถ้ายังติดขัด ลองกลับมาถามตัวเองว่า “'+items[1].question+'?”';
  return {...span,items,intro,wrap};
}
