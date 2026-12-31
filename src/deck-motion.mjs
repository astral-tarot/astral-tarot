// The model owns the permutation. Unrevealed nodes are paired by the previous
// private order in memory only; DOM attributes always describe public slots.
let active;

export function settleDeckMotion() {
  if (!active) return;
  const {grid, animations, kind} = active;
  active = null;
  if (kind==='shuffle') grid.removeAttribute('aria-busy');
  for (const animation of animations) animation.cancel();
  return kind;
}

const translation = (x, y) => 'translate3d('+x+'px,'+y+'px,0)';

function frame(grid, bar, enter=false) {
  const room = Math.min(84, innerHeight * .20);
  const top = grid.getBoundingClientRect().top;
  if (top > innerHeight - room || (enter && top < 0)) {
    window.scrollBy(0, top - bar.getBoundingClientRect().height - 8);
  }
  return {top:Math.max(0,bar.getBoundingClientRect().bottom), bottom:innerHeight};
}

function animateDeck(grid, kind, items, keyframes, timing) {
  const animations = [];
  try {
    for (const [i, item] of items.entries()) {
      animations.push(item.element.animate(keyframes(item,i),timing(i)));
    }
  } catch {
    for (const animation of animations) {
      animation.finished?.catch(()=>{});
      animation.cancel();
    }
    return;
  }
  if (!animations.length) return;
  const job = {grid,animations,kind};
  active = job;
  if (kind==='shuffle') grid.setAttribute('aria-busy','true');
  // Completion clears only the effect. Slots already match the committed order.
  Promise.allSettled(animations.map(animation=>animation.finished)).then(()=>{
    if (active===job) settleDeckMotion();
  });
}

function canAnimate(element, level) {
  return (level==='full' || level==='light') && !document.hidden
    && typeof element?.animate==='function' && typeof Promise.allSettled==='function';
}

export function dealDeck(grid, level, bar) {
  settleDeckMotion();
  const faces = Array.from(grid.children,card=>card.querySelector('img'));
  if (!canAnimate(faces[0],level)) return;
  const viewport = frame(grid,bar,true);
  const full = level==='full', limit = innerWidth < 500 ? 14 : 24;
  const middle = innerWidth / 2;
  const items = faces.map(element=>({element,rect:element.getBoundingClientRect()}))
    .filter(({rect})=>rect.bottom>viewport.top && rect.top<viewport.bottom)
    .slice(0,limit);
  // Animate the existing face-down image. The slot button and its number stay
  // anchored so a first tap can interrupt and select that slot immediately.
  animateDeck(grid,'deal',items,({rect})=>{
    const distance = middle - (rect.left + rect.width / 2);
    const x = Math.sign(distance) * Math.min(Math.abs(distance),full ? 23 : 9);
    const y = -Math.min(rect.height * (full ? .52 : .24),full ? 58 : 22);
    return [
      {transform:translation(x,y)+' scale('+(full ? .91 : .97)+')',opacity:full ? .55 : .82},
      {transform:translation(0,0)+' scale(1)',opacity:1}
    ];
  },i=>({
    duration:full ? 495 : 250,delay:i*(full ? 13 : 4),
    easing:'cubic-bezier(.22,.68,.24,1)',fill:'both'
  }));
}

function startShuffle(grid, cards, newSlots, rects, viewport, level) {
  const limit = innerWidth < 500 ? 14 : 24;
  const visible = r => r.bottom > viewport.top && r.top < viewport.bottom;
  const moves = newSlots.flatMap((from,to)=>{
    if (from===to) return [];
    const a = rects[from], b = rects[to];
    const leaves = visible(a), arrives = visible(b);
    return leaves || arrives ? [{element:cards[from],a,b,rank:leaves && arrives ? 0 : arrives ? 1 : 2}] : [];
  }).sort((a,b)=>a.rank-b.rank).slice(0,limit);
  const full = level==='full';
  animateDeck(grid,'shuffle',moves,({a,b},i)=>{
    const x = a.left-b.left, y = a.top-b.top;
    // Keep the beginning and end of long crossings visible around each row.
    const travel = Math.min(.23, (a.height*.62)/Math.max(a.height,Math.hypot(x,y)));
    const lift = full ? 9+(i%3)*4 : 0;
    const initial = {transform:translation(x,y),opacity:1,offset:0};
    const final = {transform:translation(0,0),opacity:1,offset:1};
    return full ? [
      initial,
      {transform:translation(x*(1-travel),y*(1-travel)-lift),opacity:.96,offset:.23},
      {transform:translation(x*travel,y*travel-lift),opacity:.91,offset:.68},
      final
    ] : [initial,final];
  },i=>({
    duration:full ? 775 : 400,delay:full ? (i%5)*15 : 0,
    easing:full ? 'cubic-bezier(.34,.13,.26,1)' : 'ease-out',fill:'both'
  }));
}

export function moveDeck(grid, previous, next, level, bar) {
  settleDeckMotion();
  const cards = Array.from(grid.children);
  const viewport = canAnimate(cards[0],level) ? frame(grid,bar) : null;
  const rects = viewport ? cards.map(card=>card.getBoundingClientRect()) : [];
  const oldSlot = new Map(previous.map((id,slot)=>[id,slot]));
  const newSlots = next.map(id=>oldSlot.get(id));
  const focused = cards.indexOf(document.activeElement);
  const roving = focused>=0 ? focused : Math.max(0,cards.findIndex(card=>card.tabIndex===0));
  const fragment = document.createDocumentFragment();
  for (const [slot,from] of newSlots.entries()) {
    const card = cards[from];
    card.dataset.slot = String(slot);
    card.setAttribute('aria-label','ไพ่ตำแหน่ง '+(slot+1));
    card.querySelector('.card-number').textContent = String(slot+1);
    card.tabIndex = slot===roving ? 0 : -1;
    card.classList.remove('is-picked');
    fragment.append(card);
  }
  grid.append(fragment);
  if (focused>=0) grid.children[roving].focus({preventScroll:true});
  if (viewport) startShuffle(grid,cards,newSlots,rects,viewport,level);
}

