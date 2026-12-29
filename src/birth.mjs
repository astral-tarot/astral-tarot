// Input boundary for an offline chart. Civil dates are Gregorian in both eras.
// Nickname and any other free text are deliberately absent from the output.
const minute=60000, day=1440*minute;
function requireInput(ok,message) {
  if(!ok) throw new RangeError(message);
}
function numberPart(value,min,max,field) {
  const str=String(value??'').trim();
  const n=Number(str);
  requireInput(/^\d{1,4}$/.test(str)&&Number.isInteger(n)&&n>=min&&n<=max,'กรุณาตรวจ'+field+'อีกครั้งค่ะ');
  return n;
}
function offsetOf(zone,offset,year) {
  if(zone==='unknown') return null;
  if(zone==='thailand') {
    requireInput(year>=1921,'ปีนี้อยู่ก่อนช่วงเวลามาตรฐานไทยที่รองรับ กรุณาใส่ค่า UTC จากหลักฐานในวันเกิดหรือเลือกไม่ทราบค่ะ');
    return 420;
  }
  requireInput(zone==='manual','กรุณาเลือกเขตเวลาหรือเลือกไม่ทราบค่ะ');
  const m=/^([+-])(\d{2}):([0-5]\d)$/.exec(String(offset??'').trim());
  requireInput(m,'ใส่ส่วนต่างเวลาจาก UTC ในวันเกิด เช่น +05:30 หรือ -04:00 ค่ะ');
  const z=(m[1]==='-'?-1:1)*(Number(m[2])*60+Number(m[3]));
  requireInput(z>=-720&&z<=840&&m[0]!=='-00:00','โปรดตรวจส่วนต่างเวลาจาก UTC ระหว่าง −12:00 ถึง +14:00 ค่ะ');
  return z;
}
function coordinate(raw,max) {
  const str=String(raw??'').trim();
  const n=Number(str);
  requireInput(/^[+-]?\d{1,3}(?:\.\d+)?$/.test(str)&&Math.abs(n)<=max,'ตรวจละติจูดและลองจิจูดเป็นองศาทศนิยมให้ครบทั้งคู่ค่ะ');
  return n;
}
export function birthWindow(input) {
  const {era,year,month,day:date,time,zone,offset,location,latitude,longitude}=input;
  requireInput(era==='BE'||era==='CE','กรุณาระบุปี พ.ศ. หรือ ค.ศ. ค่ะ');
  const y=numberPart(year,1,9999,'ปีเกิด')-(era==='BE'?543:0);
  requireInput(y>=1900&&y<=2100,'รองรับปี ค.ศ. 1900–2100 หรือ พ.ศ. 2443–2643 ค่ะ');
  const mo=numberPart(month,1,12,'เดือนเกิด'),d=numberPart(date,1,31,'วันเกิด');
  const midnight=Date.UTC(y,mo-1,d);
  requireInput(new Date(midnight).getUTCDate()===d,'วันที่นี้ไม่มีในเดือนและปีที่เลือกค่ะ');
  const z=offsetOf(zone,offset,y);
  const knownTime=time!==null;
  requireInput(!knownTime||typeof time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time),'กรอกเวลาแบบ 24 ชั่วโมง หรือเลือกไม่ทราบเวลาเกิดค่ะ');
  const local=midnight+(knownTime?(Number(time.slice(0,2))*60+Number(time.slice(3)))*minute:0);
  // A conservative envelope, including civil UTC+14 through UTC-12 when unknown.
  const earliestMs=local-(z??840)*minute;
  const latestMs=local+(knownTime?0:day-1)-(z??-720)*minute;
  requireInput(location==='unknown'||location==='coordinates','เลือกไม่ทราบสถานที่หรือใส่พิกัดค่ะ');
  const coordinates=location==='coordinates'?{latitude:coordinate(latitude,90),longitude:coordinate(longitude,180)}:null;
  return {earliestMs,latestMs,knownTime,offsetMinutes:z,coordinates};
}
