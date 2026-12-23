const $ = selector => document.querySelector(selector)
const $$ = selector => [...document.querySelectorAll(selector)]
const icons = {
  search: '<circle cx="10.7" cy="10.7" r="7.7"/><path d="m16.5 16.5 5 5"/>',
  bookmark: '<path d="M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.5L5 21Z"/>',
  play: '<path fill="currentColor" stroke="none" d="M5 4.3c0-1.6 1.6-2.5 3-1.7L21 10.3a2 2 0 0 1 0 3.4L8 21.4c-1.4.8-3-.1-3-1.7Z"/>',
  star: '<path fill="currentColor" stroke="none" d="M11 2.4a1.1 1.1 0 0 1 2 0l2.7 5.7 6.2.9a1.1 1.1 0 0 1 .6 1.9L18 15.2l1.1 6.1a1.1 1.1 0 0 1-1.6 1.1L12 19.5l-5.5 2.9a1.1 1.1 0 0 1-1.6-1.1L6 15.2l-4.5-4.3A1.1 1.1 0 0 1 2.1 9l6.2-.9Z"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5m0-9v.4"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  home: '<path d="m3 10 9-8 9 8v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1Z"/>',
  shuffle: '<path d="M3 6h3c4 0 8 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3M14 9q2-3 4-3h3m-3-3 3 3-3 3"/>',
  history: '<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2"/>',
  check: '<path d="m4 12 5 5L20 6"/>'
}
function icon(name) {
  return `<svg class="icon ${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`
}
$$('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))

const modal = $('#modal')
const query = $('#query')
const genre = $('#genre')
const order = $('#order')
const slides = [8,0,1,2]
let current = 0
let page = ''
let timer
let view = ''
let request
const ratings = new Map()

function read(key) {
  try {
    const ids = JSON.parse(localStorage.getItem('kadr.'+key))
    if (Array.isArray(ids)) return ids.filter(id => Number.isInteger(id) && movies[id])
  } catch {}
  return []
}
function write(key, value) {
  try { localStorage.setItem('kadr.'+key,JSON.stringify(value)) }
  catch { if (key === 'saved') toast('Изменения сохранятся до перезагрузки') }
}
let saved = read('saved')
let recent = read('recent')
function toast(message) {
  const box = $('#toast')
  box.textContent = message
  box.classList.add('visible')
  clearTimeout(timer)
  timer = setTimeout(()=>box.classList.remove('visible'),2200)
}
function mark(m) {
  const active = saved.includes(m.id)
  return `<button data-go="save" data-id="${m.id}" class="save" aria-pressed="${active}" aria-label="${active?'Убрать из избранного':'В избранное'} · ${m.title}">${icon('bookmark')}</button>`
}
function save(m) {
  const on = !saved.includes(m.id)
  saved = on ? [m.id,...saved] : saved.filter(id=>id!==m.id)
  $$(`[data-go="save"][data-id="${m.id}"]`).forEach(el=>{
    el.setAttribute('aria-pressed',String(on))
    el.setAttribute('aria-label',(on?'Убрать из избранного':'В избранное')+' · '+m.title)
  })
  if (page==='saved') renderGrid()
  if (modal.open) $('#saved-status').textContent = on ? 'Добавлено в избранное' : 'Удалено из избранного'
  else toast(on ? 'Добавлено в избранное' : 'Удалено из избранного')
  write('saved',saved)
}
function score(m) {
  return `<span class="score">${icon('star')}<span data-score="${m.id}">${(ratings.get(m.id)??m.rating).toFixed(1)}</span></span>`
}
function meta(m) {
  return `<div class="meta">${score(m)}<span>${m.year}</span><span>${m.genres[0]}</span><span>${Math.floor(m.minutes/60)} ч ${m.minutes%60} мин</span><small>${m.age}+</small></div>`
}
function actions(m,full=false) {
  return `<div class="actions"><button class="primary" data-go="play" data-id="${m.id}">${icon('play')}Смотреть трейлер</button>
    ${full?'':`<button class="glass" data-go="detail" data-id="${m.id}">${icon('info')}О фильме</button>`}${mark(m)}</div>`
}
function control(action,dir,label) {
  return `<button class="circle" data-go="${action}" data-dir="${dir}" aria-label="${label}">${icon(dir===1?'right':'left')}</button>`
}
function setupHero(){
  $('#art').innerHTML = slides.map(id=>`<img alt="" src="${movies[id].backdrop}">`).join('')
  $('#switcher').innerHTML = control('slide',-1,'Предыдущий фильм')+
    slides.map((id,i)=>`<button class="thumb" data-go="pick" data-id="${i}" aria-label="${movies[id].title}"><img alt="" src="${movies[id].backdrop}"></button>`).join('')+
    control('slide',1,'Следующий фильм')
  $('#rain').innerHTML = Array.from({length:85},()=>`<i style="left:${Math.random()*100}%;animation-delay:-${Math.random()*2}s;animation-duration:${.65+Math.random()*.6}s;opacity:${.05+Math.random()*.19}"></i>`).join('')
  showSlide(0)
}
function showSlide(index){
  current = (index+slides.length)%slides.length
  const m = movies[slides[current]]
  $$('#art img').forEach((el,i)=>el.classList.toggle('on',i===current))
  $$('.thumb').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===current)))
  $('#rain').hidden = ![8,2].includes(m.id)
  const title = [
    '<img src="img/title.svg" alt="Бегущий по лезвию 2049">',
    'ДЮНА<small>Часть вторая</small>',
    'Интерстеллар',
    'Бэтмен'
  ][current]
  const intro = [
    'Офицер Кей раскрывает тайну, которая может изменить судьбу людей и репликантов.',
    'Пол Атрейдес объединяется с фрименами и встаёт перед выбором между любовью и судьбой вселенной.',
    'Команда исследователей отправляется за пределы нашей галактики в поисках нового дома для человечества.',
    'Таинственные шифры ведут Бэтмена в самое сердце преступного мира Готэма.'
  ]
  $('#feature').innerHTML = `<h1 class="title t${current}">${title}</h1>${meta(m)}<p>${intro[current]}</p>${actions(m)}`
}
function card(m,index) {
  return `<article style="--delay:${Math.min(index,7)*42}ms">
    <button class="movie" data-go="detail" data-id="${m.id}">
      <span class="poster"><img src="${m.poster}" alt="" loading="lazy">${score(m)}<span class="more">${icon('info')}О фильме</span></span>
      <strong>${m.title}</strong><span class="sub">${m.year} · ${m.genres[0]}</span>
    </button>${mark(m)}</article>`
}
function shelf(name,ids) {
  return `<section class="shelf"><div class="row"><h2>${name}</h2><div class="pair">${control('scroll',-1,'Листать назад')}${control('scroll',1,'Листать вперёд')}</div></div>
    <div class="rail">${ids.map((id,i)=>card(movies[id],i)).join('')}</div></section>`
}
function renderHome() {
  $('#shelves').innerHTML = shelf('Сейчас в тренде',[0,1,2,4,3,5,8,7,10,13])+
    shelf('Кино на вечер',[7,14,9,11,13,6,12,15,3])+
    shelf('За пределами реальности',[5,8,15,1,11,0,14])
}
function scrollShelf(el){
  const rail = el.closest('.shelf').querySelector('.rail')
  const dir = Number(el.dataset.dir)
  const end = rail.scrollWidth-rail.clientWidth
  const dx = rail.children[1].offsetLeft - rail.children[0].offsetLeft
  const target = rail.scrollLeft + dir*dx*Math.max(1,Math.floor(rail.clientWidth/dx))
  rail.scrollLeft = dir>0 && rail.scrollLeft>=end-2 ? 0 : dir<0 && rail.scrollLeft<2 ? end : target
}
const normalize = s => s.toLowerCase().replace(/ё/g,'е').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zа-я0-9]/g,'')
const genres = [...new Set(movies.flatMap(m=>m.genres))].sort((a,b)=>a.localeCompare(b,'ru'))
genres.forEach(name=>genre.add(new Option(name,name)))
function renderGrid(){
  const term = normalize(query.value)
  const list = page==='saved' ? saved.map(id=>movies[id]) : page==='history' ? recent.map(id=>movies[id]) : movies
  const filtered = list.filter(m=>(!genre.value||m.genres.includes(genre.value))&&
      [m.title,m.original,m.director,m.cast,String(m.year)].some(s=>normalize(s).includes(term)))
  if(order.value==='rating') filtered.sort((a,b)=>(ratings.get(b.id)??b.rating)-(ratings.get(a.id)??a.rating))
  if(order.value==='year') filtered.sort((a,b)=>b.year-a.year)
  if(order.value==='title') filtered.sort((a,b)=>a.title.localeCompare(b.title,'ru'))
  $('#clear').hidden = page!=='history'||!recent.length
  $('#reset').hidden = !query.value&&!genre.value&&order.value==='popular'
  $('.filters').hidden = !list.length
  $('.query').hidden = !list.length
  const empty = list.length ? 'Ничего не найдено' : page==='saved' ? 'В избранном пока нет фильмов' : 'История пока пуста'
  $('#results').innerHTML = filtered.length ? `<div class="grid">${filtered.map(card).join('')}</div>` :
    `<div class="empty"><h2>${empty}</h2><button class="glass" data-go="${list.length?'reset':'catalog'}">${list.length?'Сбросить фильтры':'Перейти в каталог'}</button></div>`
}
function reset(){
  query.value=''
  genre.value=''
  order.value='popular'
  renderGrid()
}
function route(){
  const names = {catalog:'Каталог',saved:'Избранное',history:'История просмотров',search:'Поиск'}
  const hash = location.hash.slice(1)
  page = Object.hasOwn(names,hash) ? hash : 'home'
  if(modal.open) modal.close()
  menu(false)
  $('#home').hidden = page!=='home'
  $('#library').hidden = page==='home'
  $$('nav a').forEach(a=>a.hash==='#'+page ? a.setAttribute('aria-current','page') : a.removeAttribute('aria-current'))
  document.title = (names[page]||'Главная')+' · Кадр'
  window.scrollTo(0,0)
  if(page!=='home') {
    $('#page-title').textContent=names[page]
    order.options[0].text = ['history','saved'].includes(page)?'Сначала новые':'По популярности'
    reset()
    if(page==='search') query.focus({preventScroll:true})
  }
}
function menu(open){
  $('#menu').hidden=!open
  $('#profile').setAttribute('aria-expanded',String(open))
}
async function randomMovie(){
  if(location.hostname==='localhost'||location.hostname==='127.0.0.1'){
    try {
      const response=await fetch('/api/random',{cache:'no-store',signal:AbortSignal.timeout(1800)})
      if(response.ok){
        const {id}=await response.json()
        if(Number.isInteger(id)&&movies[id]) return details(movies[id])
      }
    } catch {}
  }
  return details(movies[Math.floor(Math.random()*movies.length)])
}
function remember(m){
  recent = [m.id,...recent.filter(id=>id!==m.id)]
  write('recent',recent)
}
const closeButton = '<button class="circle close-modal" aria-label="Закрыть" data-go="close">'+icon('close')+'</button>'
function openDialog(html) {
  request?.abort()
  modal.innerHTML = closeButton+html
  if(!modal.open) modal.showModal()
  modal.scrollTop=0
  $('.close-modal').focus({preventScroll:true})
}
async function details(m) {
  remember(m)
  view='details'
  openDialog(`<div class="detail">
    <img class="cover" src="${m.poster}" alt="">
    <div><h2 id="modal-title">${m.title}</h2><p class="original">${m.original}</p>${meta(m)}
    <p class="synopsis">${m.plot}</p>
    <dl><dt>Режиссёр</dt><dd>${m.director}</dd><dt>В ролях</dt><dd>${m.cast}</dd>
    <dt>Жанры</dt><dd>${m.genres.join(', ')}</dd></dl>
    <div id="api" role="status">Обновляем данные фильма…</div>
    ${actions(m,true)}<span id="saved-status" role="status"></span></div></div>`)
  const controller = new AbortController()
  request = controller
  const timeout = setTimeout(()=>controller.abort(),5500)
  const status = $('#api')
  try {
    const response = await fetch('https://v3-cinemeta.strem.io/meta/movie/'+m.imdb+'.json',{signal:controller.signal})
    if(!response.ok) throw new Error('HTTP '+response.status)
    const {meta:data} = await response.json()
    const value = Number(data?.imdbRating)
    if(!Number.isFinite(value)||value<=0||value>10) throw new Error('Нет оценки')
    ratings.set(m.id,value)
    $$(`[data-score="${m.id}"]`).forEach(node=>node.textContent=value.toFixed(1))
    status.textContent='IMDb '+value.toFixed(1)+' · Cinemeta'+(data.awards?' · '+String(data.awards).slice(0,100):'')
  } catch {
    status.innerHTML='Локальные данные · <button data-go="detail" data-id="'+m.id+'">Обновить рейтинг</button>'
  } finally {clearTimeout(timeout)}
}
function trailer(m,fromDetails){
  remember(m)
  if(location.protocol==='file:'){
    const link=document.createElement('a')
    link.href='https://www.youtube.com/watch?v='+m.video
    link.rel='noopener'
    link.target='_blank'
    link.click()
    return
  }
  view = fromDetails ? 'back' : 'video'
  openDialog(`<div class="player"><h2 id="modal-title">${m.title} · Трейлер</h2>
    <iframe title="Трейлер фильма" src="https://www.youtube-nocookie.com/embed/${m.video}?autoplay=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
    <div class="row"><button data-go="detail" data-id="${m.id}">О фильме</button>
    <a target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=${m.video}">Смотреть на YouTube</a></div></div>`)
}
function dismiss(){
  if(view==='back') details(movies[recent[0]])
  else modal.close()
}
modal.addEventListener('cancel',e=>{e.preventDefault();dismiss()})
modal.addEventListener('close',()=>{
  request?.abort()
  modal.replaceChildren()
  view=''
  if(page==='history'||(page!=='home'&&order.value==='rating')) renderGrid()
})
modal.addEventListener('click',e=>{if(e.target===modal) modal.close()})
document.addEventListener('click',e=>{
  if(!e.target.closest('#menu,#profile')) menu(false)
  const el=e.target.closest('[data-go]')
  if(!el)return
  menu(false)
  const m=movies[Number(el.dataset.id)]
  const action=el.dataset.go
  switch(action){
    case 'pick':showSlide(Number(el.dataset.id));break
    case 'slide':showSlide(current+Number(el.dataset.dir));break
    case 'scroll':scrollShelf(el);break
    case 'save':save(m);break
    case 'detail':details(m);break
    case 'play':trailer(m,view==='details');break
    case 'close':dismiss();break
    case 'random':randomMovie();break
    case 'reset':reset();break
    default:if(page===action) route();else location.hash=action
  }
})
$('#profile').onclick=()=>menu($('#menu').hidden)
$('#clear').onclick=()=>{recent=[];write('recent',recent);renderGrid()}
query.oninput=renderGrid
genre.onchange=order.onchange=renderGrid
const motion=$('#motion')
motion.checked = !matchMedia('(prefers-reduced-motion: reduce)').matches
try {if(localStorage.getItem('kadr.motion')==='false')motion.checked=false} catch {}
function setMotion(){document.body.classList.toggle('still',!motion.checked)}
motion.onchange=()=>{setMotion();write('motion',motion.checked)}
setMotion()
window.addEventListener('hashchange',route)
document.addEventListener('keydown',e=>{
  if(modal.open)return
  if(e.key==='Escape'){menu(false);query.blur()}
  if(e.target.matches('input,select')||e.metaKey||e.ctrlKey||e.altKey)return
  if(e.key==='/'){e.preventDefault();if(page==='home')location.hash='search';else if(!$('.query').hidden)query.focus()}
  if(page==='home'&&scrollY<200&&!e.target.closest('.rail')){
    if(e.key==='ArrowRight')showSlide(current+1)
    if(e.key==='ArrowLeft')showSlide(current-1)
  }
})
let start
$('#hero').addEventListener('touchstart',e=>{start=e.touches[0]},{passive:true})
$('#hero').addEventListener('touchend',e=>{
  if(!start)return
  const dx=e.changedTouches[0].clientX-start.clientX
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-start.clientY)*1.5)showSlide(current+(dx<0?1:-1))
  start=null
},{passive:true})
function scrollState(){
  $('header').classList.toggle('solid',scrollY>35)
  $('#hero').classList.toggle('paused',scrollY>innerHeight)
}
window.addEventListener('scroll',scrollState,{passive:true})
setupHero()
renderHome()
route()
scrollState()
