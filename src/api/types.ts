export type Place = { name: string; lat: number; lng: number };
export type PlaceHit = Place & { address: string; source: 'landmark' | 'stop' | 'osm' };

export type BusLeg = {
  route_name: string;
  board: string;
  alight: string;
  direction: string;
  alight_note: string;
  also_routes: string[];
  stops: number;
  minutes: number;
  fare: number;
  wait_minutes: number;
  walk_m: number;
  /** 지도용 좌표 */
  board_lat: number;
  board_lng: number;
  alight_lat: number;
  alight_lng: number;
  path: [number, number][];
};

export type TaxiLeg = {
  from_name: string;
  from_lat: number;
  from_lng: number;
  distance_m: number;
  minutes: number;
  fare: number;
  deeplink: string;
  /** true 면 택시 없이 도보(목적지 바로 앞에서 내림) */
  walk?: boolean;
};

export type RouteOption = {
  kind: 'taxi' | 'bus_taxi';
  total_fare: number;
  total_minutes: number;
  saved: number;
  bus: BusLeg | null;
  taxi: TaxiLeg;
};

export type SearchResponse = { options: RouteOption[]; night_surcharge: number; bus_in_service: boolean };

/** 추천 / 최소비용 / 최단시간 */
export type SortMode = 'recommended' | 'cheapest' | 'fastest';
