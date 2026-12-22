export type Place = { name: string; lat: number; lng: number };
export type PlaceHit = Place & { address: string; source: 'landmark' | 'stop' | 'naver' | 'address' | 'osm' };

export type BusLeg = {
  /** 지하철이면 'subway'(없으면 버스) */
  mode?: 'bus' | 'subway';
  route_name: string;
  board: string;
  alight: string;
  direction: string;
  alight_note: string;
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
  /** 승차~하차 정류장(순서대로). 안내 화면의 경유 목록 */
  stop_list: { name: string; lat: number; lng: number }[];
  /** 같은 승차·하차 정류장을 지나는 다른 운행 중 버스 번호 */
  alt_routes: string[];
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
  /** true 면 거리·경로가 실제 도로 기준, false 면 직선 기반 추정 */
  exact?: boolean;
  /** 택시 구간 실제 도로 경로(없으면 지도에서 직선) */
  path?: [number, number][];
};

export type Tag = 'cheapest' | 'fastest';

export type RouteOption = {
  kind: 'taxi' | 'bus_taxi';
  /** 이 옵션이 1등인 기준(같은 옵션이 둘 다 1등이면 둘 다 들어 있다) */
  tags: Tag[];
  total_fare: number;
  total_minutes: number;
  saved: number;
  bus: BusLeg | null;
  /** 환승해서 타는 두 번째 대중교통(없으면 환승 없음). walk_m 은 환승 도보 거리 */
  bus2?: BusLeg | null;
  taxi: TaxiLeg;
};

export type SearchResponse = { options: RouteOption[]; night_surcharge: number; bus_in_service: boolean };
