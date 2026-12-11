import { PRESETS } from "../src/integration/flightcost.ts";
import { AIRCRAFT_PAGE_COPY } from "./aircraftPageCopy.ts";

const otherNames: Record<string, string> = {
  A19N: "Airbus A319neo",
  A21N: "Airbus A321neo",
  A319: "Airbus A319ceo",
  A321: "Airbus A321ceo",
  B752: "Boeing 757-200",
};

export const aircraftPageTypes = Array.from(new Set(PRESETS.map(preset => preset.icao))).sort();
export const aircraftPagePath = (icao: string) => `/ru/type/${icao}/`;
export const aircraftPageName = (icao: string) => AIRCRAFT_PAGE_COPY[icao]?.name ?? otherNames[icao] ?? icao;
export const aircraftPageDescription = (icao: string) => AIRCRAFT_PAGE_COPY[icao]?.description
  ?? `${aircraftPageName(icao)} в интерактивном редакторе Aircraft Designer. Осмотрите 3D-модель и выберите двигатель и схему салона.`;

export function aircraftTypeForPath(path: string): string | undefined {
  const type = /^\/ru\/type\/([A-Z0-9]+)\/?$/.exec(path)?.[1];
  return type && aircraftPageTypes.includes(type) ? type : undefined;
}

export function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export function renderAircraftDetails(icao: string): string {
  const copy = AIRCRAFT_PAGE_COPY[icao];
  const profiles = PRESETS.filter(preset => preset.icao === icao);
  const variants = profiles.map(profile => {
    const heading = copy?.profileLabels?.[profile.aircraftId] ?? profile.engine;
    const layouts = profile.layouts.map(layout => {
      const params = new URLSearchParams({ ac: icao, aircraft: profile.aircraftId, engine: profile.engine, layout: layout.id });
      return `<li><a href="${escapeHtml(aircraftPagePath(icao) + "?" + params)}">${escapeHtml(layout.label)}</a></li>`;
    });
    return `${profiles.length > 1 ? `<h3>${escapeHtml(heading)}</h3>` : ""}<ul>${layouts.join("")}</ul>`;
  }).join("\n");
  const catalog = aircraftPageTypes.map(type =>
    `<li><a href="${aircraftPagePath(type)}">${escapeHtml(aircraftPageName(type))}</a></li>`).join("\n");
  const related = copy?.related
    ? `<p><a href="${aircraftPagePath(copy.related)}">Сравнить с ${escapeHtml(aircraftPageName(copy.related))}</a></p>`
    : "";
  return `<summary>О самолёте</summary>
    <div class="aircraft-info-body">
      <h2>${escapeHtml(aircraftPageName(icao))}</h2>
      <p>${escapeHtml(copy?.intro ?? aircraftPageDescription(icao))}</p>
      ${copy ? `<p>${escapeHtml(copy.example)}</p>` : ""}
      <h3>${copy?.profileLabels ? "Весовые варианты и схемы салона" : "Схемы салона"}</h3>
      ${variants}
      <p>Плановые схемы салонов и результаты расчёта предназначены для сравнения конфигураций.</p>
      <p><a href="https://flightcost.app/ru/type/${icao}">Паспорт типа на FlightCost</a></p>
      ${related}
      <details class="aircraft-info-catalog">
        <summary>Другие самолёты</summary>
        <ul>${catalog}</ul>
      </details>
    </div>`;
}
