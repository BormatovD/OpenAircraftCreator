import { readFileSync } from "node:fs";
import { AIRCRAFT_LABEL } from "../web/aircraftCatalog.ts";

const rows=JSON.parse(readFileSync(0,"utf8"));
const names={
  length:"Длина ВС",bodyLength:"Длина фюзеляжа",span:"Размах",height:"Высота",
  bodyWidth:"Ширина фюзеляжа",bodyHeight:"Высота фюзеляжа",tailSpan:"Размах стабилизатора",
  wheelbase:"База",track:"Колея",tyreGround:"Отрыв шин от земли",fan:"Вентилятор",
  nacelleWidth:"Ширина гондолы",nacelleLength:"Длина гондолы",inlet:"Вход от носа",clearance:"Гондола над землёй",
};
const fmt=v=>v==null?"—":Array.isArray(v)?v.map(fmt).join("–"):v.toFixed(3).replace(".",",");
function basis({id,metric,target}){
  if(target===null)return "Без ориентира";
  if(metric==="tyreGround")return "Контакт";
  if(["bodyWidth","bodyHeight","bodyLength","tailSpan","fan"].includes(metric))return "Параметр модели";
  if(["nacelleLength","inlet","clearance","nacelleWidth"].includes(metric)){
    if(id.startsWith("tu"))return metric==="clearance"?"Оценка по фото":"Проекция Ту-204-200";
    if(id.startsWith("b757"))return metric==="nacelleLength"?"Оценка по фото":"Профиль проекта";
    return "Параметр модели";
  }
  return "Справочный";
}
const units=[
  ["exterior","front","Спереди"],["engine","installed","Пилон"],["engine","mount","Подвеска"],
  ["main","leg","Основная стойка"],["nose","leg","Передняя стойка"],["apu","unit","ВСУ"],
  ["apu","installed","Створки ВСУ"],["wing","flaps","Механизация"],["wing","track","Каретка"],["wing","spoilers","Спойлеры"],["wing","linkage","Привод спойлера"],["tail","elevdrive","Привод РВ"],["tail","ruddrive","Привод РН"],["main","wheels","Колёса"],["main","brakes","Тормоза"],["main","bay","Ниша"],["nose","wheels","Передние колёса"],["tail","elevator","Оперение"],["doors","","Двери"],
  ["systems","hydraulics","Гидростанция"],["systems","avionics","Авионика"],["systems","electrical.generation","Электрика"],
  ["systems","airConditioning","Кондиционирование"],["systems","electrical.harness","Жгуты"],["systems","fuel","Топливо"]
];
function sheet(id){
  const values=rows.filter(r=>r.id===id);
  if(values.length!==Object.keys(names).length)throw Error(id);
  const links=units.map(([unit,mode,label])=>
    `<a href="/?model=${id}&view=fleet&extension=50&unit=${unit}&detail=${mode}">${label}</a>`).join("");
  return `<details id="${id}" ${id==="tu214-ps90a"?"open":""}><summary>${AIRCRAFT_LABEL[id]}</summary>
  <nav>${links}<a href="/?model=${id}&view=aisle">Салон</a><a href="/?model=${id}&view=pilot">Кабина</a></nav><div><table><thead><tr><th>Размер, м</th><th>3D</th><th>Ориентир</th><th>Разница</th><th>Основание</th></tr></thead>
  <tbody>${values.map(r=>`<tr class="${Math.abs(r.delta)>=.10?"warn":""}"><td>${names[r.metric]}</td><td>${fmt(r.actual)}</td><td>${fmt(r.target)}</td><td>${fmt(Math.abs(r.delta)<.0005 && r.delta!==null?0:r.delta)}</td><td>${basis(r)}</td></tr>`).join("")}</tbody></table></div></details>`;
}
const ids=Object.keys(AIRCRAFT_LABEL);
console.log(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Каталог агрегатов · Aircraft Designer</title><style>
body{background:#eef3f6;color:#15304a;font:16px/1.53 system-ui;margin:0 auto;padding:24px 4vw 70px;max-width:980px}
h1,h2{line-height:1.15}h1{font-size:clamp(28px,5vw,44px)}article,details{padding:16px 20px;background:white;border-radius:12px;margin:9px 0}
summary{font-weight:650;cursor:pointer}div{overflow:auto}table{width:100%;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}
td,th{padding:6px 9px;border-bottom:1px solid #e3eaef;text-align:right;white-space:nowrap}td:first-child,th:first-child{text-align:left}
.warn{background:#fff1d7;color:#774000;font-weight:600}nav{display:flex;flex-wrap:wrap;gap:6px;margin:15px 0}
a{color:#065f88}nav a{background:#e5f2fa;text-decoration:none;padding:6px 10px;border-radius:6px;font-size:14px}nav a:hover{background:#cdf}
</style><main><b>AIRCRAFT DESIGNER　/　${ids.length} вариантов · ${rows.length} замеров</b>
<h1>Каталог агрегатов</h1>
<p>Выберите самолёт, чтобы открыть его узлы и размеры. Подвижные механизмы откроются на середине хода. Показанные мелкие детали и траектории частично восстановлены по аналогам. Полное соответствие каждого узла уровню A320neo не подтверждено.</p>
<nav>${ids.map(id=>`<a href="#${id}">${AIRCRAFT_LABEL[id]}</a>`).join("")}</nav>
<script>
function expandPlane(){
 const sheet=document.getElementById(location.hash.slice(1));
 if(sheet?.tagName==="DETAILS"){sheet.open=true;sheet.scrollIntoView();}
}
window.addEventListener("hashchange",expandPlane);
window.addEventListener("DOMContentLoaded",expandPlane);
</script>
<article><b>Ту-214 · ПС-90А</b>
<p>Ось поднята на 0,50 м по <a href="https://commons.wikimedia.org/wiki/File:Tupolev_Tu-214,_Transaero_Airlines_AN1599651.jpg">виду спереди</a>. По масштабу колеи и входов с учётом перспективы получилась высота оси около 2,05 м. От земли до обшивки в модели 0,87 м. В сечении по оси минимальный вертикальный просвет до крыла при убранном реверсе уменьшился с 1,10 до 0,60 м. Пилон исключён из замера. Обводы пересмотрены по <a href="https://commons.wikimedia.org/wiki/File:Tupolev_Tu-214_(Transaero_Airlines)_(4069538104).jpg">снимку снизу</a>. Высота и обводы остаются оценочными.</p>
<b>Где остались расхождения</b>
<p>Высота Ту-214 выше справочной на 0,315 м, 737-300 выше на 0,137 м, 737-800 ниже на 0,212 м. Нужна сверка обжатия стоек и точек замера. Гондола 737-300 шире расчётного параметра на 0,390 м. Реальная ширина требует подтверждения.</p></article>
<h2>Замеры по моделям</h2><p>Проверка по вершинам с выпущенным шасси, без разрядников оперения. Подсвечены отклонения от 10 см. Для диапазона указано расстояние до ближайшей границы при выходе за пределы. Совпадение с внутренним параметром проверяет только построение 3D. У трёх весовых вариантов Ту-214 геометрия общая.</p>
${["tu214-ps90a",...ids.filter(id=>id!=="tu214-ps90a")].map(sheet).join("")}
<h2>Что можно проверить в 3D</h2>
<article><b>Шасси</b><p>У Airbus общие узлы семейства A320. У Boeing и Ту добавлены профилированные шины, сквозные окна ступиц, ниппели, тормозные диски и поршни, гидролинии, штоки и уплотнения. На 737 сохранена цилиндрическая форма верхней части стойки из-за зазора в нише. База и колея проверены по центрам колёс. Прокладка трубок и форма отливок приблизительны.</p>
<b>ВСУ</b><p>У Airbus показана конфигурация 131-9A. У 737 Classic — GTCP85-129, NG и MAX — 131-9B, 757 — 331-200ER, Ту — ТА-12-60. Показаны генераторы, корпуса с фланцами, жгуты, штуцеры и хомуты, опоры и впуск. Корпуса и трассировка воспроизведены схематично.</p>
<b>Двигатели и механизация</b><p>У 737-800 добавлены подвеска CFM56-7B, створки капота и гребень. Расшивка сервисных капотов ПС-90А не подтверждена. Кинематика реверса оценочная. Спойлеры доступны для всех типов. Внешние размеры, углы и точки навески Boeing и Ту оценочные. Для Ту-214 принята схема Ту-204 с двумя секциями воздушных тормозов и пятью интерцепторами на консоль. Для двухщелевых закрылков A321, 737, 757 и Ту применяются упрощённые траектории.</p>
<b>Оперение, двери и интерьер</b><p>Углы отклонения рулей, механизмы дверей и навеска требуют проверки по каждой серии. Салоны типовые. Авионика, электрика, гидростанция и кондиционирование показаны общей для каталога схемой. Приборные панели и системы не проверены по конкретным бортам. Точность до отдельного переключателя не подтверждена.</p></article>
<h2>Источники по агрегатам</h2><nav>
<a href="https://repository.tudelft.nl/file/File_fe07dda4-245d-49c1-8d7e-2d398984bb8a#page=67">737-800 · подвеска</a>
<a href="https://boredaviator.com/wp-content/uploads/2025/03/B737-300-FCOM-.pdf#page=1020">737 Classic · спойлеры</a>
<a href="https://data.ntsb.gov/Docket/Document/docBLOB?FileExtension=pdf&FileName=Attachment+12+-+Miami+Air+Operations+Manual-Rel.pdf&ID=9042963#page=37">737-800 · спойлеры</a>
<a href="https://electronicsandbooks.com/edt/manual/Hardware/B/Boeing/757/757_GUI_AMM_D633N132_TD/PDF/27___060.pdf#page=2142">757 · спойлеры</a>
<a href="https://nzdr.ru/data/media/biblio/voentech/teh/avia/%D0%A1%D0%B0%D0%BC%D0%BE%D0%BB%D1%91%D1%82%D1%8B/tehavia531.pdf#page=61">Ту-204 · аналог для Ту-214</a>
<a href="https://www.honeywellaerospace.com/us/en/products-and-services/products/power-and-propulsion/auxiliary-power-units/131-series-auxiliary-power-units.view-all">Honeywell · серия 131</a>
<a href="https://rotate.aero/media/kunena/attachments/936/57_67APU_TSM.pdf#page=49">757 · ВСУ</a>
</nav><h2>Источники размеров</h2><nav>
<a href="https://www.airbus.com/sites/g/files/jlcbta136/files/2024-10/Airbus-A320-Family-Facts-and-Figures-October-2024.pdf#page=5">Airbus A320 Family</a>
<a href="https://www.boeing.com/content/dam/boeing/v2/airports/acaps/737CL_REVD.pdf#page=32">737 Classic</a>
<a href="https://www.boeing.com/commercial/737ng">737 NG</a>
<a href="https://www.boeing.com/content/dam/boeing/v2/airports/acaps/737MAX_RevK.pdf#page=26">737 MAX</a>
<a href="https://www.boeing.com/content/dam/boeing/v2/airports/acaps/757_Rev_H.pdf#page=20">757</a>
<a href="https://ivms.mil.gov.ua/wp-content/uploads/2023/07/dovidnyk_zasobiv_povitryanogo_napadu_rf.pdf#page=96">Ту-214 · высота</a></nav>
<p>Для Ту-214 база 16,967 м взята с рис. 1 альбома УИ ГА 2021. В таблице УИ ГА 2024 указано 13,97 м. Расхождение пока не разрешено.</p></main></html>`);
