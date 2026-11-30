/* ============================================================
   CUERPO — отрисовка подарочного сертификата
   ------------------------------------------------------------
   Макет снят с бумажного бланка салона: пропорции, положение
   блоков и кегли пересчитаны с него коэффициентом 1,335
   (бланк 1198×845 → холст 1600×1128).

   Отличие от бумажного только одно: строки уже заполнены.
   Поэтому «от кого» ушло в строку «Для кого» — отдельного поля
   на бланке нет, и выдумывать его не стали.

   Один файл на две страницы: генератор (sertifikaty/generator/)
   рисует им файл для гостя, страница сертификата — предпросмотр.
   ============================================================ */
window.CuerpoCert = (function(){
'use strict';

var W = 1600, H = 1128;
var SPLIT = 958;                     /* граница зелёного поля и фотографии */
var PAD   = 112;
var CX    = SPLIT / 2;               /* центр левого поля */

var GREEN='#434F2D', GREEN_D='#3C4728', INK='#1F2A19', INK2='#43392E',
    WHITE='#FFFFFF';

var BAND_T = 394, BAND_B = 681;      /* белая полоса */

var MONTHS = ['января','февраля','марта','апреля','мая','июня',
              'июля','августа','сентября','октября','ноября','декабря'];

function money(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }

function dateRu(iso){
  if(!iso){ return ''; }
  var p = String(iso).split('-');
  if(p.length !== 3){ return ''; }
  return Number(p[2]) + ' ' + MONTHS[Number(p[1]) - 1] + ' ' + p[0];
}

function defaultTill(){
  var d = new Date();
  d.setMonth(d.getMonth() + 3);
  return d.getFullYear() + '-' + ('0'+(d.getMonth()+1)).slice(-2) + '-' + ('0'+d.getDate()).slice(-2);
}

/* ---------- фотография справа ----------
   Путь считаем от адреса самого cert.js: файл лежит в assets/, значит
   фотография — assets/img/. Иначе из generator/ и из sertifikaty/
   пришлось бы держать разные относительные пути. */
var photo = null, photoOK = false;
(function(){
  var src = '', cur = document.currentScript;
  if (cur && cur.src) { src = cur.src; }
  else {
    var list = document.getElementsByTagName('script');
    for (var i = 0; i < list.length; i++) {
      if (list[i].src && list[i].src.indexOf('cert.js') > -1) { src = list[i].src; break; }
    }
  }
  photo = new Image();
  photo.onload = function(){ photoOK = true; };
  try { photo.src = new URL('img/s-back-daylight.webp', src).href; }
  catch(e){ photo.src = '../assets/img/s-back-daylight.webp'; }
})();

/* ---------- мелкая графика ---------- */

function setFont(ctx, weight, size, family){
  ctx.font = weight + ' ' + size + 'px ' + (family || '"Jost"');
}

function plainWidth(ctx, text, size, weight, family){
  setFont(ctx, weight, size, family);
  return ctx.measureText(text).width;
}

/* Разрядка вручную: ctx.letterSpacing поддерживают не все браузеры */
function tracked(ctx, text, x, y, size, weight, color, track, family){
  setFont(ctx, weight, size, family);
  ctx.fillStyle = color;
  var ch = text.split('');
  for(var i = 0; i < ch.length; i++){
    ctx.fillText(ch[i], x, y);
    x += ctx.measureText(ch[i]).width + track;
  }
}

function trackedWidth(ctx, text, size, weight, track, family){
  setFont(ctx, weight, size, family);
  var w = 0, ch = text.split('');
  for(var i = 0; i < ch.length; i++){ w += ctx.measureText(ch[i]).width + track; }
  return w - track;
}

/* Разрядку подбираем так, чтобы строка заняла ровно заданную ширину —
   на бланке «СЕРТИФИКАТ» растянут почти во всё поле */
function trackToWidth(ctx, text, size, weight, target, family){
  var base = plainWidth(ctx, text, size, weight, family);
  return (target - base) / Math.max(text.length - 1, 1);
}

function centreTracked(ctx, text, cx, y, size, weight, color, track, family){
  var w = trackedWidth(ctx, text, size, weight, track, family);
  tracked(ctx, text, cx - w/2, y, size, weight, color, track, family);
}

function roundRect(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y,     x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x,     y + h, r);
  ctx.arcTo(x,     y + h, x,     y,     r);
  ctx.arcTo(x,     y,     x + w, y,     r);
  ctx.closePath();
}

/* Листовой узор бланка: вытянутый лист из двух дуг с прожилкой,
   шахматной раскладкой и едва заметным контрастом. */
function leaf(ctx, x, y, h){
  var w = h * 0.30;
  ctx.beginPath();
  ctx.moveTo(x, y - h/2);
  ctx.bezierCurveTo(x + w, y - h/5, x + w, y + h/5, x, y + h/2);
  ctx.bezierCurveTo(x - w, y + h/5, x - w, y - h/5, x, y - h/2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - h/2 + 6);
  ctx.lineTo(x, y + h/2 - 6);
  ctx.stroke();
}

function pattern(ctx){
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, SPLIT, H); ctx.clip();
  ctx.strokeStyle = GREEN_D;
  ctx.lineWidth = 2.5;
  var stepX = 118, stepY = 214, row = 0;
  for(var y = -60; y < H + 120; y += stepY){
    for(var x = (row % 2 ? -22 : 37); x < SPLIT + 80; x += stepX){
      leaf(ctx, x, y, 200);
    }
    row++;
  }
  ctx.restore();
}

function cover(ctx, img, x, y, w, h){
  var k = Math.max(w / img.width, h / img.height);
  var dw = img.width * k, dh = img.height * k;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

/* Иконки мессенджеров: белый кружок, зелёный знак внутри — как на бланке.
   Трубку даём дугой с круглыми концами: на 50 пикселях честная форма
   телефона превращается в кляксу, а дуга читается. */
function msgIcon(ctx, kind, cx, cy, r){
  ctx.save();
  ctx.fillStyle = WHITE;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI*2); ctx.fill();
  if (kind === 'tg') {
    ctx.fillStyle = GREEN;
    ctx.beginPath();
    ctx.moveTo(cx - r*0.50, cy - r*0.02);
    ctx.lineTo(cx + r*0.52, cy - r*0.40);
    ctx.lineTo(cx + r*0.14, cy + r*0.48);
    ctx.lineTo(cx - r*0.02, cy + r*0.12);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(-Math.PI/4);
    ctx.strokeStyle = GREEN; ctx.lineCap = 'round'; ctx.lineWidth = r*0.30;
    ctx.beginPath(); ctx.arc(0, 0, r*0.42, Math.PI*0.16, Math.PI*0.84); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/* Часы и булавка перед нижними строками — как на бланке */
function clockIcon(ctx, cx, cy, r, color){
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI*2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - r*0.52); ctx.lineTo(cx, cy); ctx.lineTo(cx + r*0.42, cy + r*0.2); ctx.stroke();
  ctx.restore();
}

function pinIcon(ctx, cx, cy, r, color){
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy - r*0.2, r*0.78, Math.PI, 0);
  ctx.lineTo(cx, cy + r);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function fit(ctx, text, max, size, weight, family, min){
  setFont(ctx, weight, size, family);
  while(size > (min || 24) && ctx.measureText(text).width > max){
    size -= 2;
    setFont(ctx, weight, size, family);
  }
  return size;
}

/* data: {mode:'sum'|'svc', sum, svc, num, to, from, till} */
function draw(cv, data){
  var ctx = cv.getContext('2d');
  cv.width = W; cv.height = H;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  /* ---------- левое поле ---------- */
  ctx.fillStyle = GREEN; ctx.fillRect(0, 0, SPLIT, H);
  pattern(ctx);

  /* «Подарочный» на бланке — плотная засечная. Cormorant тоньше,
     поэтому добираем вес обводкой поверх заливки. */
  ctx.fillStyle = WHITE; ctx.strokeStyle = WHITE; ctx.lineWidth = 2.6;
  setFont(ctx, '600', 120, '"Cormorant Garamond"');
  var tw = ctx.measureText('Подарочный').width;
  ctx.fillText('Подарочный', CX - tw/2, 207);
  ctx.strokeText('Подарочный', CX - tw/2, 207);

  var trk = trackToWidth(ctx, 'СЕРТИФИКАТ', 98, '300', 760);
  centreTracked(ctx, 'СЕРТИФИКАТ', CX, 291, 98, '300', WHITE, trk);

  /* ---------- белая полоса ---------- */
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, BAND_T, SPLIT, BAND_B - BAND_T);

  function rule(x0, y){
    ctx.strokeStyle = 'rgba(31,42,25,.62)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(SPLIT - PAD, y); ctx.stroke();
  }
  function label(text, y){
    ctx.fillStyle = INK;
    setFont(ctx, '500', 29, '"Jost"');
    ctx.fillText(text, PAD, y);
    return PAD + ctx.measureText(text).width + 16;
  }
  function value(text, x, y){
    if(!text) { return; }
    var max = SPLIT - PAD - x - 10;
    var sz = fit(ctx, text, max, 33, '400', '"Jost"', 21);
    ctx.fillStyle = INK2;
    setFont(ctx, '400', sz, '"Jost"');
    ctx.fillText(text, x + 6, y - 4);
  }

  /* «для кого» и «от кого» — одной строкой: отдельного поля на бланке нет */
  var who = data.to || '';
  if (data.from) { who = who ? who + ' от ' + data.from : 'от ' + data.from; }

  var isSum = data.mode !== 'svc';
  var what = isSum
    ? money(String(data.sum || '').replace(/\D/g, '')) + ' ₽'
    : (function(n){ return n && n.charAt(0) !== '«' ? '«' + n + '»' : n; })(data.svc || '');

  var x1;
  x1 = label('Для кого:', 474);      rule(x1, 484); value(who,  x1, 484);
  x1 = label('На посещение:', 531);  rule(x1, 541); value(what, x1, 541);
  rule(PAD, 597);                                        /* вторая строка бланка */
  x1 = label('Срок действия:', 638); rule(x1, 648); value(dateRu(data.till), x1, 648);

  /* ---------- низ зелёного поля ---------- */
  msgIcon(ctx, 'wa', CX - 80, 778, 25);
  msgIcon(ctx, 'vb', CX,      778, 25);
  msgIcon(ctx, 'tg', CX + 80, 778, 25);

  var phone = '+7 927 892 30 13';
  var ptrk = trackToWidth(ctx, phone, 45, '400', 430);
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3;
  roundRect(ctx, CX - 283, 830, 566, 67, 34); ctx.stroke();
  centreTracked(ctx, phone, CX, 879, 45, '400', WHITE, ptrk);

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  setFont(ctx, '300', 27, '"Jost"');
  ctx.fillText('*по предварительной записи', CX, 930);

  setFont(ctx, '300', 29, '"Jost"');
  ctx.fillStyle = 'rgba(255,255,255,.94)';
  var l1 = 'Режим работы: с 9.00 до 21.00';
  var l2 = 'Приморский 57';
  var w1 = ctx.measureText(l1).width, w2 = ctx.measureText(l2).width;
  ctx.fillText(l1, CX + 20, 1035);
  ctx.fillText(l2, CX + 20, 1082);
  ctx.textAlign = 'left';
  clockIcon(ctx, CX + 20 - w1/2 - 26, 1026, 12, 'rgba(255,255,255,.94)');
  pinIcon  (ctx, CX + 20 - w2/2 - 26, 1070, 12, 'rgba(255,255,255,.94)');

  if (data.num) {
    centreTracked(ctx, '№ ' + data.num, CX, 1118, 19, '400', 'rgba(255,255,255,.55)', 3);
  }

  /* ---------- правое поле: фотография ---------- */
  var rx = SPLIT, rw = W - SPLIT, mid = rx + rw/2;
  ctx.fillStyle = '#2C2622'; ctx.fillRect(rx, 0, rw, H);
  if (photoOK) { cover(ctx, photo, rx, 0, rw, H); }

  var g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0,    'rgba(20,16,12,.48)');
  g.addColorStop(0.40, 'rgba(20,16,12,.14)');
  g.addColorStop(1,    'rgba(20,16,12,.58)');
  ctx.fillStyle = g; ctx.fillRect(rx, 0, rw, H);

  centreTracked(ctx, 'МАСТЕРСКАЯ ПО ТЕЛУ', mid, 180, 18, '400', 'rgba(255,255,255,.92)', 6);
  ctx.fillStyle = WHITE;
  setFont(ctx, '500', 108, '"Cormorant Garamond"');
  ctx.font = 'italic ' + ctx.font;
  var lw = ctx.measureText('Cuerpo').width;
  ctx.fillText('Cuerpo', mid - lw/2, 268);

  ctx.fillStyle = 'rgba(255,255,255,.17)';
  roundRect(ctx, rx + 42, 505, rw - 84, 149, 5); ctx.fill();
  centreTracked(ctx, 'НАПОМИНАНИЕ', mid, 568, 35, '400', WHITE, 7);
  ctx.fillStyle = 'rgba(255,255,255,.95)';
  setFont(ctx, '400', 33, '"Cormorant Garamond"');
  ctx.font = 'italic ' + ctx.font;
  var sw = ctx.measureText('найти время для себя').width;
  ctx.fillText('найти время для себя', mid - sw/2, 620);

  centreTracked(ctx, 'СТАНЕМ СКУЛЬПТОРАМИ', mid, 858, 32, '400', WHITE, 1.5);
  centreTracked(ctx, 'ВАШЕГО ТЕЛА',         mid, 905, 32, '400', WHITE, 1.5);
}

function ready(cb){
  function again(){ try { cb(); } catch(e){} }
  if (photo && !photoOK) {
    photo.addEventListener('load', again);
    photo.addEventListener('error', again);
  }
  if (!document.fonts || !document.fonts.load){ setTimeout(again, 400); return; }
  Promise.all([
    document.fonts.load('600 120px "Cormorant Garamond"'),
    document.fonts.load('italic 500 108px "Cormorant Garamond"'),
    document.fonts.load('300 98px "Jost"'),
    document.fonts.load('400 45px "Jost"')
  ]).then(again).catch(again);
  document.fonts.ready.then(again);
}

return { draw: draw, ready: ready, money: money, dateRu: dateRu,
         defaultTill: defaultTill, W: W, H: H };
})();
