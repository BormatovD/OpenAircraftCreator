import { layoutFor } from "../src/integration/flightcost.ts";
import { AIRCRAFT_CHOICES } from "./aircraftCatalog.ts";

export interface EvolutionSource {
  label: string;
  detail: string;
  url?: string;
}

export interface EvolutionConfiguration {
  model: string;
  engine: string;
  cabin: string;
  layoutId?: string;
  weightVariant: string;
  seats: number;
  mtowKg: number;
  mlwKg: number;
  mzfwKg: number;
  fuelL: number;
}

export interface EvolutionStage {
  id: string;
  label: string;
  kind: "archive" | "catalog" | "future";
  relationship: "chronology" | "parallel" | "context" | "scenario";
  description: string;
  sources: readonly EvolutionSource[];
  aircraftId?: string;
  configuration?: EvolutionConfiguration;
  parts?: readonly string[];
  provenance: {
    status: "archive" | "matched" | "exploratory" | "scenario";
    detail: string;
    nextStep?: string;
  };
}

export interface EvolutionComparison {
  fromStageId: string;
  toStageId: string;
  status: "model-comparison" | "withheld" | "parallel";
  detail: string;
}

export interface EvolutionLine {
  id: string;
  label: string;
  stages: readonly EvolutionStage[];
  comparisons: readonly EvolutionComparison[];
  comparisonPath?: {
    stageIds: readonly string[];
    resultNote: string;
  };
  baselineIds: readonly string[];
  defaultBaselineId: string;
}

export interface EvolutionFutureOption {
  id: "harness" | "compositeBox";
  label: string;
  leverValue: number | boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  assumptions: string;
}

const airbusHistory = {
  label: "Airbus · история семейства A320",
  detail: "Первый полёт A320 в 1987 году, первая поставка в 1988 году, развитие семейства.",
  url: "https://www.airbus.com/en/products-services/commercial-aircraft/passenger-aircraft/a320-family",
};
const airbusService = {
  label: "Airbus · регистрационный документ 2015",
  detail: "Стр. 31. Начало эксплуатации A319, A320 и A321, первая поставка A320neo.",
  url: "https://www.airbus.com/sites/g/files/jlcbta136/files/2021-06/registration-document-2015-airbus-group.pdf#page=31",
};
const airbusAcA320 = {
  label: "Airbus AC A320 · ред. 44, июнь 2024",
  detail: "§§ 2-1-1, 2-3-0, 2-14-0, 3-2-1. Оцифровка data/a320.json, сверка изданий docs/AC_SOURCE_REVIEW.md.",
};
const airbusAcFamily = {
  label: "Airbus AC A319 и A321 · июль 2026",
  detail: "§§ 2-1-1 и 3-2-1. Оцифровка data/a319-a321.json, для A321 проверка в docs/AC_SOURCE_REVIEW.md.",
};
const easaA319 = {
  label: "EASA.A.064 · карта данных A319, изд. 61",
  detail: "Раздел 3, § 5. Исполнения A319-112/CFM56-5B6 и A319-151N/LEAP-1A24.",
  url: "https://www.easa.europa.eu/en/downloads/16507/en#page=139",
};
const easaA320 = {
  label: "EASA.A.064 · карта данных A320, изд. 61",
  detail: "Раздел 1, § 5. Исполнения A320-214/CFM56-5B4 и A320-251N/LEAP-1A26.",
  url: "https://www.easa.europa.eu/en/downloads/16507/en#page=37",
};
const easaA321 = {
  label: "EASA.A.064 · карта данных A321, изд. 61",
  detail: "Раздел 2, § 5. Исполнения A321-211/CFM56-5B3 и A321-251N/LEAP-1A32.",
  url: "https://www.easa.europa.eu/en/downloads/16507/en#page=92",
};
const boeingHistory737 = {
  label: "Boeing · история семейства 737",
  detail: "Первые поставки -100 и -200, Classic и Next-Generation.",
  url: "https://www.boeing.com/content/dam/boeing/v2/company/history/pdf/Boeing_Products.pdf#page=6",
};
const boeingHistory757 = {
  label: "Boeing · история 757",
  detail: "Первый полёт 757-200 в 1982 году и первая поставка 757-300 в 1999 году.",
  url: "https://www.boeing.com/content/dam/boeing/v2/company/history/pdf/Boeing_Products.pdf#page=10",
};
const boeingAc757 = {
  label: "Boeing D6-58327 · 757 ACAP, ред. H",
  detail: "§§ 2.1.1–2.1.2 и 3.2.2–3.2.3. Сопоставление вариантов и OEW в docs/AC_SOURCE_REVIEW.md.",
};
const tupolevHistory = {
  label: "ОАК · история Ту-214",
  detail: "Ту-204-200 (Ту-214), первый полёт в 1996 году, начало коммерческой эксплуатации в 2001 году.",
  url: "https://uacrussia.ru/ru/aircraft/lineup/special/tu-214/",
};
const tu214Model = {
  label: "Исходные материалы модели Ту-214",
  detail: "docs/TU214_MODEL.md, разделы «Источники и применимость» и «Весовые профили».",
};
const commonAirbusNextStep =
  "Сверить точное исполнение двигателя и OEW салона, получить независимые данные по полному рейсу для обеих конфигураций.";
const partsEngine = ["engines", "nacelles"];
const partsNeo = ["engines", "nacelles", "wingtips", "fuel"];

function archive(
  id: string,
  label: string,
  description: string,
  sources: readonly EvolutionSource[],
  provenance: EvolutionStage["provenance"],
  relationship: EvolutionStage["relationship"] = "chronology",
): EvolutionStage {
  return { id, label, kind: "archive", relationship, description, sources, provenance };
}

type CatalogStage = Omit<EvolutionStage, "kind" | "aircraftId" | "configuration" | "relationship"> & {
  model: string;
  engine?: string;
  weightVariant: string;
  layoutId?: string;
  relationship?: "chronology" | "parallel";
};

function catalog(stage: CatalogStage): EvolutionStage {
  const { model, engine, weightVariant, layoutId, relationship = "chronology", ...fields } = stage;
  const def = AIRCRAFT_CHOICES[fields.id].definition;
  const cabin = layoutId ? layoutFor(fields.id, layoutId) ?? def.cabinLayout : def.cabinLayout;
  return {
    ...fields,
    kind: "catalog",
    relationship,
    aircraftId: fields.id,
    configuration: {
      model,
      engine: engine ?? def.engine.name,
      cabin: cabin?.label ?? `${def.systems.seats} мест · компоновка модели`,
      layoutId,
      weightVariant,
      seats: def.systems.seats,
      mtowKg: def.weights.mtowKg,
      mlwKg: def.weights.mlwKg,
      mzfwKg: def.weights.mzfwKg,
      fuelL: def.systems.fuelVolumeL,
    },
  };
}

function future(lineId: string): EvolutionStage {
  return {
    id: `${lineId}-future`,
    label: "Инженерный сценарий",
    kind: "future",
    relationship: "scenario",
    description: "Измените выбранную исходную конфигурацию и сравните варианты на одной миссии.",
    sources: [{
      label: "Модель масс Aircraft Designer",
      detail: "src/levers.ts и src/mass/massTree.ts. Параметры рычагов задают расчётные допущения.",
    }],
    provenance: {
      status: "scenario",
      detail: "Результат зависит от допущений об облегчении и от ограничений модели. Изменения можно проверить по отдельности и вместе.",
    },
  };
}

const a319 = [
  archive("a319-family-origin", "1987 · первый полёт A320", "A320 стал исходной платформой для укороченного A319.",
    [airbusHistory, airbusService], { status: "archive", detail: "Семейный контекст." }, "context"),
  catalog({
    id: "a319ceo", label: "1996 · A319ceo", model: "A319-112 · «заборчики» (ориентир модели)", engine: "CFM56-5B6 · тяговый ориентир модели",
    weightVariant: "WV002 · без ACT", layoutId: "a319-156",
    description: "Короткий фюзеляж семейства A320 и одноклассная компоновка на 156 мест.",
    sources: [airbusService, easaA319, airbusAcFamily, {
      label: "Aerogal · A319-112 / CFM56-5B6/P",
      detail: "FCOM борта HC-CLF, docs/FCOM_HC_CLF.md. Набор ISA+10/20, снижение и ожидание ISA.",
    }],
    provenance: { status: "exploratory", detail: "Массы и топливо сверяются с Airbus AC. Для борта HC-CLF есть фазовые таблицы, а расход полного рейса требует самостоятельной проверки.", nextStep: commonAirbusNextStep },
  }),
  catalog({
    id: "a319neo", label: "2018 · сертификация A319neo с LEAP", model: "A319-151N · шарклеты (ориентир модели)", engine: "LEAP-1A · тяговый ориентир 1A24",
    weightVariant: "WV054 · без ACT", layoutId: "a319-156", parts: partsNeo,
    description: "LEAP-1A и шарклеты на коротком планере. Дата относится к сертификации варианта с CFM.",
    sources: [{
      label: "Airbus · сертификация A319neo с LEAP-1A",
      detail: "21 декабря 2018 года, совместная сертификация FAA и EASA.",
      url: "https://www.airbus.com/en/newsroom/press-releases/2018-12-a319neo-with-cfm-leap-1a-engines-wins-joint-type-certification-from",
    }, easaA319, airbusAcFamily],
    provenance: { status: "exploratory", detail: "Салон зафиксирован как у ceo. Параметры цикла заимствованы из модели A320neo, тяга изменена для A319.", nextStep: commonAirbusNextStep },
  }),
  future("a319"),
];

const a320 = [
  archive("a320-first-flight", "1987 · первый полёт A320", "Испытания A320 начались 22 февраля 1987 года.",
    [airbusHistory], { status: "archive", detail: "Историческая точка отсчёта для линии." }),
  catalog({
    id: "a320ceo", label: "1988 · A320ceo", model: "A320-214 · «заборчики» (ориентир модели)", engine: "CFM56-5B4 · тяговый ориентир модели",
    weightVariant: "WV000 · без ACT", layoutId: "a320-180",
    description: "Исходный серийный этап линии. Расчётная конфигурация закреплена по более поздней документации Airbus AC.",
    sources: [airbusService, easaA320, airbusAcA320, {
      label: "China Eastern · A320-214 / CFM56-5B4/P",
      detail: "Применимость таблиц фаз и сверка крейсера в docs/FCOM_AIRBUS_CES.md.",
    }],
    provenance: { status: "matched", detail: "В пилоте фиксируются баки, WV000 и модельный салон на 180 мест. Таблицы China Eastern дают контрольные точки отдельных фаз для исполнения CFM56-5B4/P." },
  }),
  archive("a320ceo-sharklet", "2012 · A320ceo с шарклетами", "Первый A320 с шарклетами получил AirAsia. Диаграмма дальности для этой ветви уже оцифрована.", [{
    label: "EADS · годовой обзор 2012",
    detail: "Первая поставка 21 декабря 2012 года.",
    url: "https://www.airbus.com/sites/g/files/jlcbta136/files/2021-07/eads-annual-review-2012-at-a-glance_0.pdf#page=6",
  }, airbusAcA320], {
    status: "archive",
    detail: "Диаграмма называет семейство CFM56-5B. Проверочная модель меняет только законцовку, а паспорт точного исполнения отсутствует.",
    nextStep: "Связать обе диаграммы с одним суффиксом двигателя, весовым вариантом, салоном и исполнением баков, включая отсутствие ACT.",
  }),
  catalog({
    id: "a320neo", label: "2016 · A320neo", model: "A320-251N · шарклеты (ориентир модели)", engine: "LEAP-1A · тяга исполнения 1A26",
    weightVariant: "WV050 · без ACT", layoutId: "a320-180", parts: partsNeo,
    description: "Модель включает LEAP-1A, изменённую гондолу и установку, шарклеты и новые ограничения по массе.",
    sources: [{
      label: "Airbus · первая поставка A320neo с CFM",
      detail: "19 июля 2016 года, Pegasus Airlines, LEAP-1A.",
      url: "https://www.airbus.com/en/newsroom/press-releases/2016-07-turkeys-pegasus-airlines-receives-worlds-first-cfm-powered-airbus",
    }, easaA320, airbusAcA320],
    provenance: {
      status: "matched",
      detail: "В пилоте фиксируются баки, WV050 и тот же салон на 180 мест. На диаграмме Airbus AC представлены LEAP-1A и PW1100G, а в модели выбран LEAP-1A.",
      nextStep: "Для исторической оценки найти независимые контрольные данные рейсового топлива именно для LEAP-1A в этой комплектации.",
    },
  }),
  future("a320"),
];

const a321 = [
  archive("a321-family-origin", "1987 · первый полёт A320", "A320 стал исходной платформой для удлинённого A321.",
    [airbusHistory, airbusService], { status: "archive", detail: "Семейный контекст." }, "context"),
  catalog({
    id: "a321ceo", label: "1994 · A321ceo", model: "A321-211 · «заборчики» (ориентир модели)", engine: "CFM56-5B3 · тяговый ориентир модели",
    weightVariant: "WV011 · без ACT", layoutId: "a321-220", parts: ["fuselage", "wing.highLift"],
    description: "Удлинённый фюзеляж семейства A320 и двухщелевые закрылки.",
    sources: [airbusService, easaA321, airbusAcFamily],
    provenance: { status: "exploratory", detail: "Оцифрованы контрольные диаграммы дальности. В модели базовые баки, варианты с ACT проходят отдельной кривой.", nextStep: commonAirbusNextStep },
  }),
  catalog({
    id: "a321neo", label: "2017 · A321neo", model: "A321-251N · шарклеты (ориентир модели)", engine: "LEAP-1A · тяговый ориентир 1A32",
    weightVariant: "WV052 · без ACT", layoutId: "a321-220", parts: partsNeo,
    description: "Первая поставка A321neo с LEAP-1A. Модель сохраняет одноклассный салон ceo на 220 мест.",
    sources: [{
      label: "Airbus · первая поставка A321neo",
      detail: "Апрель 2017 года, Virgin America, LEAP-1A.",
      url: "https://www.airbus.com/en/newsroom/press-releases/2017-04-airbus-delivers-first-ever-a321neo-to-virgin-america",
    }, easaA321, airbusAcFamily],
    provenance: { status: "exploratory", detail: "Рассматривается базовое исполнение с собственными массовыми пределами. Параметры цикла унаследованы из модели A320neo.", nextStep: commonAirbusNextStep },
  }),
  archive("a321xlr", "2024 · A321XLR", "Дальняя ветвь A321neo с отдельными весовыми вариантами и задним центральным баком RCT.", [{
    label: "Airbus · сертификация A321XLR с LEAP-1A",
    detail: "Сертификация EASA 19 июля 2024 года.",
    url: "https://www.airbus.com/en/newsroom/press-releases/2024-07-airbus-a321xlr-receives-easa-type-certification",
  }, airbusAcFamily], {
    status: "archive",
    detail: "В Airbus AC есть отдельные кривые XLR. Обзор и таблица топлива указывают разные объёмы RCT.",
    nextStep: "Сверить ёмкость RCT в применимой редакции Airbus AC и собрать отдельное расчётное определение XLR с WV072 или WV100.",
  }, "context"),
  future("a321"),
];

const b737 = [
  archive("b737-original", "1967 · 737-100 и 737-200", "Первые серийные 737-100 и 737-200 переданы Lufthansa и United Airlines в декабре 1967 года.",
    [boeingHistory737], { status: "archive", detail: "Первое семейство 737. Данные в каталоге начинаются с Classic." }),
  catalog({
    id: "b737-300", label: "1984 · 737-300 Classic", model: "737-300 · без законцовок",
    weightVariant: "137 000 lb · задний бак 500 US gal", layoutId: "b733-128", parts: partsEngine,
    description: "FAA сертифицировала 737-300 в 1984 году. В сравнении используется вариант с CFM56-3B2, 128 местами и дополнительным баком в заднем грузовом отсеке.",
    sources: [{
      label: "Boeing D6-58325-6 · 737 Classic ACAP, ред. E",
      detail: "§ 2.1.6, PDF 27, первая колонка CFM56-3B2. Салон на 128 мест в § 2.4.7.",
      url: "https://www.boeing.com/content/dam/boeing/v2/airports/acaps/737CL_REV_E.pdf#page=27",
    }, {
      label: "Boeing D6-27370-400E-TBCE · sample FCOM",
      detail: "Тяговый класс 3_22K. Источник используется для справки и не подтверждает конкретный бак и салон.",
    }, {
      label: "FAA · сертификация 737-300",
      detail: "Таблица A-1, сертификат A16WE, 14 ноября 1984 года.",
      url: "https://www.faa.gov/sites/faa.gov/files/2022-11/Review%20of%20Takeoff%20Configuration%20Warning%20Systems%20on%20Large%20Jet%20Transports.pdf#page=33",
    }],
    provenance: {
      status: "matched",
      detail: "ACAP связывает максимальные массы 62 142 / 51 710 / 48 308 кг, бак 21 964 л и грузовой объём 26,0 м³ в одном исполнении. График нагрузка–дальность охватывает несколько конфигураций Classic.",
    },
  }),
  catalog({
    id: "b737-800", label: "1998 · 737-800 Next-Generation", model: "737-800W · blended winglets",
    weightVariant: "174 200 lb", layoutId: "b738-162", parts: ["engines", "nacelles", "wing.box", "wingtips"],
    description: "Первая поставка 737-800 состоялась в 1998 году. В модели установлены CFM56-7B26 и законцовки blended winglets. Крейсерский и рейсовый расходы сверены по таблицам Boeing для исполнения с этими законцовками и двигателями.",
    sources: [{
      label: "Boeing D6-58325-7 · 737NG ACAP, ред. C",
      detail: "§ 2.1.3, PDF 25. Пассажирский 737-800W, 174 200 lb. Салон модели на 162 места, в колонке Boeing указан типовой на 160.",
      url: "https://www.boeing.com/content/dam/boeing/v2/airports/acaps/737NG_REV_C.pdf#page=25",
    }, {
      label: "Boeing / Ryanair · FCOM 737-800W / CFM56-7B26",
      detail: "D6-27370-8AS-RYR(AS), 18.10.2018. PI.21.2 — расход крейсера, PD.21.3 — рейсовое топливо.",
      url: "https://flightcrewsim.com/public_downloads/ryanair-737-700-800-fcom-rev-30.pdf#page=796",
    }, {
      label: "Boeing / Copa · гарантии крейсерской дальности",
      detail: "Соглашение 6-1162-MJB-0017, приложение § 2. 737-800 с законцовками, CFM56-7B26, 174 200 lb.",
      url: "https://www.sec.gov/Archives/edgar/data/1345105/000095012305014302/y12303a1exv10w25.txt",
    }, {
      label: "Boeing · первая поставка 737-800",
      detail: "Апрель 1998 года, Hapag-Lloyd.",
      url: "https://boeing.mediaroom.com/1998-04-23-First-Boeing-Next-Generation-737-800-Goes-To-Hapag-Lloyd",
    }],
    provenance: {
      status: "matched",
      detail: "Расход модели проверен по крейсерским точкам PI.21.2 и по полным рейсам 600–1 600 NM из PD.21.3. Сравнение использует общую физическую модель; фазовый расход и полётные пределы остаются оценками.",
    },
  }),
  catalog({
    id: "b737-8", label: "2017 · 737-8 MAX", model: "737-8 · Advanced Technology Winglets",
    engine: "LEAP-1B · профиль LRC для 1B27", weightVariant: "182 200 lb", layoutId: "b38m-178", parts: partsNeo,
    description: "LEAP-1B и законцовки Advanced Technology Winglet. Для исследования зафиксирована плановая компоновка на 178 мест.",
    sources: [{
      label: "Boeing D6-38A004 · 737 MAX ACAP, ред. K",
      detail: "§§ 2.1.2 и 3.2.3. Сверка в docs/AC_SOURCE_REVIEW.md, таблица LRC в data/fcom/b737-8-lrc.json.",
    }, {
      label: "Boeing · поставки 737 MAX",
      detail: "Поставки семейства начались в мае 2017 года.",
      url: "https://investors.boeing.com/default.aspx?LanguageId=1&PressReleaseId=92a1ea45-6608-4a85-8ddf-e25fc8660b56&SectionId=5cc5ecae-6c48-4521-a1ad-480e593e4835",
    }],
    provenance: {
      status: "exploratory",
      detail: "Массы, количество кресел и ёмкость баков сверены с ACAP. Схема салона плановая. В исходной таблице масса OEW не указана.",
      nextStep: "Уточнить OEW для выбранного салона и независимо проверить рейсовый расход MAX.",
    },
  }),
  future("b737"),
];

const b757 = [
  archive("b757-first-flight", "1982 · первый полёт 757-200", "Первый полёт 757-200 состоялся 19 февраля 1982 года.",
    [boeingHistory757], { status: "archive", detail: "Начало линии 757-200." }),
  catalog({
    id: "b757-200-rb", label: "757-200 · Rolls-Royce", model: "757-200 · без винглетов", engine: "RB211-535E4 · тяга исполнения E4-37",
    weightVariant: "240 000 lb", layoutId: "b752-186", relationship: "parallel", parts: partsEngine,
    description: "Одна из двух параллельных силовых установок на 757-200. В модели выбран двухклассный салон на 186 мест.",
    sources: [boeingAc757, boeingHistory757],
    provenance: { status: "exploratory", detail: "Массы ограничений, число мест и топливо сверены с ACAP. Расчётная OEW ниже типовой массы ACAP для этой силовой установки.", nextStep: "Уточнить состав OEW и вес установленной силовой установки по одному борту." },
  }),
  catalog({
    id: "b757-200-pw", label: "757-200 · Pratt & Whitney", model: "757-200 · без винглетов",
    weightVariant: "240 000 lb", layoutId: "b752-186", relationship: "parallel", parts: partsEngine,
    description: "Параллельное исполнение 757-200 с PW2037. Плановый салон и весовые ограничения совпадают с моделью RB211.",
    sources: [boeingAc757, {
      label: "Nordwind · 757 FCOM, ред. 10",
      detail: "D632N001-55NRW. Документ различает PW2037/PW2040 и исполнения законцовок, см. docs/FCOM_757_NORDWIND.md.",
    }],
    provenance: { status: "exploratory", detail: "OEW модели ниже типовой массы ACAP. Ближайший раздел FCOM PI.10 относится к PW2037 без винглетов. В нём номинальная тяга 37 000 lbf, в модели установочный рейтинг 37 530 lbf.", nextStep: "Согласовать различие рейтингов тяги для проверки по PI.10 и установить OEW конкретной комплектации." },
  }),
  archive("b757-300-archive", "1999 · 757-300", "Удлинённая ветвь 757. Первая поставка 757-300 состоялась в 1999 году.",
    [boeingHistory757, boeingAc757], { status: "archive", detail: "Для отдельной модели нужны собственные массы, салон и аэродинамические данные 757-300." }, "context"),
  future("b757"),
];

const tu214 = [
  archive("tu214-tu204-origin", "1989 · первый полёт Ту-204", "Первый полёт опытного Ту-204 2 января 1989 года.",
    [{
      label: "Росавиация · первый полёт Ту-204",
      detail: "Первый полёт опытного самолёта с аэродрома ЛИИ.",
      url: "https://sv-m.favt.ru/novosti-novosti/?id=12757",
    }], { status: "archive", detail: "Семейный контекст для последующей разработки Ту-204-200." }, "context"),
  archive("tu214-tu204-200", "1996 · Ту-204-200", "Первый полёт опытного Ту-204-200. Это раннее обозначение Ту-214 в семействе Ту-204.",
    [tupolevHistory, tu214Model], { status: "archive", detail: "Ту-214 получил отдельный сертификат типа в 2000 году. Коммерческая эксплуатация началась в 2001 году." }),
  catalog({
    id: "tu214-ps90a", label: "Ту-214 · рабочий профиль", model: "Ту-214 / ПС-90А",
    weightVariant: "OEW 65 265 кг · рабочая калибровка", layoutId: "t214-210", relationship: "parallel",
    description: "Рабочий расчётный профиль под дальность 3 800 км с нагрузкой 22 370 кг.",
    sources: [tu214Model, tupolevHistory],
    provenance: { status: "exploratory", detail: "Калибровочный MZFW 87 635 кг превышает MZFW карты данных 2020 года на 1 635 кг.", nextStep: "Получить применимое РЛЭ и сверить ограничение для конкретного борта и его состава оборудования." },
  }),
  catalog({
    id: "tu214-ps90a-published-limit", label: "Ту-214 · предел КДСТ", model: "Ту-214 / ПС-90А",
    weightVariant: "OEW 65 265 кг · MZFW по КДСТ", relationship: "parallel",
    description: "MZFW 86 000 кг по КДСТ. При той же OEW доступная нагрузка до этого предела составляет 20 735 кг.",
    sources: [{
      label: "Росавиация · КДСТ Ту-214, изд. 03",
      detail: "29 мая 2020 года, стр. 4. Ограничения массы.",
      url: "https://favt.gov.ru/public/ododoc/%D0%A2%D0%A3%D0%9F%D0%9E%D0%9B%D0%95%D0%92/%D0%A2%D0%A3-214/%D0%9A%D0%94%D0%A1%D0%A2-%D0%A2%D1%83-214_%D0%B8%D0%B7%D0%B4.03.pdf",
    }, tu214Model],
    provenance: { status: "exploratory", detail: "Лимит MZFW из карты соединён с ориентиром OEW 65 265 кг из другого источника.", nextStep: "Связать применимое издание КДСТ и измеренную OEW одного борта." },
  }),
  catalog({
    id: "tu214-ps90a-factory", label: "Ту-214 · заводской ориентир", model: "Ту-214 / ПС-90А",
    weightVariant: "OEW 59 000 кг · заводской ориентир", layoutId: "t214-210", relationship: "parallel",
    description: "Облегчённый расчётный профиль той же геометрии и силовой установки. MZFW в модели составляет 84 200 кг.",
    sources: [tu214Model],
    provenance: { status: "exploratory", detail: "OEW 59 000 кг задана как опорное допущение. Этот профиль использует базовую аэродинамическую калибровку, рабочий профиль включает надбавку к CD₀.", nextStep: "Получить ведомость оборудования и массу пустого борта для выбранного салона." },
  }),
  future("tu214"),
];

export const EVOLUTION_LINES: readonly EvolutionLine[] = [
  {
    id: "a319", label: "Airbus A319", stages: a319,
    comparisons: [{
      fromStageId: "a319ceo", toStageId: "a319neo", status: "model-comparison",
      detail: "Сопоставление моделей WV002 и WV054 по общей миссии. Опорные кривые Airbus AC дают дальность и нагрузку. Фазовые данные HC-CLF позволяют проверять ceo в пределах таблиц. Для neo нужны сопоставимые опорные значения.",
    }],
    baselineIds: ["a319neo"], defaultBaselineId: "a319neo",
  },
  {
    id: "a320", label: "Airbus A320", stages: a320,
    comparisons: [{
      fromStageId: "a320ceo", toStageId: "a320neo", status: "model-comparison",
      detail: "Расчётное сопоставление WV000 и WV050 на общей миссии. В совокупную разницу входят двигатель, его установка, законцовки, баки и массовые пределы.",
    }, {
      fromStageId: "a320ceo", toStageId: "a320ceo-sharklet", status: "withheld",
      detail: "Для численного сравнения с A320ceo с шарклетами нужна привязка опорных диаграмм к одному исполнению двигателя, весам, салону и бакам.",
    }],
    baselineIds: ["a320neo"], defaultBaselineId: "a320neo",
  },
  {
    id: "a321", label: "Airbus A321", stages: a321,
    comparisons: [{
      fromStageId: "a321ceo", toStageId: "a321neo", status: "model-comparison",
      detail: "Сопоставление моделей WV011 и WV052 на общей миссии. Опорные кривые Airbus AC дают дальность и нагрузку. Независимая проверка расхода по фазам ещё нужна.",
    }],
    baselineIds: ["a321neo"], defaultBaselineId: "a321neo",
  },
  {
    id: "b737", label: "Boeing 737", stages: b737,
    comparisonPath: {
      stageIds: ["b737-300", "b737-800", "b737-8"],
      resultNote: "Рейсовое топливо — инженерная оценка для общей миссии. Небольшие разницы могут укладываться в разброс модели. Резервы и полная заправка рассчитаны по общим допущениям.",
    },
    comparisons: [{
      fromStageId: "b737-300", toStageId: "b737-800", status: "model-comparison",
      detail: "Classic с CFM56-3B2 и NG с CFM56-7B26 в зафиксированных конфигурациях.",
    }, {
      fromStageId: "b737-800", toStageId: "b737-8", status: "model-comparison",
      detail: "NG с blended winglets и MAX 8 с LEAP-1B. В оценку входят двигатель, аэродинамика и масса всей конфигурации.",
    }],
    baselineIds: ["b737-8"], defaultBaselineId: "b737-8",
  },
  {
    id: "b757", label: "Boeing 757", stages: b757,
    comparisons: [{
      fromStageId: "b757-200-rb", toStageId: "b757-200-pw", status: "parallel",
      detail: "Параллельные исполнения. Разница расчётных моделей включает расхождения в оценке OEW. Для оценки вклада двигателя нужны сопоставимые массы и данные установок.",
    }],
    baselineIds: ["b757-200-rb", "b757-200-pw"], defaultBaselineId: "b757-200-rb",
  },
  {
    id: "tu214", label: "Туполев Ту-214", stages: tu214,
    comparisons: [{
      fromStageId: "tu214-ps90a", toStageId: "tu214-ps90a-published-limit", status: "parallel",
      detail: "Параллельные весовые допущения при тех же геометрии, двигателе и расчётной OEW. Отличаются пределы нагрузки.",
    }, {
      fromStageId: "tu214-ps90a", toStageId: "tu214-ps90a-factory", status: "parallel",
      detail: "Параллельные весовые допущения для одного типа. Модели различаются опорной OEW и калибровкой CD₀. Проверка рейсового расхода по РЛЭ ещё нужна.",
    }],
    baselineIds: ["tu214-ps90a", "tu214-ps90a-published-limit", "tu214-ps90a-factory"], defaultBaselineId: "tu214-ps90a",
  },
];

export const EVOLUTION_FUTURE_OPTIONS = {
  harness: {
    id: "harness",
    label: "Облегчение кабельной сети",
    leverValue: 10,
    min: 0,
    max: 20,
    step: 5,
    unit: "%",
    assumptions: "10% по умолчанию, диапазон 0–20% массы жгутов для оценки чувствительности. Доли жгутов в массе систем заданы моделью. Архитектура и ограничения сети требуют отдельного проекта.",
  },
  compositeBox: {
    id: "compositeBox",
    label: "Композитный кессон",
    leverValue: true,
    assumptions: "Два состояния для проверки чувствительности: исходный кессон и уменьшение массы кессона и панелей на 20% по рычагу Designer. Комментарий к рычагу в модели указывает интервал 15–25%. В сценарии используется среднее значение этого интервала при прежней геометрии. Прочность, жёсткость и ресурс требуют самостоятельного расчёта.",
  },
} as const satisfies Record<string, EvolutionFutureOption>;

export function futureOptionsFor(aircraftId: string): readonly EvolutionFutureOption[] {
  const hasBaseline = EVOLUTION_LINES.some(({ baselineIds }) => baselineIds.includes(aircraftId));
  if (!hasBaseline) return [];
  const { harness, compositeBox } = EVOLUTION_FUTURE_OPTIONS;
  return aircraftId === "a320neo" ? [harness, compositeBox] : [harness];
}
