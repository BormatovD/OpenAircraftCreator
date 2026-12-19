export const tourGroups = [
  ["Силовая установка", [["engines","Двигатель"],["apu","ВСУ"]]],
  ["Планер и шасси", [
    ["fuselage","Фюзеляж и двери"],["wing.box","Крыло"],["wing.highLift","Закрылки и предкрылки"],
    ["htail","Стабилизатор и руль высоты"],["vtail","Киль и руль направления"],
    ["gear.main","Основное шасси"],["gear.nose","Передняя стойка"]
  ]],
  ["Внутри самолёта", [["instruments","Кабина пилотов"],["furnishings","Салон"],["operatorItems","Кухня"]]],
  ["Бортовые системы", [
    ["fuel","Топливная система"],["hydraulics","Гидросистема"],["electrical.harness","Электропроводка"]
  ]]
] as const;

const slugs:Record<string,string>={
  engines:"engine",apu:"apu",fuselage:"fuselage","wing.box":"wing","wing.highLift":"flaps-slats",
  htail:"horizontal-tail",vtail:"vertical-tail","gear.main":"main-gear","gear.nose":"nose-gear",
  instruments:"cockpit",furnishings:"cabin",operatorItems:"galley",fuel:"fuel-system",
  hydraulics:"hydraulics","electrical.harness":"wiring"
};
export const tourPages=tourGroups.flatMap(([,items])=>items.map(([id,label])=>({
  id,label,path:"/ru/parts/"+slugs[id]+"/"
})));
export function tourPageAt(path:string){
  return tourPages.find(p=>p.path===path || p.path===path+"/");
}
