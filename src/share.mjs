import {reading,shareText} from './reading.mjs';

const WIDTH = 900;
const FONT = '"Noto Sans Thai", Thonburi, Tahoma, sans-serif';

function segmenter(granularity) {
  try {
    const Segmenter = globalThis.Intl?.Segmenter;
    if (typeof Segmenter !== 'function') return null;
    const instance = new Segmenter('th',{granularity});
    return typeof instance.segment === 'function' ? instance : null;
  } catch {
    return null;
  }
}

function combiningMark(codePoint) {
  return (codePoint >= 0x0300 && codePoint <= 0x036f)
    || (codePoint >= 0x1ab0 && codePoint <= 0x1aff)
    || (codePoint >= 0x1dc0 && codePoint <= 0x1dff)
    || (codePoint >= 0x20d0 && codePoint <= 0x20ff)
    || (codePoint >= 0xfe20 && codePoint <= 0xfe2f)
    || (codePoint >= 0x0e31 && codePoint <= 0x0e3a)
    || (codePoint >= 0x0e47 && codePoint <= 0x0e4e);
}

function fallbackGraphemes(text) {
  const characters = Array.from(text);
  const clusters = [];
  for (let index = 0; index < characters.length; index++) {
    let cluster = characters[index];
    const codePoint = cluster.codePointAt(0);
    const isThaiLeadingVowel = codePoint >= 0x0e40 && codePoint <= 0x0e44;
    const nextCodePoint = characters[index + 1]?.codePointAt(0);
    if (isThaiLeadingVowel && nextCodePoint >= 0x0e01 && nextCodePoint <= 0x0e2e) {
      cluster += characters[++index];
    }
    while (index + 1 < characters.length && combiningMark(characters[index + 1].codePointAt(0))) {
      cluster += characters[++index];
    }
    clusters.push(cluster);
  }
  return clusters;
}

function segments(text, instance, fallback) {
  if (!instance) return fallback(text);
  try {
    const parts = Array.from(instance.segment(text),item=>item?.segment);
    if (parts.every(part=>typeof part==='string') && parts.join('')===text) return parts;
    return fallback(text);
  } catch {
    return fallback(text);
  }
}

function wrap(ctx,text,maxWidth) {
  const lines = [];
  let current = '';
  const words = segments(text,segmenter('word'),value=>value.match(/\s+|[^\s]+/g) ?? []);
  const graphemes = segmenter('grapheme');
  for (const word of words) {
    if (!word.trim()) {
      if (current && ctx.measureText(current+word).width <= maxWidth) current += word;
      continue;
    }
    if (ctx.measureText(current+word).width <= maxWidth) {
      current += word;
      continue;
    }
    if (current.trim()) {
      lines.push(current.trimEnd());
      current = '';
    }
    for (const letter of segments(word,graphemes,fallbackGraphemes)) {
      if (current && ctx.measureText(current+letter).width > maxWidth) {
        lines.push(current);
        current = '';
      }
      current += letter;
    }
  }
  if (current.trim()) lines.push(current.trimEnd());
  return lines;
}

function loadArt(path) {
  const image = new Image();
  image.src = path;
  return image.decode().then(()=>image);
}

export async function makePng(round) {
  const entries=reading(round);
  const images = await Promise.all(entries.map(({card})=>loadArt(card.image)));
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const items = shareText(round).flatMap((text,index) => {
    const isDetail = index > 0 && index % 2 === 0;
    const font = index === 0 ? '600 38px '+FONT : (isDetail ? '29px ' : '600 31px ')+FONT;
    ctx.font = font;
    return text.split('\n').map(part=>({
      font,lines:wrap(ctx,part,WIDTH-148),color:isDetail?'#fff2dd':'#f4cc87'
    }));
  });
  canvas.height = 404 + items.reduce((height,item)=>height+item.lines.length*48+18,0);
  const gradient = ctx.createLinearGradient(0,0,WIDTH,canvas.height);
  gradient.addColorStop(0,'#10102a');
  gradient.addColorStop(.53,'#2e194e');
  gradient.addColorStop(1,'#100b25');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,WIDTH,canvas.height);
  ctx.strokeStyle = '#c69b67';
  ctx.lineWidth = 3;
  ctx.strokeRect(28,28,WIDTH-56,canvas.height-56);
  ctx.strokeRect(39,39,WIDTH-78,canvas.height-78);
  ctx.fillStyle = '#f4cc87';
  ctx.font = '44px Georgia, serif';
  ctx.fillText('✦  ASTRAL TAROT',74,112);
  const artWidth = 96;
  const gap = 24;
  const galleryWidth = images.length*artWidth + (images.length-1)*gap;
  images.forEach((image,index)=>{
    const x=(WIDTH-galleryWidth)/2+index*(artWidth+gap);
    if(entries[index].reversed){
      ctx.save();
      ctx.translate(x+artWidth,145+144);
      ctx.rotate(Math.PI);
      ctx.drawImage(image,0,0,artWidth,144);
      ctx.restore();
    }else ctx.drawImage(image,x,145,artWidth,144);
  });
  let y = 370;
  for (const item of items) {
    ctx.font = item.font;
    ctx.fillStyle = item.color;
    for (const line of item.lines) {
      ctx.fillText(line,74,y);
      y += 48;
    }
    y += 18;
  }
  return new Promise((resolve,reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob);
    else reject(new Error('PNG export unavailable'));
  },'image/png'));
}
